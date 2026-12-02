import type { Database } from "@livingplus-app/db";
import { pgPropertyAccess, pgTenant } from "@livingplus-app/db/schema/livingplus";
import { TRPCError } from "@trpc/server";
import { and, eq, or } from "drizzle-orm";

export async function assertPropertyAccess(
  db: Database,
  userId: string,
  propertyId: string,
  allowedRoles: readonly string[] = ["OWNER", "MANAGER", "STAFF"],
) {
  const [access] = await db
    .select()
    .from(pgPropertyAccess)
    .where(and(eq(pgPropertyAccess.userId, userId), eq(pgPropertyAccess.propertyId, propertyId)))
    .limit(1);

  if (!access || !allowedRoles.includes(access.role)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have access to this property",
    });
  }
  return access;
}

export async function findTenantForUser(
  db: Database,
  user: { phone?: string | null; email?: string | null },
  tenantId?: string,
) {
  const conditions = [];
  if (user.phone) conditions.push(eq(pgTenant.phone, user.phone));
  if (user.email) conditions.push(eq(pgTenant.email, user.email));
  if (conditions.length === 0) return null;

  const whereClause = tenantId
    ? and(eq(pgTenant.id, tenantId), or(...conditions))
    : or(...conditions);

  const rows = await db.select().from(pgTenant).where(whereClause);
  return rows;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function generateBookingRef(): string {
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `LP-${random}`;
}

export function generateInvoiceCode(period: string): string {
  const compact = period.replace("-", "");
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `INV-${compact}-${random}`;
}
