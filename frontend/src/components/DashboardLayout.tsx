import { Leaf, LogOut, ShieldCheck, Truck, Factory, User } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Role, useAuthStore } from "../store/authStore";

const ROLE_META: Record<Role, { label: string; nav: string[]; icon: typeof User }> = {
  seller: {
    label: "Seller Portal",
    nav: ["Overview", "Create Listing", "My Pickups", "Certificates", "AI Assistant"],
    icon: User,
  },
  collector: {
    label: "Collector Dispatch",
    nav: ["Nearby Pickups", "Active Route", "Deliveries", "Earnings"],
    icon: Truck,
  },
  recycler: {
    label: "Recycler Console",
    nav: ["Incoming Queue", "Price Rates", "Analytics", "Certificates"],
    icon: Factory,
  },
  admin: {
    label: "Admin Oversight",
    nav: ["Platform Stats", "Verify Collectors", "Verify Recyclers"],
    icon: ShieldCheck,
  },
};

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  if (!user) return null;
  const meta = ROLE_META[user.role];
  const RoleIcon = meta.icon;

  function handleLogout() {
    logout();
    navigate("/auth");
  }

  return (
    <div className="min-h-screen bg-emerald-50/60 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-emerald-950 text-emerald-50 p-6 flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-emerald-500/20 flex items-center justify-center">
              <Leaf className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <div className="font-bold text-lg leading-tight">EcoScrap</div>
              <div className="text-xs text-emerald-300">{meta.label}</div>
            </div>
          </div>

          <nav className="space-y-1">
            {meta.nav.map((item, idx) => (
              <div
                key={item}
                className={`px-3 py-2 rounded-lg text-sm font-medium ${
                  idx === 0
                    ? "bg-emerald-800/80 text-white"
                    : "text-emerald-200/80 hover:bg-emerald-900/60"
                }`}
              >
                {item}
              </div>
            ))}
          </nav>
        </div>

        <div className="pt-6 border-t border-emerald-800/70 space-y-3">
          <div className="flex items-center gap-2.5 text-sm">
            <RoleIcon className="h-4 w-4 text-emerald-400 shrink-0" />
            <div className="truncate">
              <div className="font-medium text-white truncate">{user.fullName}</div>
              <div className="text-xs text-emerald-300 truncate">{user.email}</div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-800/70 hover:bg-emerald-700 px-3 py-2 text-sm font-medium text-white transition"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-10 max-w-5xl">{children}</main>
    </div>
  );
}