import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, CheckCircle2, Loader2, MapPin, Sparkles, Truck } from "lucide-react";
import { DashboardLayout } from "../components/DashboardLayout";
import { MapPicker, NearbyCollector } from "../components/MapPicker";
import { apiFetch } from "../lib/api";

const CATEGORIES = [
  "smartphone", "laptop", "battery", "charger_cable", "television",
  "monitor", "small_appliance", "large_appliance", "desktop_component",
  "printer_peripheral", "other",
];

const PICKUP_STEPS = ["requested", "accepted", "on_the_way", "collected", "delivered"];

interface SellerDashboardData {
  profile: { eco_points: number; total_co2_saved_kg: string; total_earnings_inr: string };
  listings: {
    id: string;
    title: string;
    category: string;
    brand: string | null;
    condition: string;
    approx_weight_kg: string;
    estimated_price_inr: string;
    pickup_address: string;
    status: string;
    photo_urls: string[];
  }[];
  pickups: {
    id: string;
    listing_title: string;
    category: string;
    status: string;
    quoted_price_inr: string;
    collector_name: string | null;
    pickup_address: string;
  }[];
}

export function SellerPage() {
  const queryClient = useQueryClient();

  // Form state
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("smartphone");
  const [brand, setBrand] = useState("");
  const [condition, setCondition] = useState("broken");
  const [approxWeightKg, setApproxWeightKg] = useState("0.5");
  const [lat, setLat] = useState(12.9716);
  const [lng, setLng] = useState(77.5946);
  const [pickupAddress, setPickupAddress] = useState("MG Road, Bengaluru, Karnataka");
  const [preferredPickupStart, setPreferredPickupStart] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string>("");
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [quote, setQuote] = useState({ estimatedPriceInr: 404, co2SavedKg: 7.25, ecoPoints: 13 });

  const { data: dashboard } = useQuery({
    queryKey: ["seller-dashboard"],
    queryFn: () => apiFetch<SellerDashboardData>("/seller/dashboard"),
  });

  const { data: nearbyData } = useQuery({
    queryKey: ["nearby-collectors", lat, lng],
    queryFn: () =>
      apiFetch<{ collectors: NearbyCollector[] }>(
        `/seller/nearby-collectors?lat=${lat}&lng=${lng}&radiusKm=25`
      ),
  });
  const collectors = nearbyData?.collectors || [];

  // Recalculate AI price quote whenever category/weight/condition changes
  useEffect(() => {
    apiFetch<{ estimatedPriceInr: number; co2SavedKg: number; ecoPoints: number }>(
      "/seller/estimate",
      {
        method: "POST",
        body: JSON.stringify({ category, approxWeightKg: Number(approxWeightKg), condition }),
      }
    )
      .then(setQuote)
      .catch(() => {});
  }, [category, approxWeightKg, condition]);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result || "");
      setPhotoDataUrl(base64);
      setAnalyzing(true);
      try {
        const res = await apiFetch<{
          title: string;
          category: string;
          brand: string;
          condition: string;
          approxWeightKg: number;
          estimatedPriceInr: number;
          co2SavedKg: number;
          ecoPoints: number;
        }>("/seller/analyze-photo", {
          method: "POST",
          body: JSON.stringify({ imageBase64: base64, filename: file.name }),
        });
        setTitle(res.title);
        setCategory(res.category);
        setBrand(res.brand || "");
        setCondition(res.condition);
        setApproxWeightKg(String(res.approxWeightKg));
        setQuote({
          estimatedPriceInr: res.estimatedPriceInr,
          co2SavedKg: res.co2SavedKg,
          ecoPoints: res.ecoPoints,
        });
      } finally {
        setAnalyzing(false);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleCreateListing(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      await apiFetch("/seller/listings", {
        method: "POST",
        body: JSON.stringify({
          title,
          category,
          brand,
          condition,
          approxWeightKg: Number(approxWeightKg),
          pickupAddress,
          lat,
          lng,
          preferredPickupStart: preferredPickupStart || undefined,
          photoDataUrl: photoDataUrl || undefined,
        }),
      });
      setTitle("");
      setBrand("");
      setPhotoDataUrl("");
      setMessage("Listing created! Click 'Request Pickup' below to assign a nearby collector.");
      queryClient.invalidateQueries({ queryKey: ["seller-dashboard"] });
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestPickup(listingId: string, collectorId?: string) {
    try {
      await apiFetch("/seller/pickups", {
        method: "POST",
        body: JSON.stringify({ listingId, collectorId }),
      });
      setMessage("Pickup requested! Track live status below.");
      queryClient.invalidateQueries({ queryKey: ["seller-dashboard"] });
    } catch (err) {
      setMessage((err as Error).message);
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Seller Dashboard</h1>
          <p className="text-sm text-slate-600">
            List e-waste with AI price quotes, locate nearby Bengaluru collectors, and track pickups.
          </p>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl bg-white border border-emerald-200 p-5 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">Eco-Points</div>
            <div className="text-2xl font-bold text-emerald-800 mt-1">
              {dashboard?.profile.eco_points ?? 0} pts
            </div>
          </div>
          <div className="rounded-xl bg-white border border-emerald-200 p-5 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">CO2 Saved</div>
            <div className="text-2xl font-bold text-emerald-800 mt-1">
              {dashboard?.profile.total_co2_saved_kg ?? "0.00"} kg
            </div>
          </div>
          <div className="rounded-xl bg-white border border-emerald-200 p-5 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">Total Earnings</div>
            <div className="text-2xl font-bold text-emerald-800 mt-1">
              ₹{dashboard?.profile.total_earnings_inr ?? "0.00"}
            </div>
          </div>
        </div>

        {/* Create Listing Card */}
        <form
          onSubmit={handleCreateListing}
          className="rounded-2xl bg-white border border-emerald-200 p-6 shadow-sm space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">Create E-Waste Listing</h2>
            <div className="flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-sm font-semibold text-emerald-800">
              <Sparkles className="h-4 w-4 text-emerald-600" />
              AI Estimate: ₹{quote.estimatedPriceInr} · {quote.co2SavedKg} kg CO2 · +{quote.ecoPoints} pts
            </div>
          </div>

          {/* Photo upload + AI detect */}
          <label className="flex items-center justify-center gap-3 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 p-4 cursor-pointer hover:bg-emerald-50">
            <Camera className="h-5 w-5 text-emerald-700" />
            <span className="text-sm font-medium text-emerald-900">
              {analyzing
                ? "AI detecting device from photo..."
                : photoDataUrl
                ? "Photo uploaded — click to change"
                : "Upload e-waste photo for AI auto-detect & instant quote"}
            </span>
            <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Item Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Old Dell Inspiron Laptop"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Brand</label>
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Dell / Samsung / Apple"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c.replace("_", " ")}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Condition</label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="working">Working</option>
                  <option value="repairable">Repairable</option>
                  <option value="broken">Broken</option>
                  <option value="scrap">Scrap</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Weight (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={approxWeightKg}
                  onChange={(e) => setApproxWeightKg(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Pickup Address</label>
              <input
                required
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Preferred Pickup Time</label>
              <input
                type="datetime-local"
                value={preferredPickupStart}
                onChange={(e) => setPreferredPickupStart(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Interactive Leaflet Map + PostGIS Nearby Collectors */}
          <MapPicker
            lat={lat}
            lng={lng}
            address={pickupAddress}
            collectors={collectors}
            onLocationChange={(nextLat, nextLng, nextAddr) => {
              setLat(nextLat);
              setLng(nextLng);
              if (nextAddr) setPickupAddress(nextAddr);
            }}
          />

          {message && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-800">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-5 py-2.5 text-sm"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Publish Listing (₹{quote.estimatedPriceInr} est.)
          </button>
        </form>

        {/* Nearby Collectors List (PostGIS ST_Distance) */}
        <div className="rounded-2xl bg-white border border-emerald-200 p-6 shadow-sm space-y-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Truck className="h-5 w-5 text-emerald-700" />
            Nearby Verified Collectors ({collectors.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {collectors.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 p-4 text-sm space-y-1">
                <div className="font-semibold text-slate-900">{c.full_name}</div>
                <div className="text-xs text-slate-500">{c.vehicle_type} · ★ {c.rating_avg}</div>
                <div className="text-xs text-emerald-700 font-medium flex items-center gap-1 pt-1">
                  <MapPin className="h-3.5 w-3.5" /> {c.distance_km} km away · ~{c.eta_minutes} min ETA
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* My Listings */}
        <div className="rounded-2xl bg-white border border-emerald-200 p-6 shadow-sm space-y-3">
          <h2 className="text-lg font-bold text-slate-900">My Listings</h2>
          {!dashboard?.listings.length ? (
            <p className="text-sm text-slate-500">No listings yet. Create your first listing above!</p>
          ) : (
            <div className="space-y-3">
              {dashboard.listings.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{item.title}</div>
                    <div className="text-xs text-slate-500">
                      {item.category} · {item.condition} · {item.approx_weight_kg} kg · Est. ₹{item.estimated_price_inr}
                    </div>
                  </div>
                  {item.status === "active" ? (
                    <button
                      onClick={() => handleRequestPickup(item.id, collectors[0]?.id)}
                      className="rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 text-xs font-semibold"
                    >
                      Request Pickup {collectors[0] ? `(${collectors[0].full_name})` : ""}
                    </button>
                  ) : (
                    <span className="rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-semibold uppercase">
                      {item.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live 5-Step Pickup Tracker */}
        <div className="rounded-2xl bg-white border border-emerald-200 p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Live Pickup Status</h2>
          {!dashboard?.pickups.length ? (
            <p className="text-sm text-slate-500">No pickup requests yet.</p>
          ) : (
            dashboard.pickups.map((p) => {
              const currentIdx = Math.max(0, PICKUP_STEPS.indexOf(p.status));
              return (
                <div key={p.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold text-slate-900">{p.listing_title}</span>
                    <span className="text-emerald-700 font-medium">
                      Collector: {p.collector_name || "Assigning..."} · ₹{p.quoted_price_inr}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {PICKUP_STEPS.map((step, i) => (
                      <div key={step} className="text-center">
                        <div
                          className={`h-2 rounded-full ${
                            i <= currentIdx ? "bg-emerald-600" : "bg-slate-200"
                          }`}
                        />
                        <div className="text-[11px] mt-1 capitalize text-slate-600 flex items-center justify-center gap-0.5">
                          {i <= currentIdx && <CheckCircle2 className="h-3 w-3 text-emerald-600" />}
                          {step.replace("_", " ")}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}