import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Leaf, User, Truck, Factory, ShieldCheck, Loader2 } from "lucide-react";
import { apiFetch } from "../lib/api";
import { AuthUser, Role, useAuthStore } from "../store/authStore";

const ROLES: { value: Role; label: string; desc: string; icon: typeof User }[] = [
  { value: "seller", label: "Seller", desc: "Sell & recycle e-waste", icon: User },
  { value: "collector", label: "Collector", desc: "Pick up nearby items", icon: Truck },
  { value: "recycler", label: "Recycler", desc: "Certified processing", icon: Factory },
  { value: "admin", label: "Admin", desc: "Verify & oversee", icon: ShieldCheck },
];

interface AuthResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

export function AuthPage() {
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [role, setRole] = useState<Role>("seller");
  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const setAuth = useAuthStore((s) => s.setAuth);
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "signup" ? "/auth/signup" : "/auth/login";
      const payload =
        mode === "signup"
          ? { fullName, email, password, role, companyName: role === "recycler" ? companyName : undefined }
          : { email, password };

      const data = await apiFetch<AuthResponse>(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setAuth(data.user, data.accessToken, data.refreshToken);
      navigate(`/${data.user.role}`, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-emerald-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-emerald-200 p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Leaf className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">EcoScrap</h1>
            <p className="text-xs text-slate-500">E-Waste Collection &amp; Certified Recycling</p>
          </div>
        </div>

        <div className="grid grid-cols-2 rounded-lg bg-emerald-50 p-1 text-sm font-medium">
          <button
            type="button"
            onClick={() => { setMode("login"); setError(null); }}
            className={`py-2 rounded-md transition ${mode === "login" ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600"}`}
          >
            Log in
          </button>
          <button
            type="button"
            onClick={() => { setMode("signup"); setError(null); }}
            className={`py-2 rounded-md transition ${mode === "signup" ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600"}`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 uppercase">Select Role</label>
                <div className="grid grid-cols-2 gap-2">
                  {ROLES.map((r) => {
                    const Icon = r.icon;
                    const active = role === r.value;
                    return (
                      <button
                        key={r.value}
                        type="button"
                        onClick={() => setRole(r.value)}
                        className={`text-left p-2.5 rounded-xl border transition ${
                          active
                            ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                            : "border-slate-200 hover:border-emerald-300"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-sm">
                          <Icon className="h-4 w-4 text-emerald-700" />
                          {r.label}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{r.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              {role === "recycler" && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Company Name</label>
                  <input
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="GreenLoop Recyclers Pvt Ltd"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2.5 text-sm transition disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "signup" ? `Sign up as ${role}` : "Log in"}
          </button>
        </form>
      </div>
    </div>
  );
}