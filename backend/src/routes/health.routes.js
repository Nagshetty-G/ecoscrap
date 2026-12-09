import { Router } from "express";
import { query } from "../db/pool.js";

const router = Router();

router.get("/health", async (_req, res) => {
  try {
    const [timeRes, extRes, tableRes] = await Promise.all([
      query("SELECT NOW() AS server_time"),
      query(
        "SELECT extname, extversion FROM pg_extension WHERE extname IN ('postgis', 'vector')"
      ),
      query(
        "SELECT COUNT(*)::int AS table_count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
      ),
    ]);

    const extensions = Object.fromEntries(
      extRes.rows.map((row) => [row.extname, row.extversion])
    );

    res.json({
      status: "healthy",
      service: "EcoScrap Express API",
      database: "ok",
      serverTime: timeRes.rows[0].server_time,
      tableCount: tableRes.rows[0].table_count,
      extensions,
    });
  } catch (err) {
    res.status(503).json({
      status: "degraded",
      service: "EcoScrap Express API",
      database: `error: ${err.message}`,
      tableCount: 0,
      extensions: {},
    });
  }
});

export default router;