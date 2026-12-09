import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, AlertCircle, Leaf, Loader2 } from "lucide-react";

const API_BASE =
  (import.meta as ImportMeta & {
    readonly env?: { readonly VITE_API_BASE_URL?: string };
  }).env?.VITE_API_BASE_URL ?? "/api/v1";

export default function App() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/health`);
      if (!res.ok) throw new Error(`Status ${res.status}`);
      return res.json();
    },
  });

  return (
    <main className="min-h-screen flex items-center justify-center bg-emerald-50 p-6">
      <div className="w-full max-w-lg rounded-xl bg-white p-8 shadow-sm border border-emerald-200 space-y-4">
        <div className="flex items-center gap-3">
          <Leaf className="h-7 w-7 text-emerald-700" />
          <h1 className="text-2xl font-bold text-slate-900">EcoScrap — Phase 1</h1>
        </div>

        {isLoading && (
          <p className="flex items-center gap-2 text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin" />
            Checking UI → Express → Neon PostgreSQL...
          </p>
        )}

        {isError && (
          <p className="flex items-center gap-2 text-red-600">
            <AlertCircle className="h-4 w-4" /> {(error as Error).message}
          </p>
        )}

        {data && (
          <div className="space-y-1 text-sm text-slate-700">
            <p className="flex items-center gap-2 font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              {data.service} ({data.status})
            </p>
            <p>
              PostgreSQL: <strong>{data.database}</strong> | Tables:{" "}
              <strong>{data.tableCount}</strong>
            </p>
            <p>
              Extensions: <code>{JSON.stringify(data.extensions)}</code>
            </p>
          </div>
        )}
      </div>
    </main>
  );
}