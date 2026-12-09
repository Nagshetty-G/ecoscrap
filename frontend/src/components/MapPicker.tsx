import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed, Search } from "lucide-react";

export interface NearbyCollector {
  id: string;
  full_name: string;
  vehicle_type: string;
  base_address: string;
  rating_avg: string;
  distance_km: number;
  eta_minutes: number;
  lat: number;
  lng: number;
}

interface MapPickerProps {
  lat: number;
  lng: number;
  address: string;
  collectors: NearbyCollector[];
  onLocationChange: (lat: number, lng: number, address?: string) => void;
}

export function MapPicker({
  lat,
  lng,
  address,
  collectors,
  onLocationChange,
}: MapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const collectorLayerRef = useRef<L.LayerGroup | null>(null);

  const [searchText, setSearchText] = useState(address);
  const [searching, setSearching] = useState(false);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([lat, lng], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    const userMarker = L.circleMarker([lat, lng], {
      radius: 9,
      color: "#065f46",
      fillColor: "#10b981",
      fillOpacity: 0.9,
      weight: 3,
    })
      .addTo(map)
      .bindPopup("Your Pickup Location");

    const collectorLayer = L.layerGroup().addTo(map);

    map.on("click", async (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(5));
      const nextLng = Number(e.latlng.lng.toFixed(5));
      onLocationChange(nextLat, nextLng);

      // Reverse geocode via free Nominatim API
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${nextLat}&lon=${nextLng}`
        );
        const data = await res.json();
        if (data?.display_name) {
          setSearchText(data.display_name);
          onLocationChange(nextLat, nextLng, data.display_name);
        }
      } catch {
        // Keep coordinates even if reverse geocode is rate-limited
      }
    });

    mapRef.current = map;
    userMarkerRef.current = userMarker;
    collectorLayerRef.current = collectorLayer;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update user pin when coordinates change
  useEffect(() => {
    if (!mapRef.current || !userMarkerRef.current) return;
    userMarkerRef.current.setLatLng([lat, lng]);
    mapRef.current.panTo([lat, lng]);
  }, [lat, lng]);

  // Render PostGIS nearby collectors on map
  useEffect(() => {
    if (!collectorLayerRef.current) return;
    collectorLayerRef.current.clearLayers();

    collectors.forEach((c) => {
      L.circleMarker([c.lat, c.lng], {
        radius: 8,
        color: "#b45309",
        fillColor: "#f59e0b",
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindPopup(
          `<strong>${c.full_name}</strong><br/>${c.vehicle_type}<br/>${c.distance_km} km · ~${c.eta_minutes} min ETA`
        )
        .addTo(collectorLayerRef.current!);
    });
  }, [collectors]);

  async function handleSearch() {
    if (!searchText.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          searchText
        )}`
      );
      const results = await res.json();
      if (results?.[0]) {
        const nextLat = Number(Number(results[0].lat).toFixed(5));
        const nextLng = Number(Number(results[0].lon).toFixed(5));
        onLocationChange(nextLat, nextLng, results[0].display_name);
        setSearchText(results[0].display_name);
      }
    } finally {
      setSearching(false);
    }
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      onLocationChange(
        Number(pos.coords.latitude.toFixed(5)),
        Number(pos.coords.longitude.toFixed(5)),
        "Current GPS Location"
      );
    });
  }

  return (
    <div className="space-y-2.5">
      <div className="flex gap-2">
        <input
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleSearch())}
          placeholder="Search address (e.g. Indiranagar, Bengaluru)..."
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleSearch}
          disabled={searching}
          className="flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 text-sm font-medium"
        >
          <Search className="h-4 w-4" />
          {searching ? "..." : "Find"}
        </button>
        <button
          type="button"
          onClick={handleUseMyLocation}
          title="Use browser GPS"
          className="flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-3 py-2 text-sm font-medium"
        >
          <LocateFixed className="h-4 w-4" /> GPS
        </button>
      </div>

      <div
        ref={containerRef}
        className="h-64 w-full rounded-xl border border-emerald-200 overflow-hidden z-0"
      />
      <p className="text-xs text-slate-500">
        Click anywhere on the map to move your pickup pin (green). Amber pins show verified nearby collectors.
      </p>
    </div>
  );
}