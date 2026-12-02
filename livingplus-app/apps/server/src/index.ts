import { existsSync } from "node:fs";
import { join } from "node:path";
import { devToolsMiddleware } from "@ai-sdk/devtools";
import { google } from "@ai-sdk/google";
import { trpcServer } from "@hono/trpc-server";
import { appRouter } from "@livingplus-app/api/routers/index";
import {
  createUIMessageStreamResponse,
  generateText,
  streamText,
  toUIMessageStream,
  convertToModelMessages,
  wrapLanguageModel,
} from "ai";
import { initLogger } from "evlog";
import { createAILogger, createEvlogIntegration } from "evlog/ai";
import { createAxiomDrain } from "evlog/axiom";
import { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";
import { evlog, type EvlogVariables } from "evlog/hono";
import { Hono } from "hono";
import { createBunWebSocket, serveStatic } from "hono/bun";
import { cors } from "hono/cors";

import { createContext } from "./context";
import { desktopOrigins, ENV } from "./env.server";
import { createCronRoutes } from "./routes/cron";
import { createWhatsAppRoutes } from "./routes/whatsapp";
import { auth, db } from "./services";
import {
  createSignedUploadUrl,
  createSignedViewUrl,
  newFileKey,
  readLocalUpload,
  saveLocalUpload,
  verifyLocalToken,
} from "./services/storage";

initLogger({
  env: { service: "livingplus-app-server" },
});

const identifyUser = createAuthMiddleware(auth as BetterAuthInstance, {
  exclude: ["/api/auth/**"],
  maskEmail: true,
});

const app = new Hono<EvlogVariables>();

app.use(evlog({ drain: createAxiomDrain() }));
app.use("*", async (c, next) => {
  await identifyUser(c.get("log"), c.req.raw.headers, c.req.path);
  await next();
});

app.use(
  "/*",
  cors({
    origin: [ENV.CORS_ORIGIN, ...desktopOrigins],
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

app.on(["POST", "GET"], "/api/auth/*", async (c) => auth.handler(c.req.raw));

app.use(
  "/trpc/*",
  trpcServer({
    endpoint: "/trpc",
    router: appRouter,
    createContext: (_opts, context) => {
      return createContext({ context });
    },
  }),
);

app.post("/ai", async (c) => {
  const body = await c.req.json();
  const uiMessages = body.messages || [];
  const ai = createAILogger(c.get("log"));
  const model = wrapLanguageModel({
    model: google("gemini-2.5-flash"),
    middleware: devToolsMiddleware(),
  });
  const result = streamText({
    model: ai.wrap(model),
    system:
      "You are the LivingPlus PG & Co-living assistant. Help residents and PG owners with discovery, bookings, VibeCheck compatibility, rent & maintenance questions, and operations concisely.",
    messages: await convertToModelMessages(uiMessages),
    telemetry: {
      isEnabled: true,
      integrations: [createEvlogIntegration(ai)],
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
});

app.post("/api/ai/transcribe", async (c) => {
  const formData = await c.req.formData();
  const audio = formData.get("audio");
  if (!(audio instanceof File)) {
    return c.json({ error: "Missing audio file" }, 400);
  }
  const bytes = new Uint8Array(await audio.arrayBuffer());
  const { text } = await generateText({
    model: google("gemini-2.5-flash"),
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Transcribe this voice note accurately. Return only the transcript.",
          },
          { type: "file", data: bytes, mediaType: audio.type || "audio/webm" },
        ],
      },
    ],
  });
  return c.json({ transcript: text.trim() });
});

app.route("/cron", createCronRoutes(db));
app.route("/api/whatsapp", createWhatsAppRoutes(db));

app.post("/api/uploads/presign", async (c) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);

  const body = (await c.req.json().catch(() => ({}))) as {
    extension?: "webp" | "png" | "jpg" | "jpeg" | "pdf";
    contentType?: string;
  };
  const ext = body.extension ?? "webp";
  const contentType = body.contentType ?? (ext === "pdf" ? "application/pdf" : `image/${ext}`);
  const key = newFileKey(ext);
  const origin = new URL(c.req.url).origin;
  const result = await createSignedUploadUrl(key, contentType, origin);
  return c.json(result);
});

app.put("/api/uploads/local/:token", async (c) => {
  const fileKey = verifyLocalToken(c.req.param("token"));
  if (!fileKey) return c.json({ error: "Invalid or expired upload token" }, 403);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  await saveLocalUpload(fileKey, bytes);
  return c.json({ ok: true, fileKey });
});

app.get("/api/local-media/:token", async (c) => {
  const fileKey = verifyLocalToken(c.req.param("token"));
  if (!fileKey) return c.json({ error: "Invalid or expired media token" }, 403);
  const bytes = await readLocalUpload(fileKey);
  if (!bytes) return c.json({ error: "Not found" }, 404);
  const contentType = fileKey.endsWith(".pdf") ? "application/pdf" : "image/webp";
  return new Response(Buffer.from(bytes), { headers: { "Content-Type": contentType } });
});

app.get("/api/media/view-url", async (c) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);
  const fileKey = c.req.query("fileKey");
  if (!fileKey) return c.json({ error: "fileKey is required" }, 400);
  const origin = new URL(c.req.url).origin;
  const url = await createSignedViewUrl(fileKey, origin);
  return c.json({ url });
});

const { upgradeWebSocket, websocket } = createBunWebSocket();

app.get(
  "/ws/vibe-live",
  upgradeWebSocket(() => ({
    onOpen(_evt, ws) {
      ws.send(JSON.stringify({ type: "ready", message: "LivingPlus VibeLive connected" }));
    },
    async onMessage(evt, ws) {
      const raw = typeof evt.data === "string" ? evt.data : "";
      if (!raw) return;
      try {
        const msg = JSON.parse(raw) as { type?: string; text?: string };
        if (msg.type === "ping") {
          ws.send(JSON.stringify({ type: "pong" }));
          return;
        }
        if (msg.text) {
          const { text } = await generateText({
            model: google("gemini-2.5-flash"),
            system:
              "You are the LivingPlus VibeLive voice assistant. Reply in 1-2 short spoken sentences.",
            prompt: msg.text.slice(0, 1000),
          });
          ws.send(JSON.stringify({ type: "reply", text }));
        }
      } catch {
        ws.send(JSON.stringify({ type: "error", message: "Invalid message" }));
      }
    },
  })),
);

app.get("/health", (c) => {
  return c.text("OK");
});

const frontendDistDir = process.env.FRONTEND_DIST_DIR;
if (frontendDistDir && existsSync(frontendDistDir)) {
  app.use("/*", serveStatic({ root: frontendDistDir }));
  app.get("*", async (c, next) => {
    if (
      c.req.path.startsWith("/api/") ||
      c.req.path.startsWith("/trpc/") ||
      c.req.path.startsWith("/cron/") ||
      c.req.path === "/ai" ||
      c.req.path === "/health"
    ) {
      return next();
    }
    const indexPath = join(frontendDistDir, "index.html");
    if (existsSync(indexPath)) {
      return c.html(await Bun.file(indexPath).text());
    }
    return next();
  });
} else {
  app.get("/", (c) => {
    return c.text("OK");
  });
}

export default {
  port: Number(process.env.PORT ?? 3000),
  fetch: app.fetch,
  websocket,
};
