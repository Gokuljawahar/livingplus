import { google } from "@ai-sdk/google";
import { user } from "@livingplus-app/db/schema/auth";
import {
  pgBed,
  pgBooking,
  pgConditionReport,
  pgElectricityBill,
  pgExpense,
  pgMaintenanceTicket,
  pgPaymentClaim,
  pgProperty,
  pgPropertyAccess,
  pgRentEntry,
  pgResidentNotification,
  pgRoom,
  pgRoomChangeRequest,
  pgServiceOrder,
  pgTenant,
  phAuditLog,
} from "@livingplus-app/db/schema/livingplus";
import { isValidPhone, isValidUpiId, LIMITS, PATTERNS } from "@livingplus-app/shared";
import { TRPCError } from "@trpc/server";
import { generateText } from "ai";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { protectedProcedure, router } from "../index";
import { assertPropertyAccess, generateInvoiceCode, slugify } from "../lib/property-access";

async function getOwnedPropertyIds(db: Parameters<typeof assertPropertyAccess>[0], userId: string) {
  const rows = await db
    .select({ propertyId: pgPropertyAccess.propertyId })
    .from(pgPropertyAccess)
    .where(eq(pgPropertyAccess.userId, userId));
  return rows.map((r) => r.propertyId);
}

export const ownerRouter = router({
  propertiesList: protectedProcedure.query(async ({ ctx }) => {
    const propertyIds = await getOwnedPropertyIds(ctx.db, ctx.session.user.id);
    if (propertyIds.length === 0) return [];

    const properties = await ctx.db
      .select()
      .from(pgProperty)
      .where(inArray(pgProperty.id, propertyIds))
      .orderBy(desc(pgProperty.createdAt));

    const rooms = await ctx.db.select().from(pgRoom).where(inArray(pgRoom.propertyId, propertyIds));

    const beds = await ctx.db.select().from(pgBed).where(inArray(pgBed.propertyId, propertyIds));

    return properties.map((prop) => {
      const propRooms = rooms.filter((r) => r.propertyId === prop.id);
      const propBeds = beds.filter((b) => b.propertyId === prop.id);
      return {
        ...prop,
        rooms: propRooms.map((room) => ({
          ...room,
          beds: propBeds.filter((b) => b.roomId === room.id),
        })),
      };
    });
  }),

  propertyCreate: protectedProcedure
    .input(
      z.object({
        name: z.string().min(2).max(150),
        address: z.string().min(4),
        locality: z.string().min(2),
        city: z.string().default("Chennai"),
        description: z.string().optional(),
        contactPhone: z.string().optional(),
        genderPolicy: z.string().default("ANY"),
        propertyType: z.string().default("PG"),
        tagline: z.string().optional(),
        upiId: z
          .string()
          .refine((v) => !v || isValidUpiId(v), "Enter a valid UPI ID")
          .optional(),
        amenities: z.array(z.string()).default([]),
        houseRules: z.array(z.string()).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const baseSlug = slugify(input.name) || "pg";
      const uniqueSlug = `${baseSlug}-${Math.random().toString(36).substring(2, 6)}`;

      const [property] = await ctx.db
        .insert(pgProperty)
        .values({
          ...input,
          slug: uniqueSlug,
          upiId: input.upiId || null,
        })
        .returning();

      if (!property) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create property",
        });
      }

      await ctx.db.insert(pgPropertyAccess).values({
        propertyId: property.id,
        userId: ctx.session.user.id,
        role: "OWNER",
      });

      return property;
    }),

  propertyUpdate: protectedProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        name: z.string().min(2).max(150).optional(),
        description: z.string().optional(),
        address: z.string().optional(),
        locality: z.string().optional(),
        city: z.string().optional(),
        contactPhone: z.string().optional(),
        genderPolicy: z.string().optional(),
        propertyType: z.string().optional(),
        tagline: z.string().optional(),
        upiId: z.string().optional(),
        status: z.enum(["ACTIVE", "INACTIVE", "DRAFT"]).optional(),
        amenities: z.array(z.string()).optional(),
        houseRules: z.array(z.string()).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId, [
        "OWNER",
        "MANAGER",
      ]);
      const { propertyId, ...fields } = input;
      const [updated] = await ctx.db
        .update(pgProperty)
        .set(fields)
        .where(eq(pgProperty.id, propertyId))
        .returning();
      return updated;
    }),

  propertyDelete: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId, ["OWNER"]);
      await ctx.db.delete(pgProperty).where(eq(pgProperty.id, input.propertyId));
      return { ok: true };
    }),

  roomCreate: protectedProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        roomNumber: z.string().min(1),
        floor: z.number().int().optional(),
        block: z.string().optional(),
        roomType: z.string().default("SHARED"),
        monthlyRent: z.number().positive(),
        depositAmount: z.number().min(0).default(0),
        hasAc: z.boolean().default(false),
        foodIncluded: z.boolean().default(false),
        foodCharge: z.number().min(0).default(0),
        bedCount: z.number().int().min(1).max(20).default(2),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId, [
        "OWNER",
        "MANAGER",
      ]);
      const { bedCount, ...roomFields } = input;
      const [room] = await ctx.db.insert(pgRoom).values(roomFields).returning();
      if (!room) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to create room" });
      }

      const bedValues = Array.from({ length: bedCount }, (_, idx) => ({
        propertyId: input.propertyId,
        roomId: room.id,
        label: `${input.roomNumber}-B${idx + 1}`,
        status: "AVAILABLE",
      }));
      const beds = await ctx.db.insert(pgBed).values(bedValues).returning();
      return { ...room, beds };
    }),

  bedUpdateStatus: protectedProcedure
    .input(
      z.object({
        bedId: z.string().uuid(),
        status: z.enum(["AVAILABLE", "OCCUPIED", "RESERVED", "MAINTENANCE", "HELD"]),
        maintenanceNote: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [bed] = await ctx.db.select().from(pgBed).where(eq(pgBed.id, input.bedId)).limit(1);
      if (!bed) throw new TRPCError({ code: "NOT_FOUND", message: "Bed not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, bed.propertyId);

      const [updated] = await ctx.db
        .update(pgBed)
        .set({ status: input.status, maintenanceNote: input.maintenanceNote ?? null })
        .where(eq(pgBed.id, input.bedId))
        .returning();
      return updated;
    }),

  bookingsList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const propertyIds = input?.propertyId
        ? [input.propertyId]
        : await getOwnedPropertyIds(ctx.db, ctx.session.user.id);
      if (propertyIds.length === 0) return [];
      if (input?.propertyId) {
        await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      }

      return ctx.db
        .select()
        .from(pgBooking)
        .where(inArray(pgBooking.propertyId, propertyIds))
        .orderBy(desc(pgBooking.createdAt));
    }),

  bookingUpdateStatus: protectedProcedure
    .input(
      z.object({
        bookingId: z.string().uuid(),
        status: z.enum(["APPROVED", "REJECTED"]),
        rejectionReason: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [booking] = await ctx.db
        .select()
        .from(pgBooking)
        .where(eq(pgBooking.id, input.bookingId))
        .limit(1);
      if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "Booking not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, booking.propertyId);

      const [updated] = await ctx.db
        .update(pgBooking)
        .set({
          status: input.status,
          rejectionReason: input.rejectionReason ?? null,
        })
        .where(eq(pgBooking.id, booking.id))
        .returning();

      if (input.status === "APPROVED") {
        let monthlyRent = 0;
        let depositAmount = 0;
        if (booking.bedId) {
          const [bed] = await ctx.db
            .select()
            .from(pgBed)
            .where(eq(pgBed.id, booking.bedId))
            .limit(1);
          if (bed) {
            await ctx.db.update(pgBed).set({ status: "RESERVED" }).where(eq(pgBed.id, bed.id));
            const [room] = await ctx.db
              .select()
              .from(pgRoom)
              .where(eq(pgRoom.id, bed.roomId))
              .limit(1);
            if (room) {
              monthlyRent = room.monthlyRent;
              depositAmount = room.depositAmount;
            }
          }
        }
        await ctx.db.insert(pgTenant).values({
          propertyId: booking.propertyId,
          bedId: booking.bedId,
          bookingId: booking.id,
          name: booking.residentName,
          phone: booking.phone,
          email: booking.email,
          moveInDate: booking.moveInDate,
          moveOutDate: booking.moveOutDate,
          monthlyRent,
          depositAmount,
          vibeAnswers: booking.vibeAnswers,
          vibeSummary: booking.vibeSummary,
          status: "RESERVED",
        });
      } else if (booking.bedId) {
        await ctx.db
          .update(pgBed)
          .set({ status: "AVAILABLE" })
          .where(and(eq(pgBed.id, booking.bedId), eq(pgBed.status, "HELD")));
      }

      return updated;
    }),

  tenantsList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const propertyIds = input?.propertyId
        ? [input.propertyId]
        : await getOwnedPropertyIds(ctx.db, ctx.session.user.id);
      if (propertyIds.length === 0) return [];
      if (input?.propertyId) {
        await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      }

      return ctx.db
        .select()
        .from(pgTenant)
        .where(inArray(pgTenant.propertyId, propertyIds))
        .orderBy(desc(pgTenant.createdAt));
    }),

  tenantCheckIn: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const [tenant] = await ctx.db
        .select()
        .from(pgTenant)
        .where(eq(pgTenant.id, input.tenantId))
        .limit(1);
      if (!tenant) throw new TRPCError({ code: "NOT_FOUND", message: "Tenant not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, tenant.propertyId);

      const [updated] = await ctx.db
        .update(pgTenant)
        .set({ status: "ACTIVE", checkedInAt: new Date() })
        .where(eq(pgTenant.id, tenant.id))
        .returning();

      if (tenant.bedId) {
        await ctx.db.update(pgBed).set({ status: "OCCUPIED" }).where(eq(pgBed.id, tenant.bedId));
      }
      return updated;
    }),

  tenantCheckOut: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        depositDeductions: z.number().min(0).default(0),
        checkoutNote: z.string().max(1000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [tenant] = await ctx.db
        .select()
        .from(pgTenant)
        .where(eq(pgTenant.id, input.tenantId))
        .limit(1);
      if (!tenant) throw new TRPCError({ code: "NOT_FOUND", message: "Tenant not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, tenant.propertyId);

      const refundAmount = Math.max(0, tenant.depositReceived - input.depositDeductions);
      const [updated] = await ctx.db
        .update(pgTenant)
        .set({
          status: "CHECKED_OUT",
          checkedOutAt: new Date(),
          depositDeductions: input.depositDeductions,
          depositRefundAmount: refundAmount,
          depositRefundStatus: refundAmount > 0 ? "PENDING" : "NOT_APPLICABLE",
          checkoutNote: input.checkoutNote ?? null,
        })
        .where(eq(pgTenant.id, tenant.id))
        .returning();

      if (tenant.bedId) {
        await ctx.db.update(pgBed).set({ status: "AVAILABLE" }).where(eq(pgBed.id, tenant.bedId));
      }
      return updated;
    }),

  rentList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const propertyIds = input?.propertyId
        ? [input.propertyId]
        : await getOwnedPropertyIds(ctx.db, ctx.session.user.id);
      if (propertyIds.length === 0) return [];
      if (input?.propertyId) {
        await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      }

      return ctx.db
        .select()
        .from(pgRentEntry)
        .where(inArray(pgRentEntry.propertyId, propertyIds))
        .orderBy(desc(pgRentEntry.dueDate));
    }),

  rentCreate: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        period: z.string().regex(PATTERNS.yearMonth, "Period must be YYYY-MM"),
        amount: z.number().positive(),
        dueDate: z.coerce.date(),
        entryType: z.string().default("RENT"),
        notes: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [tenant] = await ctx.db
        .select()
        .from(pgTenant)
        .where(eq(pgTenant.id, input.tenantId))
        .limit(1);
      if (!tenant) throw new TRPCError({ code: "NOT_FOUND", message: "Tenant not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, tenant.propertyId);

      const [entry] = await ctx.db
        .insert(pgRentEntry)
        .values({
          propertyId: tenant.propertyId,
          tenantId: tenant.id,
          entryType: input.entryType,
          period: input.period,
          amount: input.amount,
          dueDate: input.dueDate,
          notes: input.notes ?? null,
          invoiceCode: generateInvoiceCode(input.period),
        })
        .returning();
      return entry;
    }),

  rentRecordPayment: protectedProcedure
    .input(
      z.object({
        entryId: z.string().uuid(),
        paidAmount: z.number().positive(),
        method: z.string().default("UPI"),
        reference: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [entry] = await ctx.db
        .select()
        .from(pgRentEntry)
        .where(eq(pgRentEntry.id, input.entryId))
        .limit(1);
      if (!entry) throw new TRPCError({ code: "NOT_FOUND", message: "Rent entry not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, entry.propertyId);

      const totalPaid = entry.paidAmount + input.paidAmount;
      const status = totalPaid >= entry.amount ? "PAID" : "PARTIAL";

      const [updated] = await ctx.db
        .update(pgRentEntry)
        .set({
          paidAmount: totalPaid,
          status,
          paidAt: new Date(),
          method: input.method,
          reference: input.reference ?? entry.reference,
        })
        .where(eq(pgRentEntry.id, entry.id))
        .returning();
      return updated;
    }),

  expensesList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const propertyIds = input?.propertyId
        ? [input.propertyId]
        : await getOwnedPropertyIds(ctx.db, ctx.session.user.id);
      if (propertyIds.length === 0) return [];
      if (input?.propertyId) {
        await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      }

      return ctx.db
        .select()
        .from(pgExpense)
        .where(inArray(pgExpense.propertyId, propertyIds))
        .orderBy(desc(pgExpense.spentOn));
    }),

  expenseCreate: protectedProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        category: z.string().default("OTHER"),
        amount: z.number().positive(),
        spentOn: z.coerce.date(),
        note: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      const [expense] = await ctx.db
        .insert(pgExpense)
        .values({
          ...input,
          note: input.note ?? null,
          createdBy: ctx.session.user.id,
        })
        .returning();
      return expense;
    }),

  expenseDelete: protectedProcedure
    .input(z.object({ expenseId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const [expense] = await ctx.db
        .select()
        .from(pgExpense)
        .where(eq(pgExpense.id, input.expenseId))
        .limit(1);
      if (!expense) throw new TRPCError({ code: "NOT_FOUND", message: "Expense not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, expense.propertyId);
      await ctx.db.delete(pgExpense).where(eq(pgExpense.id, expense.id));
      return { ok: true };
    }),

  paymentClaimsList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const propertyIds = input?.propertyId
        ? [input.propertyId]
        : await getOwnedPropertyIds(ctx.db, ctx.session.user.id);
      if (propertyIds.length === 0) return [];
      if (input?.propertyId) {
        await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      }
      return ctx.db
        .select()
        .from(pgPaymentClaim)
        .where(inArray(pgPaymentClaim.propertyId, propertyIds))
        .orderBy(desc(pgPaymentClaim.createdAt));
    }),

  paymentClaimReview: protectedProcedure
    .input(
      z.object({
        claimId: z.string().uuid(),
        status: z.enum(["APPROVED", "REJECTED"]),
        responseNote: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [claim] = await ctx.db
        .select()
        .from(pgPaymentClaim)
        .where(eq(pgPaymentClaim.id, input.claimId))
        .limit(1);
      if (!claim) throw new TRPCError({ code: "NOT_FOUND", message: "Claim not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, claim.propertyId);

      const [updated] = await ctx.db
        .update(pgPaymentClaim)
        .set({
          status: input.status,
          reviewedBy: ctx.session.user.id,
          reviewedAt: new Date(),
          responseNote: input.responseNote ?? null,
        })
        .where(eq(pgPaymentClaim.id, claim.id))
        .returning();

      if (input.status === "APPROVED") {
        const [entry] = await ctx.db
          .select()
          .from(pgRentEntry)
          .where(eq(pgRentEntry.id, claim.rentEntryId))
          .limit(1);
        if (entry) {
          const totalPaid = entry.paidAmount + claim.amount;
          await ctx.db
            .update(pgRentEntry)
            .set({
              paidAmount: totalPaid,
              status: totalPaid >= entry.amount ? "PAID" : "PARTIAL",
              paidAt: new Date(),
              method: "UPI",
              reference: claim.reference,
            })
            .where(eq(pgRentEntry.id, entry.id));
        }

        await ctx.db.insert(pgResidentNotification).values({
          propertyId: claim.propertyId,
          tenantId: claim.tenantId,
          type: "PAYMENT_APPROVED",
          title: "Payment verified",
          message: `Your payment claim (${claim.reference}) of ₹${claim.amount} was approved.`,
          entityId: claim.id,
        });
      }
      return updated;
    }),

  maintenanceList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const propertyIds = input?.propertyId
        ? [input.propertyId]
        : await getOwnedPropertyIds(ctx.db, ctx.session.user.id);
      if (propertyIds.length === 0) return [];
      if (input?.propertyId) {
        await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      }
      return ctx.db
        .select()
        .from(pgMaintenanceTicket)
        .where(inArray(pgMaintenanceTicket.propertyId, propertyIds))
        .orderBy(desc(pgMaintenanceTicket.createdAt));
    }),

  maintenanceCreate: protectedProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        title: z.string().min(2).max(LIMITS.ticketTitle),
        description: z.string().min(2).max(LIMITS.ticketDetails),
        category: z.string().default("OTHER"),
        priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      const [ticket] = await ctx.db.insert(pgMaintenanceTicket).values(input).returning();
      return ticket;
    }),

  maintenanceUpdateStatus: protectedProcedure
    .input(
      z.object({
        ticketId: z.string().uuid(),
        status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]),
        assignedTo: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [ticket] = await ctx.db
        .select()
        .from(pgMaintenanceTicket)
        .where(eq(pgMaintenanceTicket.id, input.ticketId))
        .limit(1);
      if (!ticket) throw new TRPCError({ code: "NOT_FOUND", message: "Ticket not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, ticket.propertyId);

      const [updated] = await ctx.db
        .update(pgMaintenanceTicket)
        .set({
          status: input.status,
          assignedTo: input.assignedTo ?? ticket.assignedTo,
        })
        .where(eq(pgMaintenanceTicket.id, ticket.id))
        .returning();
      return updated;
    }),

  summary: protectedProcedure.query(async ({ ctx }) => {
    const propertyIds = await getOwnedPropertyIds(ctx.db, ctx.session.user.id);
    if (propertyIds.length === 0) {
      return {
        propertiesCount: 0,
        totalBeds: 0,
        occupiedBeds: 0,
        availableBeds: 0,
        pendingBookings: 0,
        openTickets: 0,
        totalCollected: 0,
        totalDue: 0,
        totalExpenses: 0,
      };
    }

    const [beds, bookings, tickets, rents, expenses] = await Promise.all([
      ctx.db.select().from(pgBed).where(inArray(pgBed.propertyId, propertyIds)),
      ctx.db
        .select()
        .from(pgBooking)
        .where(and(inArray(pgBooking.propertyId, propertyIds), eq(pgBooking.status, "PENDING"))),
      ctx.db
        .select()
        .from(pgMaintenanceTicket)
        .where(
          and(
            inArray(pgMaintenanceTicket.propertyId, propertyIds),
            eq(pgMaintenanceTicket.status, "OPEN"),
          ),
        ),
      ctx.db.select().from(pgRentEntry).where(inArray(pgRentEntry.propertyId, propertyIds)),
      ctx.db.select().from(pgExpense).where(inArray(pgExpense.propertyId, propertyIds)),
    ]);

    const totalCollected = rents.reduce((sum, r) => sum + r.paidAmount, 0);
    const totalDue = rents.reduce((sum, r) => sum + Math.max(0, r.amount - r.paidAmount), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

    return {
      propertiesCount: propertyIds.length,
      totalBeds: beds.length,
      occupiedBeds: beds.filter((b) => b.status === "OCCUPIED").length,
      availableBeds: beds.filter((b) => b.status === "AVAILABLE").length,
      pendingBookings: bookings.length,
      openTickets: tickets.length,
      totalCollected,
      totalDue,
      totalExpenses,
    };
  }),

  auditLogsList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      return ctx.db
        .select()
        .from(phAuditLog)
        .where(eq(phAuditLog.propertyId, input.propertyId))
        .orderBy(desc(phAuditLog.createdAt));
    }),

  staffList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId, [
        "OWNER",
        "MANAGER",
      ]);
      const accessRows = await ctx.db
        .select()
        .from(pgPropertyAccess)
        .where(eq(pgPropertyAccess.propertyId, input.propertyId));

      const users = await ctx.db
        .select({ id: user.id, name: user.name, email: user.email, phone: user.phone })
        .from(user)
        .where(
          inArray(
            user.id,
            accessRows.map((a) => a.userId),
          ),
        );

      return accessRows.map((a) => ({
        ...a,
        user: users.find((u) => u.id === a.userId) ?? null,
      }));
    }),

  staffRemove: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid(), userId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId, ["OWNER"]);
      if (input.userId === ctx.session.user.id) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Cannot remove yourself" });
      }
      await ctx.db
        .delete(pgPropertyAccess)
        .where(
          and(
            eq(pgPropertyAccess.propertyId, input.propertyId),
            eq(pgPropertyAccess.userId, input.userId),
          ),
        );
      return { ok: true };
    }),

  staffCreate: protectedProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        email: z.string().email(),
        name: z.string().min(2),
        role: z.enum(["MANAGER", "STAFF"]).default("STAFF"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId, ["OWNER"]);
      let [staffUser] = await ctx.db
        .select()
        .from(user)
        .where(eq(user.email, input.email))
        .limit(1);

      if (!staffUser) {
        const [created] = await ctx.db
          .insert(user)
          .values({
            id: crypto.randomUUID(),
            email: input.email,
            name: input.name,
            role: "PG_STAFF",
            emailVerified: true,
          })
          .returning();
        staffUser = created!;
      }

      const [access] = await ctx.db
        .insert(pgPropertyAccess)
        .values({
          propertyId: input.propertyId,
          userId: staffUser.id,
          role: input.role,
        })
        .onConflictDoUpdate({
          target: [pgPropertyAccess.propertyId, pgPropertyAccess.userId],
          set: { role: input.role },
        })
        .returning();
      return access;
    }),

  tenantUpdateProfile: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        kycVerified: z.boolean().optional(),
        depositReceived: z.number().min(0).optional(),
        monthlyRent: z.number().positive().optional(),
        foodOptOut: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [tenant] = await ctx.db
        .select()
        .from(pgTenant)
        .where(eq(pgTenant.id, input.tenantId))
        .limit(1);
      if (!tenant) throw new TRPCError({ code: "NOT_FOUND", message: "Tenant not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, tenant.propertyId);

      const { tenantId, ...fields } = input;
      const [updated] = await ctx.db
        .update(pgTenant)
        .set({
          ...fields,
          kycVerifiedAt: input.kycVerified ? new Date() : tenant.kycVerifiedAt,
        })
        .where(eq(pgTenant.id, tenantId))
        .returning();
      return updated;
    }),

  markDepositRefunded: protectedProcedure
    .input(
      z.object({
        tenantId: z.string().uuid(),
        depositRefundReference: z.string().min(2),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [tenant] = await ctx.db
        .select()
        .from(pgTenant)
        .where(eq(pgTenant.id, input.tenantId))
        .limit(1);
      if (!tenant) throw new TRPCError({ code: "NOT_FOUND", message: "Tenant not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, tenant.propertyId);

      const [updated] = await ctx.db
        .update(pgTenant)
        .set({
          depositRefundStatus: "REFUNDED",
          depositRefundReference: input.depositRefundReference,
          depositRefundedAt: new Date(),
        })
        .where(eq(pgTenant.id, tenant.id))
        .returning();
      return updated;
    }),

  updateServiceSettings: protectedProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        serviceSettings: z.record(z.string(), z.unknown()),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId, [
        "OWNER",
        "MANAGER",
      ]);
      const [updated] = await ctx.db
        .update(pgProperty)
        .set({ serviceSettings: input.serviceSettings })
        .where(eq(pgProperty.id, input.propertyId))
        .returning();
      return updated;
    }),

  pulse: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      const [beds, tenants, tickets, bookings, rents] = await Promise.all([
        ctx.db.select().from(pgBed).where(eq(pgBed.propertyId, input.propertyId)),
        ctx.db.select().from(pgTenant).where(eq(pgTenant.propertyId, input.propertyId)),
        ctx.db
          .select()
          .from(pgMaintenanceTicket)
          .where(
            and(
              eq(pgMaintenanceTicket.propertyId, input.propertyId),
              eq(pgMaintenanceTicket.status, "OPEN"),
            ),
          ),
        ctx.db
          .select()
          .from(pgBooking)
          .where(and(eq(pgBooking.propertyId, input.propertyId), eq(pgBooking.status, "PENDING"))),
        ctx.db.select().from(pgRentEntry).where(eq(pgRentEntry.propertyId, input.propertyId)),
      ]);

      return {
        totalBeds: beds.length,
        occupiedBeds: beds.filter((b) => b.status === "OCCUPIED").length,
        activeTenants: tenants.filter((t) => t.status === "ACTIVE").length,
        openTickets: tickets.length,
        pendingBookings: bookings.length,
        collected: rents.reduce((s, r) => s + r.paidAmount, 0),
        due: rents.reduce((s, r) => s + Math.max(0, r.amount - r.paidAmount), 0),
      };
    }),

  reports: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const propertyIds = input?.propertyId
        ? [input.propertyId]
        : await getOwnedPropertyIds(ctx.db, ctx.session.user.id);
      if (propertyIds.length === 0) return { income: 0, expenses: 0, net: 0, byCategory: {} };
      if (input?.propertyId) {
        await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      }

      const [rents, expenses] = await Promise.all([
        ctx.db.select().from(pgRentEntry).where(inArray(pgRentEntry.propertyId, propertyIds)),
        ctx.db.select().from(pgExpense).where(inArray(pgExpense.propertyId, propertyIds)),
      ]);

      const income = rents.reduce((s, r) => s + r.paidAmount, 0);
      const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
      const byCategory: Record<string, number> = {};
      for (const e of expenses) {
        byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
      }

      return { income, expenses: totalExpenses, net: income - totalExpenses, byCategory };
    }),

  rentReminders: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      const dueEntries = await ctx.db
        .select()
        .from(pgRentEntry)
        .where(
          and(
            eq(pgRentEntry.propertyId, input.propertyId),
            inArray(pgRentEntry.status, ["DUE", "PARTIAL", "OVERDUE"]),
          ),
        );

      let sent = 0;
      const now = new Date();
      for (const entry of dueEntries) {
        const remaining = Math.max(0, entry.amount - entry.paidAmount);
        if (remaining <= 0) continue;
        await ctx.db.insert(pgResidentNotification).values({
          propertyId: entry.propertyId,
          tenantId: entry.tenantId,
          type: "RENT_REMINDER",
          title: `Rent reminder for ${entry.period}`,
          message: `₹${remaining.toLocaleString("en-IN")} is due for ${entry.period}.`,
          entityId: entry.id,
        });
        await ctx.db
          .update(pgRentEntry)
          .set({ lastReminderAt: now })
          .where(eq(pgRentEntry.id, entry.id));
        sent += 1;
      }
      return { sent };
    }),

  conditionReportsList: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const [tenant] = await ctx.db
        .select()
        .from(pgTenant)
        .where(eq(pgTenant.id, input.tenantId))
        .limit(1);
      if (!tenant) throw new TRPCError({ code: "NOT_FOUND", message: "Tenant not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, tenant.propertyId);
      return ctx.db
        .select()
        .from(pgConditionReport)
        .where(eq(pgConditionReport.tenantId, tenant.id))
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
      const [tenant] = await ctx.db
        .select()
        .from(pgTenant)
        .where(eq(pgTenant.id, input.tenantId))
        .limit(1);
      if (!tenant) throw new TRPCError({ code: "NOT_FOUND", message: "Tenant not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, tenant.propertyId);
      const [report] = await ctx.db
        .insert(pgConditionReport)
        .values({
          propertyId: tenant.propertyId,
          tenantId: tenant.id,
          kind: input.kind,
          notes: input.notes ?? null,
          photoUrls: input.photoUrls,
          createdBy: ctx.session.user.id,
          createdByRole: "OWNER",
        })
        .returning();
      return report;
    }),

  kycCheck: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const [tenant] = await ctx.db
        .select()
        .from(pgTenant)
        .where(eq(pgTenant.id, input.tenantId))
        .limit(1);
      if (!tenant) throw new TRPCError({ code: "NOT_FOUND", message: "Tenant not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, tenant.propertyId);

      const { text } = await generateText({
        model: google("gemini-2.5-flash"),
        system:
          "You are a KYC completeness checker for a PG owner. Summarize whether the resident's KYC type and document URL are ready for approval in 2 short sentences.",
        prompt: `Resident: ${tenant.name}, KYC Type: ${tenant.kycType || "missing"}, Document Uploaded: ${Boolean(tenant.kycDocumentUrl)}, Verified: ${tenant.kycVerified}.`,
      });
      const check = {
        kycType: tenant.kycType,
        hasDocument: Boolean(tenant.kycDocumentUrl),
        summary: text,
        checkedAt: new Date().toISOString(),
      };
      await ctx.db.update(pgTenant).set({ kycAiCheck: check }).where(eq(pgTenant.id, tenant.id));
      return check;
    }),

  serviceOrdersList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      return ctx.db
        .select()
        .from(pgServiceOrder)
        .where(eq(pgServiceOrder.propertyId, input.propertyId))
        .orderBy(desc(pgServiceOrder.forDate));
    }),

  serviceOrderUpdateStatus: protectedProcedure
    .input(
      z.object({
        orderId: z.string().uuid(),
        status: z.enum(["REQUESTED", "CONFIRMED", "DONE", "CANCELLED"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [order] = await ctx.db
        .select()
        .from(pgServiceOrder)
        .where(eq(pgServiceOrder.id, input.orderId))
        .limit(1);
      if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "Order not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, order.propertyId);
      const [updated] = await ctx.db
        .update(pgServiceOrder)
        .set({ status: input.status })
        .where(eq(pgServiceOrder.id, order.id))
        .returning();
      return updated;
    }),

  roomChangesList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      return ctx.db
        .select()
        .from(pgRoomChangeRequest)
        .where(eq(pgRoomChangeRequest.propertyId, input.propertyId))
        .orderBy(desc(pgRoomChangeRequest.createdAt));
    }),

  roomChangeDecide: protectedProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        status: z.enum(["APPROVED", "REJECTED"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [req] = await ctx.db
        .select()
        .from(pgRoomChangeRequest)
        .where(eq(pgRoomChangeRequest.id, input.requestId))
        .limit(1);
      if (!req)
        throw new TRPCError({ code: "NOT_FOUND", message: "Room change request not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, req.propertyId);

      const [updated] = await ctx.db
        .update(pgRoomChangeRequest)
        .set({
          status: input.status,
          decidedBy: ctx.session.user.id,
          decidedAt: new Date(),
        })
        .where(eq(pgRoomChangeRequest.id, req.id))
        .returning();
      return updated;
    }),

  kitchenForecast: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      const activeResidents = await ctx.db
        .select({ id: pgTenant.id, foodOptOut: pgTenant.foodOptOut })
        .from(pgTenant)
        .where(and(eq(pgTenant.propertyId, input.propertyId), eq(pgTenant.status, "ACTIVE")));

      const mealResidents = activeResidents.filter((r) => !r.foodOptOut).length;
      const tomorrow = new Date();
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

      const orders = await ctx.db
        .select()
        .from(pgServiceOrder)
        .where(
          and(
            eq(pgServiceOrder.propertyId, input.propertyId),
            eq(pgServiceOrder.type, "MEAL"),
            eq(pgServiceOrder.forDate, tomorrow),
          ),
        );

      return {
        date: tomorrow.toISOString().slice(0, 10),
        activeResidents: activeResidents.length,
        optedInForMeals: mealResidents,
        explicitOrders: orders.length,
        estimatedPlates: Math.max(mealResidents, orders.length),
      };
    }),

  weeklyBrief: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid().optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const propertyIds = input?.propertyId
        ? [input.propertyId]
        : await getOwnedPropertyIds(ctx.db, ctx.session.user.id);
      if (propertyIds.length === 0) {
        return { brief: "No properties found yet. Add a property to generate an owner briefing." };
      }
      if (input?.propertyId) {
        await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      }

      const [beds, bookings, tickets, rents] = await Promise.all([
        ctx.db.select().from(pgBed).where(inArray(pgBed.propertyId, propertyIds)),
        ctx.db
          .select()
          .from(pgBooking)
          .where(and(inArray(pgBooking.propertyId, propertyIds), eq(pgBooking.status, "PENDING"))),
        ctx.db
          .select()
          .from(pgMaintenanceTicket)
          .where(
            and(
              inArray(pgMaintenanceTicket.propertyId, propertyIds),
              eq(pgMaintenanceTicket.status, "OPEN"),
            ),
          ),
        ctx.db.select().from(pgRentEntry).where(inArray(pgRentEntry.propertyId, propertyIds)),
      ]);

      const collected = rents.reduce((s, r) => s + r.paidAmount, 0);
      const due = rents.reduce((s, r) => s + Math.max(0, r.amount - r.paidAmount), 0);

      const { text } = await generateText({
        model: google("gemini-2.5-flash"),
        system:
          "You are an executive operations advisor for a PG (Paying Guest) owner. Write a crisp 4-bullet weekly briefing with concrete next actions.",
        prompt: `Properties: ${propertyIds.length}, Total Beds: ${beds.length}, Occupied: ${beds.filter((b) => b.status === "OCCUPIED").length}, Available: ${beds.filter((b) => b.status === "AVAILABLE").length}, Pending Bookings: ${bookings.length}, Open Tickets: ${tickets.length}, Rent Collected: ₹${collected}, Rent Due: ₹${due}.`,
      });

      return { brief: text };
    }),

  depositReview: protectedProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const [tenant] = await ctx.db
        .select()
        .from(pgTenant)
        .where(eq(pgTenant.id, input.tenantId))
        .limit(1);
      if (!tenant) throw new TRPCError({ code: "NOT_FOUND", message: "Tenant not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, tenant.propertyId);

      const reports = await ctx.db
        .select()
        .from(pgConditionReport)
        .where(eq(pgConditionReport.tenantId, tenant.id));

      const moveIn = reports.filter((r) => r.kind === "MOVE_IN");
      const moveOut = reports.filter((r) => r.kind === "MOVE_OUT");

      const { text } = await generateText({
        model: google("gemini-2.5-flash"),
        system:
          "You are the LivingPlus Deposit Shield reviewer. Compare move-in and move-out room condition notes and recommend fair deposit handling in 3 concise sentences.",
        prompt: `Tenant: ${tenant.name}, Deposit Received: ₹${tenant.depositReceived}. Move-in notes: ${moveIn.map((r) => r.notes || "none").join("; ") || "none"}. Move-out notes: ${moveOut.map((r) => r.notes || "none").join("; ") || "none"}.`,
      });

      return {
        recommendation: text,
        moveInReports: moveIn.length,
        moveOutReports: moveOut.length,
      };
    }),

  electricityBillsList: protectedProcedure
    .input(z.object({ propertyId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      return ctx.db
        .select()
        .from(pgElectricityBill)
        .where(eq(pgElectricityBill.propertyId, input.propertyId))
        .orderBy(desc(pgElectricityBill.createdAt));
    }),

  electricityBillPropose: protectedProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        period: z.string().regex(PATTERNS.yearMonth, "Period must be YYYY-MM"),
        totalAmount: z.number().positive(),
        imageUrl: z.string().url().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertPropertyAccess(ctx.db, ctx.session.user.id, input.propertyId);
      const activeResidents = await ctx.db
        .select({ id: pgTenant.id, name: pgTenant.name })
        .from(pgTenant)
        .where(and(eq(pgTenant.propertyId, input.propertyId), eq(pgTenant.status, "ACTIVE")));

      const share =
        activeResidents.length > 0
          ? Math.round((input.totalAmount / activeResidents.length) * 100) / 100
          : 0;
      const split = activeResidents.map((r) => ({ tenantId: r.id, name: r.name, amount: share }));

      const [bill] = await ctx.db
        .insert(pgElectricityBill)
        .values({
          propertyId: input.propertyId,
          period: input.period,
          totalAmount: input.totalAmount,
          imageUrl: input.imageUrl ?? null,
          splitJson: JSON.stringify(split),
          createdBy: ctx.session.user.id,
        })
        .returning();
      return bill;
    }),

  electricityBillApprove: protectedProcedure
    .input(z.object({ billId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const [bill] = await ctx.db
        .select()
        .from(pgElectricityBill)
        .where(eq(pgElectricityBill.id, input.billId))
        .limit(1);
      if (!bill) throw new TRPCError({ code: "NOT_FOUND", message: "Electricity bill not found" });
      await assertPropertyAccess(ctx.db, ctx.session.user.id, bill.propertyId);

      const splits = JSON.parse(bill.splitJson) as Array<{ tenantId: string; amount: number }>;
      const dueDate = new Date();
      dueDate.setUTCDate(dueDate.getUTCDate() + 5);

      for (const item of splits) {
        if (item.amount <= 0) continue;
        await ctx.db
          .insert(pgRentEntry)
          .values({
            propertyId: bill.propertyId,
            tenantId: item.tenantId,
            entryType: "ELECTRICITY",
            period: bill.period,
            amount: item.amount,
            dueDate,
            invoiceCode: generateInvoiceCode(bill.period),
          })
          .onConflictDoNothing();
      }

      const [updated] = await ctx.db
        .update(pgElectricityBill)
        .set({ status: "APPROVED" })
        .where(eq(pgElectricityBill.id, bill.id))
        .returning();
      return updated;
    }),

  // Keep phone validator used to avoid unused import warnings if needed
  _validatePhone: protectedProcedure
    .input(z.object({ phone: z.string().refine(isValidPhone) }))
    .query(({ input }) => ({ valid: true, phone: input.phone })),
});
