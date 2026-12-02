import { user } from "@livingplus-app/db/schema/auth";
import {
  ownerLead,
  pgBed,
  pgProperty,
  pgPropertyAccess,
  pgRoom,
  pgTenant,
  platformCatalog,
} from "@livingplus-app/db/schema/livingplus";
import { count, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { adminProcedure, router } from "../index";
import { slugify } from "../lib/property-access";

export const adminRouter = router({
  overview: adminProcedure.query(async ({ ctx }) => {
    const [ownersCount] = await ctx.db
      .select({ value: count() })
      .from(user)
      .where(eq(user.role, "PG_OWNER"));
    const [propertiesCount] = await ctx.db.select({ value: count() }).from(pgProperty);
    const [leadsCount] = await ctx.db
      .select({ value: count() })
      .from(ownerLead)
      .where(eq(ownerLead.status, "NEW"));
    const [tenantsCount] = await ctx.db
      .select({ value: count() })
      .from(pgTenant)
      .where(eq(pgTenant.status, "ACTIVE"));

    return {
      owners: ownersCount?.value ?? 0,
      properties: propertiesCount?.value ?? 0,
      newLeads: leadsCount?.value ?? 0,
      activeTenants: tenantsCount?.value ?? 0,
    };
  }),

  leadsList: adminProcedure.query(async ({ ctx }) => {
    return ctx.db.select().from(ownerLead).orderBy(desc(ownerLead.createdAt));
  }),

  leadUpdate: adminProcedure
    .input(
      z.object({
        leadId: z.string().uuid(),
        status: z.enum(["NEW", "CONTACTED", "ONBOARDED", "REJECTED"]).optional(),
        internalNotes: z.string().max(2000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { leadId, ...fields } = input;
      const [updated] = await ctx.db
        .update(ownerLead)
        .set(fields)
        .where(eq(ownerLead.id, leadId))
        .returning();
      return updated;
    }),

  ownersList: adminProcedure.query(async ({ ctx }) => {
    return ctx.db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        createdAt: user.createdAt,
      })
      .from(user)
      .orderBy(desc(user.createdAt));
  }),

  propertiesList: adminProcedure.query(async ({ ctx }) => {
    return ctx.db.select().from(pgProperty).orderBy(desc(pgProperty.createdAt));
  }),

  propertyUpdate: adminProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        status: z.enum(["ACTIVE", "INACTIVE", "DRAFT"]).optional(),
        featured: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { propertyId, ...fields } = input;
      const [updated] = await ctx.db
        .update(pgProperty)
        .set(fields)
        .where(eq(pgProperty.id, propertyId))
        .returning();
      return updated;
    }),

  catalogList: adminProcedure.query(async ({ ctx }) => {
    return ctx.db.select().from(platformCatalog).orderBy(platformCatalog.key);
  }),

  catalogUpdate: adminProcedure
    .input(
      z.object({
        key: z.string().min(1),
        description: z.string().optional(),
        data: z.unknown(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [upserted] = await ctx.db
        .insert(platformCatalog)
        .values({
          key: input.key,
          description: input.description ?? null,
          data: input.data,
          updatedBy: ctx.session.user.id,
        })
        .onConflictDoUpdate({
          target: platformCatalog.key,
          set: {
            description: input.description ?? null,
            data: input.data,
            updatedBy: ctx.session.user.id,
          },
        })
        .returning();
      return upserted;
    }),

  conciergeOnboard: adminProcedure
    .input(
      z.object({
        leadId: z.string().uuid().optional(),
        ownerEmail: z.string().email(),
        ownerName: z.string().min(2),
        ownerPhone: z.string().min(10).optional(),
        propertyName: z.string().min(2),
        address: z.string().min(4),
        locality: z.string().min(2),
        city: z.string().default("Chennai"),
        genderPolicy: z.string().default("ANY"),
        propertyType: z.string().default("PG"),
        rooms: z
          .array(
            z.object({
              roomNumber: z.string().min(1),
              monthlyRent: z.number().positive(),
              depositAmount: z.number().min(0).default(0),
              bedCount: z.number().int().min(1).max(20).default(2),
            }),
          )
          .default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let [owner] = await ctx.db
        .select()
        .from(user)
        .where(eq(user.email, input.ownerEmail))
        .limit(1);

      if (!owner) {
        const ownerId = crypto.randomUUID();
        const [created] = await ctx.db
          .insert(user)
          .values({
            id: ownerId,
            email: input.ownerEmail,
            name: input.ownerName,
            phone: input.ownerPhone ?? null,
            role: "PG_OWNER",
            emailVerified: true,
          })
          .returning();
        owner = created!;
      }

      const slug = `${slugify(input.propertyName) || "pg"}-${Math.random().toString(36).substring(2, 6)}`;
      const [property] = await ctx.db
        .insert(pgProperty)
        .values({
          name: input.propertyName,
          slug,
          address: input.address,
          locality: input.locality,
          city: input.city,
          genderPolicy: input.genderPolicy,
          propertyType: input.propertyType,
          onboardedByAdmin: true,
        })
        .returning();

      await ctx.db.insert(pgPropertyAccess).values({
        propertyId: property!.id,
        userId: owner.id,
        role: "OWNER",
      });

      for (const r of input.rooms) {
        const [room] = await ctx.db
          .insert(pgRoom)
          .values({
            propertyId: property!.id,
            roomNumber: r.roomNumber,
            monthlyRent: r.monthlyRent,
            depositAmount: r.depositAmount,
          })
          .returning();
        const beds = Array.from({ length: r.bedCount }, (_, i) => ({
          propertyId: property!.id,
          roomId: room!.id,
          label: `${r.roomNumber}-B${i + 1}`,
          status: "AVAILABLE",
        }));
        await ctx.db.insert(pgBed).values(beds);
      }

      if (input.leadId) {
        await ctx.db
          .update(ownerLead)
          .set({
            status: "ONBOARDED",
            onboardedPropertyId: property!.id,
            onboardedOwnerId: owner.id,
          })
          .where(eq(ownerLead.id, input.leadId));
      }

      return { property, ownerId: owner.id };
    }),

  createRoom: adminProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        roomNumber: z.string().min(1),
        monthlyRent: z.number().positive(),
        depositAmount: z.number().min(0).default(0),
        bedCount: z.number().int().min(1).max(20).default(2),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [room] = await ctx.db
        .insert(pgRoom)
        .values({
          propertyId: input.propertyId,
          roomNumber: input.roomNumber,
          monthlyRent: input.monthlyRent,
          depositAmount: input.depositAmount,
        })
        .returning();
      const beds = Array.from({ length: input.bedCount }, (_, i) => ({
        propertyId: input.propertyId,
        roomId: room!.id,
        label: `${input.roomNumber}-B${i + 1}`,
        status: "AVAILABLE",
      }));
      await ctx.db.insert(pgBed).values(beds);
      return room;
    }),

  deleteRoom: adminProcedure
    .input(z.object({ roomId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.delete(pgRoom).where(eq(pgRoom.id, input.roomId));
      return { ok: true };
    }),
});
