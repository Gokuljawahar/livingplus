import { google } from "@ai-sdk/google";
import {
  pgBed,
  pgConditionReport,
  pgMaintenanceTicket,
  pgPaymentClaim,
  pgProperty,
  pgRentEntry,
  pgResidentNotification,
  pgRoomChangeRequest,
  pgServiceOrder,
  pgTenant,
} from "@livingplus-app/db/schema/livingplus";
import {
  BLOOD_GROUPS,
  cleanVibeAnswers,
  isBloodGroup,
  isKycType,
  KYC_TYPES,
  LIMITS,
  PATTERNS,
  vibeMatch,
} from "@livingplus-app/shared";
import { TRPCError } from "@trpc/server";
import { generateText } from "ai";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";

import { protectedProcedure, router } from "../index";
import { findTenantForUser } from "../lib/property-access";

async function requireMyTenant(
  db: Parameters<typeof findTenantForUser>[0],
  user: { phone?: string | null; email?: string | null },
  tenantId: string,
) {
  const matches = await findTenantForUser(db, user, tenantId);
  if (!matches || matches.length === 0) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Resident stay not found for your account" });
  }
  return matches[0]!;
}

export const tenantRouter = router({
  stays: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.session.user as { phone?: string | null; email?: string | null };
    const stays = await findTenantForUser(ctx.db, user);
    if (!stays || stays.length === 0) return [];

    const propertyIds = [...new Set(stays.map((s) => s.propertyId))];
    const properties = await ctx.db
      .select()
      .from(pgProperty)
      .where(inArray(pgProperty.id, propertyIds));

    const tenantIds = stays.map((s) => s.id);
    const rentEntries = await ctx.db
      .select()
      .from(pgRentEntry)
      .where(inArray(pgRentEntry.tenantId, tenantIds))
      .orderBy(desc(pgRentEntry.dueDate));

    return stays.map((stay) => ({
      ...stay,
      property: properties.find((p) => p.id === stay.propertyId) ?? null,
      rentEntries: rentEntries.filter((r) => r.tenantId === stay.id),
    }));
  }),

  updateProfile: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        permanentAddress: z.string().max(LIMITS.profileText).optional(),
        bloodGroup: z
          .string()
          .refine((v) => isBloodGroup(v, BLOOD_GROUPS), "Invalid blood group")
          .optional(),
        institutionOrEmployer: z.string().max(LIMITS.profileText).optional(),
        emergencyName: z.string().max(LIMITS.profileText).optional(),
        emergencyPhone: z.string().max(LIMITS.emergencyPhone).optional(),
        kycType: z
          .string()
          .refine((v) => isKycType(v, KYC_TYPES), "Invalid KYC type")
          .optional(),
        kycDocumentUrl: z.string().min(1).optional(),
        foodOptOut: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      await requireMyTenant(ctx.db, user, input.tenantId);
      const { tenantId, ...fields } = input;
      const [updated] = await ctx.db
        .update(pgTenant)
        .set(fields)
        .where(eq(pgTenant.id, tenantId))
        .returning();
      return updated;
    }),

  maintenanceList: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.session.user as { phone?: string | null; email?: string | null };
    const stays = await findTenantForUser(ctx.db, user);
    if (!stays || stays.length === 0) return [];

    return ctx.db
      .select()
      .from(pgMaintenanceTicket)
      .where(
        inArray(
          pgMaintenanceTicket.tenantId,
          stays.map((s) => s.id),
        ),
      )
      .orderBy(desc(pgMaintenanceTicket.createdAt));
  }),

  maintenanceCreate: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        title: z.string().min(2).max(LIMITS.ticketTitle),
        description: z.string().min(2).max(LIMITS.ticketDetails),
        category: z.string().default("OTHER"),
        priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
        imageUrl: z.string().url().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stay = await requireMyTenant(ctx.db, user, input.tenantId);

      const [ticket] = await ctx.db
        .insert(pgMaintenanceTicket)
        .values({
          propertyId: stay.propertyId,
          bedId: stay.bedId,
          tenantId: stay.id,
          title: input.title,
          description: input.description,
          category: input.category,
          priority: input.priority,
          imageUrl: input.imageUrl ?? null,
        })
        .returning();
      return ticket;
    }),

  notificationsList: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.session.user as { phone?: string | null; email?: string | null };
    const stays = await findTenantForUser(ctx.db, user);
    if (!stays || stays.length === 0) return [];

    return ctx.db
      .select()
      .from(pgResidentNotification)
      .where(
        inArray(
          pgResidentNotification.tenantId,
          stays.map((s) => s.id),
        ),
      )
      .orderBy(desc(pgResidentNotification.createdAt));
  }),

  markNotificationRead: protectedProcedure
    .input(z.object({ notificationId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stays = await findTenantForUser(ctx.db, user);
      if (!stays || stays.length === 0) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Notification not found" });
      }
      const [updated] = await ctx.db
        .update(pgResidentNotification)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(pgResidentNotification.id, input.notificationId),
            inArray(
              pgResidentNotification.tenantId,
              stays.map((s) => s.id),
            ),
          ),
        )
        .returning();
      return updated;
    }),

  paymentClaimsList: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.session.user as { phone?: string | null; email?: string | null };
    const stays = await findTenantForUser(ctx.db, user);
    if (!stays || stays.length === 0) return [];

    return ctx.db
      .select()
      .from(pgPaymentClaim)
      .where(
        inArray(
          pgPaymentClaim.tenantId,
          stays.map((s) => s.id),
        ),
      )
      .orderBy(desc(pgPaymentClaim.createdAt));
  }),

  paymentClaimCreate: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        rentEntryId: z.string().uuid(),
        amount: z.number().positive(),
        reference: z.string().regex(PATTERNS.paymentReference, "Invalid payment reference"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stay = await requireMyTenant(ctx.db, user, input.tenantId);

      const [claim] = await ctx.db
        .insert(pgPaymentClaim)
        .values({
          propertyId: stay.propertyId,
          tenantId: stay.id,
          rentEntryId: input.rentEntryId,
          amount: input.amount,
          reference: input.reference.trim(),
        })
        .returning();
      return claim;
    }),

  submitNotice: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid(), moveOutDate: z.coerce.date() }))
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      await requireMyTenant(ctx.db, user, input.tenantId);

      const [updated] = await ctx.db
        .update(pgTenant)
        .set({ noticeDate: new Date(), moveOutDate: input.moveOutDate })
        .where(eq(pgTenant.id, input.tenantId))
        .returning();
      return updated;
    }),

  cancelNotice: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      await requireMyTenant(ctx.db, user, input.tenantId);

      const [updated] = await ctx.db
        .update(pgTenant)
        .set({ noticeDate: null, moveOutDate: null })
        .where(eq(pgTenant.id, input.tenantId))
        .returning();
      return updated;
    }),

  saveVibe: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        answers: z.record(z.string(), z.number().int().min(0).max(2)),
        vibeSummary: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      await requireMyTenant(ctx.db, user, input.tenantId);
      const cleaned = cleanVibeAnswers(input.answers);
      if (!cleaned) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid VibeCheck answers" });
      }
      const [updated] = await ctx.db
        .update(pgTenant)
        .set({
          vibeAnswers: cleaned as Record<string, 0 | 1 | 2>,
          vibeSummary: input.vibeSummary ?? null,
        })
        .where(eq(pgTenant.id, input.tenantId))
        .returning();
      return updated;
    }),

  vibeMatch: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stay = await requireMyTenant(ctx.db, user, input.tenantId);
      const myVibe = cleanVibeAnswers(stay.vibeAnswers);
      if (!myVibe) return { score: null, compared: 0, reasons: [] };

      const peers = await ctx.db
        .select({ vibeAnswers: pgTenant.vibeAnswers })
        .from(pgTenant)
        .where(
          and(
            eq(pgTenant.propertyId, stay.propertyId),
            eq(pgTenant.status, "ACTIVE"),
            ne(pgTenant.id, stay.id),
          ),
        );

      const peerVibes = peers
        .map((p) => cleanVibeAnswers(p.vibeAnswers))
        .filter((v): v is Record<string, number> => v !== null);
      return vibeMatch(myVibe, peerVibes);
    }),

  roomChangesList: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.session.user as { phone?: string | null; email?: string | null };
    const stays = await findTenantForUser(ctx.db, user);
    if (!stays || stays.length === 0) return [];

    return ctx.db
      .select()
      .from(pgRoomChangeRequest)
      .where(
        inArray(
          pgRoomChangeRequest.requesterId,
          stays.map((s) => s.id),
        ),
      )
      .orderBy(desc(pgRoomChangeRequest.createdAt));
  }),

  roomChangeCreate: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        requestType: z.enum(["SWAP", "TRANSFER"]).default("SWAP"),
        toBedId: z.string().uuid().optional(),
        preferences: z.string().max(500).optional(),
        reason: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stay = await requireMyTenant(ctx.db, user, input.tenantId);

      const [req] = await ctx.db
        .insert(pgRoomChangeRequest)
        .values({
          propertyId: stay.propertyId,
          requesterId: stay.id,
          requestType: input.requestType,
          fromBedId: stay.bedId,
          toBedId: input.toBedId ?? null,
          preferences: input.preferences ?? null,
          reason: input.reason ?? null,
        })
        .returning();
      return req;
    }),

  vacantBeds: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stay = await requireMyTenant(ctx.db, user, input.tenantId);
      return ctx.db
        .select()
        .from(pgBed)
        .where(and(eq(pgBed.propertyId, stay.propertyId), eq(pgBed.status, "AVAILABLE")));
    }),

  serviceOrdersList: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      await requireMyTenant(ctx.db, user, input.tenantId);
      return ctx.db
        .select()
        .from(pgServiceOrder)
        .where(eq(pgServiceOrder.tenantId, input.tenantId))
        .orderBy(desc(pgServiceOrder.forDate));
    }),

  serviceOrderCreate: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        type: z.enum(["MEAL", "HOUSEKEEPING"]),
        forDate: z.coerce.date(),
        slot: z.string().min(2),
        quantity: z.number().int().min(1).default(1),
        unitPrice: z.number().min(0).default(0),
        notes: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stay = await requireMyTenant(ctx.db, user, input.tenantId);
      const [order] = await ctx.db
        .insert(pgServiceOrder)
        .values({
          propertyId: stay.propertyId,
          tenantId: stay.id,
          type: input.type,
          forDate: input.forDate,
          slot: input.slot,
          quantity: input.quantity,
          unitPrice: input.unitPrice,
          notes: input.notes ?? null,
        })
        .returning();
      return order;
    }),

  serviceOrderCancel: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid(), orderId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      await requireMyTenant(ctx.db, user, input.tenantId);
      const [updated] = await ctx.db
        .update(pgServiceOrder)
        .set({ status: "CANCELLED" })
        .where(
          and(eq(pgServiceOrder.id, input.orderId), eq(pgServiceOrder.tenantId, input.tenantId)),
        )
        .returning();
      return updated;
    }),

  conditionReportsList: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      await requireMyTenant(ctx.db, user, input.tenantId);
      return ctx.db
        .select()
        .from(pgConditionReport)
        .where(eq(pgConditionReport.tenantId, input.tenantId))
        .orderBy(desc(pgConditionReport.createdAt));
    }),

  conditionReportCreate: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        kind: z.enum(["MOVE_IN", "MOVE_OUT"]),
        notes: z.string().max(1000).optional(),
        photoUrls: z.array(z.string().min(1)).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stay = await requireMyTenant(ctx.db, user, input.tenantId);
      const [report] = await ctx.db
        .insert(pgConditionReport)
        .values({
          propertyId: stay.propertyId,
          tenantId: stay.id,
          kind: input.kind,
          notes: input.notes ?? null,
          photoUrls: input.photoUrls,
          createdBy: ctx.session.user.id,
          createdByRole: "RESIDENT",
        })
        .returning();
      return report;
    }),

  kycCheck: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stay = await requireMyTenant(ctx.db, user, input.tenantId);

      const { text } = await generateText({
        model: google("gemini-2.5-flash"),
        system:
          "You are a KYC completeness checker for a PG onboarding flow. Summarize whether the resident's KYC type and document URL are ready for owner verification in 2 short sentences. Never ask for or output full ID numbers.",
        prompt: `Resident: ${stay.name}, KYC Type: ${stay.kycType || "missing"}, Document Uploaded: ${Boolean(stay.kycDocumentUrl)}, Already Verified: ${stay.kycVerified}.`,
      });

      const check = {
        kycType: stay.kycType,
        hasDocument: Boolean(stay.kycDocumentUrl),
        summary: text,
        checkedAt: new Date().toISOString(),
      };

      await ctx.db.update(pgTenant).set({ kycAiCheck: check }).where(eq(pgTenant.id, stay.id));
      return check;
    }),

  roomChangeMatches: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stay = await requireMyTenant(ctx.db, user, input.tenantId);

      return ctx.db
        .select()
        .from(pgRoomChangeRequest)
        .where(
          and(
            eq(pgRoomChangeRequest.propertyId, stay.propertyId),
            eq(pgRoomChangeRequest.status, "PENDING_MATCH"),
            ne(pgRoomChangeRequest.requesterId, stay.id),
          ),
        )
        .orderBy(desc(pgRoomChangeRequest.createdAt));
    }),

  proposeRoomSwap: protectedProcedure
    .input(z.object({ requestId: z.string().uuid(), tenantId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      const stay = await requireMyTenant(ctx.db, user, input.tenantId);

      const [updated] = await ctx.db
        .update(pgRoomChangeRequest)
        .set({ partnerId: stay.id, status: "PARTNER_PROPOSED" })
        .where(eq(pgRoomChangeRequest.id, input.requestId))
        .returning();
      return updated;
    }),

  respondRoomSwap: protectedProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        tenantId: z.string().uuid(),
        accept: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user as { phone?: string | null; email?: string | null };
      await requireMyTenant(ctx.db, user, input.tenantId);

      const [updated] = await ctx.db
        .update(pgRoomChangeRequest)
        .set({
          status: input.accept ? "PENDING_OWNER" : "PENDING_MATCH",
          partnerId: input.accept ? undefined : null,
        })
        .where(
          and(
            eq(pgRoomChangeRequest.id, input.requestId),
            eq(pgRoomChangeRequest.requesterId, input.tenantId),
          ),
        )
        .returning();
      return updated;
    }),
});
