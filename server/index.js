import "dotenv/config";
import express from "express";
import cors from "cors";
import { AccessToken } from "livekit-server-sdk";

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT || 3001);
const LIVEKIT_URL = process.env.LIVEKIT_URL || "ws://localhost:7880";
const API_KEY = process.env.LIVEKIT_API_KEY || "devkey";
const API_SECRET = process.env.LIVEKIT_API_SECRET || "secret-that-you-must-change";

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "streamforge-token-service" });
});

// MVP: token creation only. In production, authenticate users and verify
// room ownership/permissions before issuing publish or subscribe grants.
app.post("/api/token", async (req, res) => {
  try {
    const { room, identity, role } = req.body ?? {};
    if (!room || !identity || !role) {
      return res.status(400).json({ error: "Faltan room, identity o role." });
    }
    if (!["host", "guest", "viewer"].includes(role)) {
      return res.status(400).json({ error: "Rol no válido." });
    }

    const canPublish = role === "host" || role === "guest";
    const token = new AccessToken(API_KEY, API_SECRET, {
      identity: String(identity).slice(0, 64),
      name: String(identity).slice(0, 64),
      ttl: "2h"
    });
    token.addGrant({
      roomJoin: true,
      room: String(room).slice(0, 128),
      canPublish,
      canSubscribe: true,
      canPublishData: role !== "viewer"
    });

    res.json({ token: await token.toJwt(), url: LIVEKIT_URL });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "No se pudo crear el token." });
  }
});

app.listen(PORT, () => {
  console.log(`Token API lista en http://localhost:${PORT}`);
});
