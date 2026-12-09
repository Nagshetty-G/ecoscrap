import bcrypt from "bcryptjs";
import { pool } from "./pool.js";

const DEMO_COLLECTORS = [
  { name: "Ramesh Gowda", email: "ramesh.collector@ecoscrap.in", area: "Indiranagar, Bengaluru", lat: 12.9784, lng: 77.6408, vehicle: "Electric Cargo Auto", rating: 4.8, pickups: 42 },
  { name: "Kiran Kumar", email: "kiran.collector@ecoscrap.in", area: "Koramangala 4th Block, Bengaluru", lat: 12.9352, lng: 77.6245, vehicle: "Mini E-Van", rating: 4.7, pickups: 31 },
  { name: "Suresh Nair", email: "suresh.collector@ecoscrap.in", area: "Whitefield Main Rd, Bengaluru", lat: 12.9698, lng: 77.7500, vehicle: "Electric 3-Wheeler", rating: 4.9, pickups: 56 },
];

const DEMO_RECYCLERS = [
  { name: "GreenLoop Recyclers", email: "ops@greenloop.in", cpcb: "CPCB-KA-2024-081", area: "Peenya Industrial Area, Bengaluru", lat: 13.0285, lng: 77.5197, rating: 4.9 },
  { name: "EcoCircuit Metals", email: "intake@ecocircuit.in", cpcb: "CPCB-KA-2024-114", area: "Electronic City Phase 1, Bengaluru", lat: 12.8452, lng: 77.6602, rating: 4.7 },
];

async function seed() {
  const client = await pool.connect();
  try {
    const hash = await bcrypt.hash("demo1234", 10);
    const rolesRes = await client.query("SELECT id, name FROM roles");
    const roleMap = Object.fromEntries(rolesRes.rows.map((r) => [r.name, r.id]));

    for (const c of DEMO_COLLECTORS) {
      const userRes = await client.query(
        `INSERT INTO users (email, password_hash, full_name, phone, role_id, is_verified)
         VALUES ($1, $2, $3, '+91-98450-12345', $4, TRUE)
         ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id`,
        [c.email, hash, c.name, roleMap.collector]
      );
      await client.query(
        `INSERT INTO collector_profiles (user_id, vehicle_type, service_radius_km, is_available, verification_status, base_address, current_location, rating_avg, total_pickups)
         VALUES ($1, $2, 20, TRUE, 'approved', $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $6, $7)
         ON CONFLICT (user_id) DO UPDATE SET current_location = EXCLUDED.current_location, is_available = TRUE`,
        [userRes.rows[0].id, c.vehicle, c.area, c.lng, c.lat, c.rating, c.pickups]
      );
    }

    for (const r of DEMO_RECYCLERS) {
      const userRes = await client.query(
        `INSERT INTO users (email, password_hash, full_name, phone, role_id, is_verified)
         VALUES ($1, $2, $3, '+91-80-4123-9876', $4, TRUE)
         ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id`,
        [r.email, hash, r.name, roleMap.recycler]
      );
      await client.query(
        `INSERT INTO recycler_profiles (user_id, company_name, cpcb_certification_id, accepted_categories, address, location, verification_status, rating_avg)
         VALUES ($1, $2, $3, '["smartphone","laptop","battery","charger_cable","monitor","television"]'::jsonb, $4, ST_SetSRID(ST_MakePoint($5, $6), 4326)::geography, 'approved', $7)
         ON CONFLICT (user_id) DO UPDATE SET location = EXCLUDED.location`,
        [userRes.rows[0].id, r.name, r.cpcb, r.area, r.lng, r.lat, r.rating]
      );
    }

    console.log("Seeded 3 Bengaluru collectors and 2 certified recyclers (password: demo1234).");
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});