import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import {
  getUserProfile,
  loginUser,
  refreshUserToken,
  signupUser,
} from "../services/auth.service.js";
import { query } from "../db/pool.js";

const router = Router();

function handleAuthError(err, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: err.errors[0]?.message || "Validation failed" });
  }
  return next(err);
}

router.post("/auth/signup", async (req, res, next) => {
  try {
    const result = await signupUser(req.body);
    res.status(201).json(result);
  } catch (err) {
    handleAuthError(err, res, next);
  }
});

router.post("/auth/login", async (req, res, next) => {
  try {
    const result = await loginUser(req.body);
    res.json(result);
  } catch (err) {
    handleAuthError(err, res, next);
  }
});

router.post("/auth/refresh", async (req, res, next) => {
  try {
    const result = await refreshUserToken(req.body?.refreshToken);
    res.json(result);
  } catch (err) {
    handleAuthError(err, res, next);
  }
});

router.get("/auth/me", requireAuth, async (req, res, next) => {
  try {
    const user = await getUserProfile(req.user.id);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

// Protected Admin-only stats endpoint (verifies RBAC end-to-end)
router.get("/admin/overview", requireAuth, requireRole("admin"), async (_req, res, next) => {
  try {
    const [usersRes, pendingCollectors, pendingRecyclers, listingsRes] = await Promise.all([
      query("SELECT r.name AS role, COUNT(u.id)::int AS count FROM roles r LEFT JOIN users u ON u.role_id = r.id GROUP BY r.name"),
      query("SELECT COUNT(*)::int AS count FROM collector_profiles WHERE verification_status = 'pending'"),
      query("SELECT COUNT(*)::int AS count FROM recycler_profiles WHERE verification_status = 'pending'"),
      query("SELECT COUNT(*)::int AS count FROM listings"),
    ]);

    res.json({
      usersByRole: Object.fromEntries(usersRes.rows.map((r) => [r.role, r.count])),
      pendingCollectors: pendingCollectors.rows[0].count,
      pendingRecyclers: pendingRecyclers.rows[0].count,
      totalListings: listingsRes.rows[0].count,
    });
  } catch (err) {
    next(err);
  }
});

export default router;