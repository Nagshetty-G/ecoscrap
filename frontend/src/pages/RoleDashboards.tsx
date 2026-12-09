import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "../components/DashboardLayout";
import { apiFetch } from "../lib/api";
import { useAuthStore } from "../store/authStore";

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-white border border-emerald-200/80 p-5 shadow-sm">
      <div className="text-xs font-medium text-slate-500 uppercase">{label}</div>
      <div className="text-2xl font-bold text-emerald-900 mt-1">{value}</div>
    </div>
  );
}

export function SellerDashboard() {
  const user = useAuthStore((s) => s.user);
  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold text-slate-900">Welcome, {user?.fullName}</h1>
      <p className="text-sm text-slate-600 mt-1">Seller Portal — Ready for Phase 3 (Listings, AI Photo Quote &amp; Map Pickups)</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
        <StatCard label="Eco-Points" value="0 pts" />
        <StatCard label="CO2 Saved" value="0.0 kg" />
        <StatCard label="Total Earnings" value="₹0" />
      </div>
    </DashboardLayout>
  );
}

export function CollectorDashboard() {
  const user = useAuthStore((s) => s.user);
  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold text-slate-900">Welcome, {user?.fullName}</h1>
      <p className="text-sm text-slate-600 mt-1">Collector Dispatch — Ready for Phase 4 (Nearby Map Requests &amp; Live Status)</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
        <StatCard label="Service Radius" value="10 km" />
        <StatCard label="Completed Pickups" value={0} />
        <StatCard label="Earnings" value="₹0" />
      </div>
    </DashboardLayout>
  );
}

export function RecyclerDashboard() {
  const user = useAuthStore((s) => s.user);
  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold text-slate-900">Welcome, {user?.fullName}</h1>
      <p className="text-sm text-slate-600 mt-1">Recycler Console — Ready for Phase 5 (Incoming Queue, Per-kg Rates &amp; Certificates)</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
        <StatCard label="Incoming Deliveries" value={0} />
        <StatCard label="Total Recycled" value="0 kg" />
        <StatCard label="Verification Status" value="Pending" />
      </div>
    </DashboardLayout>
  );
}

interface AdminOverview {
  usersByRole: Record<string, number>;
  pendingCollectors: number;
  pendingRecyclers: number;
  totalListings: number;
}

export function AdminDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => apiFetch<AdminOverview>("/admin/overview"),
  });

  const totalUsers = data
    ? Object.values(data.usersByRole).reduce((a, b) => a + b, 0)
    : 0;

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold text-slate-900">Admin Oversight</h1>
      <p className="text-sm text-slate-600 mt-1">Live platform counts from Neon PostgreSQL (protected by Admin RBAC)</p>
      {isLoading && <p className="mt-6 text-sm text-slate-500">Loading live stats...</p>}
      {error && <p className="mt-6 text-sm text-red-600">{(error as Error).message}</p>}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mt-6">
          <StatCard label="Total Users" value={totalUsers} />
          <StatCard label="Pending Collectors" value={data.pendingCollectors} />
          <StatCard label="Pending Recyclers" value={data.pendingRecyclers} />
          <StatCard label="Active Listings" value={data.totalListings} />
        </div>
      )}
    </DashboardLayout>
  );
}