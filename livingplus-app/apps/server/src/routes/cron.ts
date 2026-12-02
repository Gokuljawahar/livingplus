import { timingSafeEqual } from "node:crypto";
import type { Database } from "@livingplus-app/db";
import {
  pgBed,
  pgBooking,
  pgProperty,
  pgRentEntry,
  pgResidentNotification,
  pgTenant,
} from "@livingplus-app/db/schema/livingplus";
import { and, eq, inArray, lt } from "drizzle-orm";
import { Hono } from "hono";

function secretMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function currentPeriod(now = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

async function verifyCronAuth(authHeader: string | undefined, xCronSecret: string | undefined) {
  const secret = process.env.CRON_SECRET;
  const audience = process.env.CRON_OIDC_AUDIENCE;
  const allowedSa = process.env.CRON_SERVICE_ACCOUNT;

  if (!secret && !audience) return { ok: false, status: 404 as const };

  const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const candidate = bearer || xCronSecret || "";
  if (!candidate) return { ok: false, status: 401 as const };

  if (secret && secretMatches(candidate, secret)) {
    return { ok: true, status: 200 as const };
  }

  if (audience && bearer) {
    try {
      const res = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(bearer)}`,
      );
      if (res.ok) {
        const payload = (await res.json()) as {
          aud?: string;
          email?: string;
          email_verified?: string | boolean;
        };
        const verified = payload.email_verified === true || payload.email_verified === "true";
        if (verified && payload.aud === audience && (!allowedSa || payload.email === allowedSa)) {
          return { ok: true, status: 200 as const };
        }
      }
    } catch {
      // fall through to 403
    }
  }

  return { ok: false, status: 403 as const };
}

export function createCronRoutes(db: Database) {
  const app = new Hono();

  app.use("*", async (c, next) => {
    const auth = await verifyCronAuth(c.req.header("authorization"), c.req.header("x-cron-secret"));
    if (!auth.ok) {
      return c.json({ error: auth.status === 404 ? "Not found" : "Unauthorized" }, auth.status);
    }
    await next();
  });

  app.post("/expire-locks", async (c) => {
    const now = new Date();
    const expired = await db
      .update(pgBooking)
      .set({ status: "EXPIRED" })
      .where(and(eq(pgBooking.status, "PENDING"), lt(pgBooking.lockExpiresAt, now)))
      .returning({ id: pgBooking.id, bedId: pgBooking.bedId });

    for (const booking of expired) {
      if (booking.bedId) {
        await db
          .update(pgBed)
          .set({ status: "AVAILABLE" })
          .where(and(eq(pgBed.id, booking.bedId), eq(pgBed.status, "HELD")));
      }
    }
    return c.json({ job: "expire-locks", expiredCount: expired.length });
  });

  app.post("/monthly-rent", async (c) => {
    const now = new Date();
    const period = currentPeriod(now);

    const activeTenants = await db.select().from(pgTenant).where(eq(pgTenant.status, "ACTIVE"));

    if (activeTenants.length === 0) {
      return c.json({ job: "monthly-rent", period, created: 0 });
    }

    const properties = await db
      .select({ id: pgProperty.id, rentDueDay: pgProperty.rentDueDay })
      .from(pgProperty)
      .where(inArray(pgProperty.id, [...new Set(activeTenants.map((t) => t.propertyId))]));

    const dueDayMap = new Map(properties.map((p) => [p.id, p.rentDueDay]));
    let created = 0;

    for (const tenant of activeTenants) {
      const dueDay = dueDayMap.get(tenant.propertyId) ?? 5;
      const dueDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), dueDay));
      const code = `INV-${period.replace("-", "")}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

      const inserted = await db
        .insert(pgRentEntry)
        .values({
          propertyId: tenant.propertyId,
          tenantId: tenant.id,
          entryType: "RENT",
          period,
          amount: tenant.monthlyRent,
          dueDate,
          invoiceCode: code,
        })
        .onConflictDoNothing()
        .returning({ id: pgRentEntry.id });

      if (inserted.length > 0) created += 1;
    }

    return c.json({ job: "monthly-rent", period, created });
  });

  app.post("/rent-reminders", async (c) => {
    const now = new Date();
    const dueEntries = await db
      .select()
      .from(pgRentEntry)
      .where(inArray(pgRentEntry.status, ["DUE", "PARTIAL", "OVERDUE"]));

    let sent = 0;
    for (const entry of dueEntries) {
      const recentlyReminded =
        entry.lastReminderAt &&
        now.getTime() - entry.lastReminderAt.getTime() < 24 * 60 * 60 * 1000;
      if (recentlyReminded) continue;

      const remaining = Math.max(0, entry.amount - entry.paidAmount);
      if (remaining <= 0) continue;

      await db.insert(pgResidentNotification).values({
        propertyId: entry.propertyId,
        tenantId: entry.tenantId,
        type: "RENT_REMINDER",
        title: `Rent reminder for ${entry.period}`,
        message: `₹${remaining.toLocaleString("en-IN")} is due for ${entry.period}.`,
        entityId: entry.id,
      });

      await db.update(pgRentEntry).set({ lastReminderAt: now }).where(eq(pgRentEntry.id, entry.id));

      sent += 1;
    }

    return c.json({ job: "rent-reminders", sent });
  });

  return app;
}
