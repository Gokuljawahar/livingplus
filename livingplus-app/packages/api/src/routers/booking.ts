import { pgBed, pgBooking, pgProperty } from "@livingplus-app/db/schema/livingplus";
import { cleanVibeAnswers, isValidPhone } from "@livingplus-app/shared";
import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { publicProcedure, router } from "../index";
import { generateBookingRef } from "../lib/property-access";

export const bookingRouter = router({
  create: publicProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        bedId: z.string().uuid().optional(),
        residentName: z.string().min(2).max(120),
        phone: z.string().refine(isValidPhone, "Enter a valid 10-digit phone number"),
        email: z.string().email().optional().or(z.literal("")),
        moveInDate: z.coerce.date(),
        moveOutDate: z.coerce.date().optional(),
        notes: z.string().max(1000).optional(),
        vibeAnswers: z.record(z.string(), z.number().int().min(0).max(2)).optional(),
        vibeSummary: z.string().max(500).optional(),
        idempotencyKey: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.idempotencyKey) {
        const [existing] = await ctx.db
          .select()
          .from(pgBooking)
          .where(eq(pgBooking.idempotencyKey, input.idempotencyKey))
          .limit(1);
        if (existing) return existing;
      }

      const [property] = await ctx.db
        .select()
        .from(pgProperty)
        .where(eq(pgProperty.id, input.propertyId))
        .limit(1);

      if (!property || property.status !== "ACTIVE") {
        throw new TRPCError({ code: "NOT_FOUND", message: "Property is not available" });
      }

      if (input.bedId) {
        const [bed] = await ctx.db
          .select()
          .from(pgBed)
          .where(and(eq(pgBed.id, input.bedId), eq(pgBed.propertyId, input.propertyId)))
          .limit(1);

        if (!bed || bed.status !== "AVAILABLE") {
          throw new TRPCError({ code: "CONFLICT", message: "Selected bed is no longer available" });
        }

        await ctx.db.update(pgBed).set({ status: "HELD" }).where(eq(pgBed.id, bed.id));
      }

      const lockMinutes = property.bookingLockMinutes || 120;
      const lockExpiresAt = new Date(Date.now() + lockMinutes * 60 * 1000);
      const cleanedVibe = input.vibeAnswers ? cleanVibeAnswers(input.vibeAnswers) : null;

      const [booking] = await ctx.db
        .insert(pgBooking)
        .values({
          bookingRef: generateBookingRef(),
          propertyId: input.propertyId,
          bedId: input.bedId ?? null,
          residentName: input.residentName,
          phone: input.phone,
          email: input.email || null,
          moveInDate: input.moveInDate,
          moveOutDate: input.moveOutDate ?? null,
          lockExpiresAt,
          notes: input.notes ?? null,
          vibeAnswers: cleanedVibe as Record<string, 0 | 1 | 2> | null,
          vibeSummary: input.vibeSummary ?? null,
          idempotencyKey: input.idempotencyKey ?? null,
        })
        .returning();

      return booking;
    }),

  mine: publicProcedure
    .input(z.object({ phone: z.string().refine(isValidPhone, "Enter a valid phone number") }))
    .query(async ({ ctx, input }) => {
      return ctx.db
        .select()
        .from(pgBooking)
        .where(eq(pgBooking.phone, input.phone))
        .orderBy(desc(pgBooking.createdAt));
    }),

  status: publicProcedure
    .input(
      z.object({
        bookingRef: z.string().min(3),
        phone: z.string().refine(isValidPhone, "Enter a valid phone number"),
      }),
    )
    .query(async ({ ctx, input }) => {
      const [booking] = await ctx.db
        .select()
        .from(pgBooking)
        .where(and(eq(pgBooking.bookingRef, input.bookingRef), eq(pgBooking.phone, input.phone)))
        .limit(1);

      if (!booking) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Booking not found" });
      }
      return booking;
    }),

  cancel: publicProcedure
    .input(
      z.object({
        bookingRef: z.string().min(3),
        phone: z.string().refine(isValidPhone, "Enter a valid phone number"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [booking] = await ctx.db
        .select()
        .from(pgBooking)
        .where(and(eq(pgBooking.bookingRef, input.bookingRef), eq(pgBooking.phone, input.phone)))
        .limit(1);

      if (!booking) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Booking not found" });
      }
      if (booking.status !== "PENDING") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only pending bookings can be cancelled",
        });
      }

      const [updated] = await ctx.db
        .update(pgBooking)
        .set({ status: "CANCELLED" })
        .where(eq(pgBooking.id, booking.id))
        .returning();

      if (booking.bedId) {
        await ctx.db
          .update(pgBed)
          .set({ status: "AVAILABLE" })
          .where(and(eq(pgBed.id, booking.bedId), eq(pgBed.status, "HELD")));
      }

      return updated;
    }),
});
