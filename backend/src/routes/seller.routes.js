import { Router } from "express";
import { z, ZodError } from "zod";
import { pool, query } from "../db/pool.js";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { analyzeItemPhoto, estimatePrice } from "../services/pricing.service.js";

const router = Router();

const createListingSchema = z.object({
  title: z.string().trim().min(2),
  description: z.string().trim().optional(),
  category: z.enum([
    "smartphone", "laptop", "battery", "charger_cable", "television",
    "monitor", "small_appliance", "large_appliance", "desktop_component",
    "printer_peripheral", "other",
  ]),
  brand: z.string().trim().optional(),
  condition: z.enum(["working", "repairable", "broken", "scrap"]),
  approxWeightKg: z.coerce.number().positive().max(500),
  pickupAddress: z.string().trim().min(4),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  preferredPickupStart: z.string().optional(),
  photoDataUrl: z.string().optional(),
});

// 1. Instant AI price estimate
router.post("/seller/estimate", requireAuth, (req, res) => {
  const { category = "other", approxWeightKg = 1, condition = "broken" } = req.body || {};
  res.json(estimatePrice(category, approxWeightKg, condition));
});

// 2. Photo auto-detection + quote
router.post("/seller/analyze-photo", requireAuth, async (req, res, next) => {
  try {
    const result = await analyzeItemPhoto(req.body || {});
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// 3. Create a new e-waste listing with PostGIS geography point
router.post("/seller/listings", requireAuth, requireRole("seller"), async (req, res, next) => {
  try {
    const data = createListingSchema.parse(req.body);
    const quote = estimatePrice(data.category, data.approxWeightKg, data.condition);
    const photos = data.photoDataUrl ? [data.photoDataUrl] : [];

    const { rows } = await query(
      `INSERT INTO listings (
         seller_id, title, description, category, brand, condition,
         approx_weight_kg, estimated_price_inr, photo_urls,
         pickup_address, pickup_location, preferred_pickup_start
       )
       VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9::jsonb,
         $10, ST_SetSRID(ST_MakePoint($11, $12), 4326)::geography, $13
       )
       RETURNING id, title, category, brand, condition, approx_weight_kg,
                 estimated_price_inr, pickup_address, status, created_at`,
      [
        req.user.id,
        data.title,
        data.description || null,
        data.category,
        data.brand || null,
        data.condition,
        data.approxWeightKg,
        quote.estimatedPriceInr,
        JSON.stringify(photos),
        data.pickupAddress,
        data.lng,
        data.lat,
        data.preferredPickupStart ? new Date(data.preferredPickupStart) : null,
      ]
    );

    res.status(201).json({ listing: rows[0], quote });
  } catch (err) {
    if (err instanceof ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || "Invalid listing fields" });
    }
    next(err);
  }
});

// 4. Seller's own listings + profile summary
router.get("/seller/dashboard", requireAuth, requireRole("seller"), async (req, res, next) => {
  try {
    const [profileRes, listingsRes, pickupsRes] = await Promise.all([
      query(
        `SELECT eco_points, total_co2_saved_kg, total_earnings_inr
         FROM seller_profiles WHERE user_id = $1`,
        [req.user.id]
      ),
      query(
        `SELECT l.id, l.title, l.category, l.brand, l.condition, l.approx_weight_kg,
                l.estimated_price_inr, l.pickup_address, l.status, l.photo_urls, l.created_at,
                ST_Y(l.pickup_location::geometry) AS lat,
                ST_X(l.pickup_location::geometry) AS lng
         FROM listings l
         WHERE l.seller_id = $1
         ORDER BY l.created_at DESC`,
        [req.user.id]
      ),
      query(
        `SELECT pr.id, pr.listing_id, pr.status, pr.quoted_price_inr, pr.created_at,
                l.title AS listing_title, l.category, l.pickup_address,
                u.full_name AS collector_name
         FROM pickup_requests pr
         JOIN listings l ON l.id = pr.listing_id
         LEFT JOIN users u ON u.id = pr.collector_id
         WHERE pr.seller_id = $1
         ORDER BY pr.created_at DESC`,
        [req.user.id]
      ),
    ]);

    res.json({
      profile: profileRes.rows[0] || { eco_points: 0, total_co2_saved_kg: 0, total_earnings_inr: 0 },
      listings: listingsRes.rows,
      pickups: pickupsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// 5. Find nearby collectors using PostGIS ST_DWithin & ST_Distance
router.get("/seller/nearby-collectors", requireAuth, async (req, res, next) => {
  try {
    const lat = Number(req.query.lat || 12.9716); // Bengaluru default
    const lng = Number(req.query.lng || 77.5946);
    const radiusKm = Math.min(50, Math.max(1, Number(req.query.radiusKm || 20)));

    const { rows } = await query(
      `SELECT u.id, u.full_name, u.phone,
              cp.vehicle_type, cp.service_radius_km, cp.base_address,
              cp.rating_avg, cp.total_pickups, cp.verification_status,
              ST_Y(cp.current_location::geometry) AS lat,
              ST_X(cp.current_location::geometry) AS lng,
              ROUND((ST_Distance(cp.current_location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000.0)::numeric, 2) AS distance_km
       FROM collector_profiles cp
       JOIN users u ON u.id = cp.user_id
       WHERE cp.is_available = TRUE
         AND cp.current_location IS NOT NULL
         AND ST_DWithin(cp.current_location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
       ORDER BY distance_km ASC
       LIMIT 20`,
      [lng, lat, radiusKm * 1000]
    );

    const collectors = rows.map((c) => ({
      ...c,
      distance_km: Number(c.distance_km),
      eta_minutes: Math.max(10, Math.round(Number(c.distance_km) * 4 + 8)),
    }));

    res.json({ collectors });
  } catch (err) {
    next(err);
  }
});

// 6. Request a pickup for a listing
router.post("/seller/pickups", requireAuth, requireRole("seller"), async (req, res, next) => {
  const { listingId, collectorId, notes } = req.body || {};
  if (!listingId) return res.status(400).json({ error: "listingId is required" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const listingRes = await client.query(
      "SELECT id, estimated_price_inr, status FROM listings WHERE id = $1 AND seller_id = $2",
      [listingId, req.user.id]
    );
    if (listingRes.rows.length === 0) {
      const err = new Error("Listing not found");
      err.status = 404;
      throw err;
    }

    const pickupRes = await client.query(
      `INSERT INTO pickup_requests (listing_id, seller_id, collector_id, status, quoted_price_inr, notes)
       VALUES ($1, $2, $3, 'requested', $4, $5)
       RETURNING *`,
      [listingId, req.user.id, collectorId || null, listingRes.rows[0].estimated_price_inr, notes || null]
    );

    await client.query("UPDATE listings SET status = 'requested', updated_at = NOW() WHERE id = $1", [
      listingId,
    ]);

    await client.query(
      `INSERT INTO status_history (pickup_request_id, previous_status, new_status, changed_by_id, notes)
       VALUES ($1, NULL, 'requested', $2, $3)`,
      [pickupRes.rows[0].id, req.user.id, notes || "Pickup requested by seller"]
    );

    await client.query("COMMIT");
    res.status(201).json({ pickup: pickupRes.rows[0] });
  } catch (err) {
    await client.query("ROLLBACK");
    next(err);
  } finally {
    client.release();
  }
});

export default router;