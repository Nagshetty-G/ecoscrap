import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthPage } from "./pages/AuthPage";
import { SellerPage } from "./pages/SellerPage";
import {
  AdminDashboard,
  CollectorDashboard,
  RecyclerDashboard,
  SellerDashboard,
} from "./pages/RoleDashboards";
import { useAuthStore } from "./store/authStore";

function HomeRedirect() {
  const user = useAuthStore((s) => s.user);
  return <Navigate to={user ? `/${user.role}` : "/auth"} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route
          path="/seller"
          element={
            <ProtectedRoute allowedRoles={["seller"]}>
              <SellerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/collector"
          element={
            <ProtectedRoute allowedRoles={["collector"]}>
              <CollectorDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/recycler"
          element={
            <ProtectedRoute allowedRoles={["recycler"]}>
              <RecyclerDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}