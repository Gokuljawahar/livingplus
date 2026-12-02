import { createHmac, timingSafeEqual } from "node:crypto";
import { google } from "@ai-sdk/google";
import type { Database } from "@livingplus-app/db";
import { pgProperty, pgTenant } from "@livingplus-app/db/schema/livingplus";
import { generateText } from "ai";
import { desc, eq, ilike, inArray } from "drizzle-orm";
import { Hono } from "hono";

function whatsappEnabled(): boolean {
  return (
    process.env.ENABLE_WHATSAPP_CLOUD_API === "true" &&
    Boolean(
      process.env.WHATSAPP_APP_SECRET &&
      process.env.WHATSAPP_VERIFY_TOKEN &&
      process.env.WHATSAPP_TOKEN &&
      process.env.WHATSAPP_PHONE_NUMBER_ID,
    )
  );
}

function verifySubscription(token: string, mode: string, challenge: string): string | null {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN || "";
  if (mode !== "subscribe" || !expected || token.length !== expected.length) return null;
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected)) ? challenge : null;
}

function validSignature(rawBody: string, header: string | undefined): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET || "";
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("hex"));
  const given = Buffer.from(header.slice("sha256=".length));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

async function sendWhatsAppText(to: string, body: string): Promise<void> {
  const version = process.env.WHATSAPP_VERSION || "v21.0";
  const response = await fetch(
    `https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { preview_url: false, body: body.slice(0, 4000) },
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`WhatsApp send failed: ${response.status}`);
  }
}

export function createWhatsAppRoutes(db: Database) {
  const app = new Hono();

  app.get("/webhook", (c) => {
    const mode = c.req.query("hub.mode") || "";
    const token = c.req.query("hub.verify_token") || "";
    const challenge = c.req.query("hub.challenge") || "";
    const verified = verifySubscription(token, mode, challenge);
    if (!verified) return c.text("Forbidden", 403);
    return c.text(verified);
  });

  app.post("/webhook", async (c) => {
    if (!whatsappEnabled()) {
      return c.json({ ok: true, disabled: true });
    }

    const rawBody = await c.req.text();
    if (!validSignature(rawBody, c.req.header("x-hub-signature-256"))) {
      return c.json({ error: "Invalid signature" }, 403);
    }

    const payload = JSON.parse(rawBody) as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            messages?: Array<{
              id?: string;
              from?: string;
              type?: string;
              text?: { body?: string };
            }>;
          };
        }>;
      }>;
    };

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        for (const msg of change.value?.messages ?? []) {
          if (msg.type !== "text" || !msg.text?.body || !msg.from) continue;

          const phone = msg.from.replace(/\D/g, "");
          const last10 = phone.slice(-10);
          const [resident] = await db
            .select()
            .from(pgTenant)
            .where(ilike(pgTenant.phone, `%${last10}`))
            .orderBy(desc(pgTenant.createdAt))
            .limit(1);

          let propertyName = "LivingPlus PG";
          if (resident) {
            const [prop] = await db
              .select({ name: pgProperty.name })
              .from(pgProperty)
              .where(eq(pgProperty.id, resident.propertyId))
              .limit(1);
            if (prop) propertyName = prop.name;
          }

          const activeProps = resident
            ? []
            : await db
                .select({
                  name: pgProperty.name,
                  locality: pgProperty.locality,
                  city: pgProperty.city,
                })
                .from(pgProperty)
                .where(inArray(pgProperty.status, ["ACTIVE"]))
                .limit(5);

          const contextLine = resident
            ? `Sender is resident ${resident.name} (status: ${resident.status}, rent: ₹${resident.monthlyRent}) at ${propertyName}.`
            : `Sender is a guest. Featured PGs: ${activeProps.map((p) => `${p.name} (${p.locality}, ${p.city})`).join(", ") || "none listed yet"}.`;

          const { text } = await generateText({
            model: google("gemini-2.5-flash"),
            system: `You are the LivingPlus WhatsApp assistant. Reply concisely in plain text. ${contextLine}`,
            prompt: msg.text.body.slice(0, 2000),
          });

          await sendWhatsAppText(phone, text);
        }
      }
    }

    return c.json({ ok: true });
  });

  return app;
}
