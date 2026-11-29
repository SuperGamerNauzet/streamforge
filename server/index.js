
import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { AccessToken } from "livekit-server-sdk";

const app = express();

const PORT = Number(process.env.PORT || 3001);

const LIVEKIT_URL = process.env.LIVEKIT_URL;
const API_KEY = process.env.LIVEKIT_API_KEY;
const API_SECRET = process.env.LIVEKIT_API_SECRET;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DIST_PATH = path.resolve(__dirname, "../dist");

app.use(cors());
app.use(express.json());

// Comprobar configuración de LiveKit
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "streamforge",
    livekitConfigured: Boolean(
      LIVEKIT_URL && API_KEY && API_SECRET
    )
  });
});

// API de creación de tokens
app.post("/api/token", async (req, res) => {
  try {
    if (!LIVEKIT_URL || !API_KEY || !API_SECRET) {
      return res.status(503).json({
        error: "LiveKit no está configurado en el servidor."
      });
    }

    const { room, identity, role } = req.body ?? {};

    if (!room || !identity || !role) {
      return res.status(400).json({
        error: "Faltan room, identity o role."
      });
    }

    if (!["host", "guest", "viewer"].includes(role)) {
      return res.status(400).json({
        error: "Rol no válido."
      });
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

    res.json({
      token: await token.toJwt(),
      url: LIVEKIT_URL
    });

  } catch (error) {
    console.error("Error creando token:", error);

    res.status(500).json({
      error: "No se pudo crear el token."
    });
  }
});

// Servir la web compilada por Vite
if (existsSync(DIST_PATH)) {
  app.use(express.static(DIST_PATH));

  // Enviar index.html para las rutas de la aplicación
  app.use((req, res, next) => {
    if (req.method === "GET" && req.accepts("html")) {
      return res.sendFile(
        path.join(DIST_PATH, "index.html")
      );
    }

    next();
  });

  console.log("Archivos web encontrados:", DIST_PATH);
} else {
  console.error("ERROR: No existe la carpeta dist:", DIST_PATH);
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Streamforge iniciado en el puerto ${PORT}`);
  console.log(`LiveKit URL: ${LIVEKIT_URL ? "Configurada" : "FALTA CONFIGURAR"}`);
});
