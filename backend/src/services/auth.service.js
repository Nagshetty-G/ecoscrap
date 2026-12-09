import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";
import { pool, query } from "../db/pool.js";

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters"),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(6, "Password must be at least 6 characters"),
  phone: z.string().trim().optional(),
  role: z.enum(["seller", "collector", "recycler", "admin"]).default("seller"),
  companyName: z.string().trim().optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

function signTokens(user) {
  const payload = {
    sub: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
  };

  const accessToken = jwt.sign(payload, env.jwtAccessSecret, { expiresIn: "30m" });
  const refreshToken = jwt.sign({ sub: user.id }, env.jwtRefreshSecret, {
    expiresIn: "7d",
  });

  return { accessToken, refreshToken };
}

function formatUser(row) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone,
    role: row.role,
    isVerified: row.is_verified,
    createdAt: row.created_at,
  };
}

export async function signupUser(input) {
  const data = signupSchema.parse(input);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await client.query("SELECT id FROM users WHERE email = $1", [
      data.email,
    ]);
    if (existing.rows.length > 0) {
      const err = new Error("An account with this email already exists");
      err.status = 409;
      throw err;
    }

    const roleRes = await client.query("SELECT id, name FROM roles WHERE name = $1", [
      data.role,
    ]);
    if (roleRes.rows.length === 0) {
      const err = new Error("Invalid role selected");
      err.status = 400;
      throw err;
    }

    const passwordHash = await bcrypt.hash(data.password, 10);

    const userRes = await client.query(
      `INSERT INTO users (email, password_hash, full_name, phone, role_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, full_name, phone, is_verified, created_at`,
      [data.email, passwordHash, data.fullName, data.phone || null, roleRes.rows[0].id]
    );
    const userRow = { ...userRes.rows[0], role: roleRes.rows[0].name };

    // Create matching role profile automatically
    if (data.role === "seller") {
      await client.query("INSERT INTO seller_profiles (user_id) VALUES ($1)", [
        userRow.id,
      ]);
    } else if (data.role === "collector") {
      await client.query("INSERT INTO collector_profiles (user_id) VALUES ($1)", [
        userRow.id,
      ]);
    } else if (data.role === "recycler") {
      const company = data.companyName || `${data.fullName} Recycling`;
      await client.query(
        "INSERT INTO recycler_profiles (user_id, company_name) VALUES ($1, $2)",
        [userRow.id, company]
      );
    }

    await client.query("COMMIT");

    const tokens = signTokens(userRow);
    return { user: formatUser(userRow), ...tokens };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function loginUser(input) {
  const data = loginSchema.parse(input);

  const { rows } = await query(
    `SELECT u.id, u.email, u.password_hash, u.full_name, u.phone,
            u.is_active, u.is_verified, u.created_at, r.name AS role
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.email = $1`,
    [data.email]
  );

  if (rows.length === 0) {
    const err = new Error("Invalid email or password");
    err.status = 401;
    throw err;
  }

  const userRow = rows[0];
  if (!userRow.is_active) {
    const err = new Error("This account has been deactivated");
    err.status = 403;
    throw err;
  }

  const valid = await bcrypt.compare(data.password, userRow.password_hash);
  if (!valid) {
    const err = new Error("Invalid email or password");
    err.status = 401;
    throw err;
  }

  const tokens = signTokens(userRow);
  return { user: formatUser(userRow), ...tokens };
}

export async function refreshUserToken(refreshToken) {
  if (!refreshToken) {
    const err = new Error("Refresh token is required");
    err.status = 400;
    throw err;
  }

  let payload;
  try {
    payload = jwt.verify(refreshToken, env.jwtRefreshSecret);
  } catch {
    const err = new Error("Invalid or expired refresh token");
    err.status = 401;
    throw err;
  }

  const { rows } = await query(
    `SELECT u.id, u.email, u.full_name, u.phone, u.is_active, u.is_verified,
            u.created_at, r.name AS role
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.id = $1`,
    [payload.sub]
  );

  if (rows.length === 0 || !rows[0].is_active) {
    const err = new Error("User account not available");
    err.status = 401;
    throw err;
  }

  const tokens = signTokens(rows[0]);
  return { user: formatUser(rows[0]), ...tokens };
}

export async function getUserProfile(userId) {
  const { rows } = await query(
    `SELECT u.id, u.email, u.full_name, u.phone, u.is_verified, u.created_at, r.name AS role
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.id = $1`,
    [userId]
  );
  if (rows.length === 0) {
    const err = new Error("User not found");
    err.status = 404;
    throw err;
  }
  return formatUser(rows[0]);
}