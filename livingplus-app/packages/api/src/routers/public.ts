import { createHash, randomInt, randomUUID } from "node:crypto";
import { google } from "@ai-sdk/google";
import {
  otpCode,
  ownerLead,
  pgBed,
  pgProperty,
  pgRoom,
  pgTenant,
  platformCatalog,
} from "@livingplus-app/db/schema/livingplus";
import {
  cleanVibeAnswers,
  GENDER_POLICIES,
  isValidPhone,
  VIBE_QUESTIONS,
  vibeMatch,
} from "@livingplus-app/shared";
import { TRPCError } from "@trpc/server";
import { generateText } from "ai";
import { and, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { z } from "zod";

import { publicProcedure, router } from "../index";
import { ensurePlatformCatalogSeeded } from "../lib/platform-catalog";

export const publicRouter = router({
  config: publicProcedure.query(() => {
    return {
      appName: "LivingPlus",
      singleHostMode: true,
      supportedCities: ["Chennai", "Bengaluru", "Hyderabad", "Pune", "Mumbai"],
      genderPolicies: GENDER_POLICIES,
    };
  }),

  aiStatus: publicProcedure.query(() => {
    return {
      configured: Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY),
      model: "gemini-2.5-flash",
    };
  }),

  catalog: publicProcedure.query(async ({ ctx }) => {
    await ensurePlatformCatalogSeeded(ctx.db);
    const rows = await ctx.db.select().from(platformCatalog);
    const catalog: Record<string, unknown> = {};
    for (const row of rows) {
      catalog[row.key] = row.data;
    }
    return catalog;
  }),

  sites: publicProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({
        id: pgProperty.id,
        slug: pgProperty.slug,
        name: pgProperty.name,
        city: pgProperty.city,
        locality: pgProperty.locality,
        tagline: pgProperty.tagline,
        propertyType: pgProperty.propertyType,
        genderPolicy: pgProperty.genderPolicy,
      })
      .from(pgProperty)
      .where(eq(pgProperty.status, "ACTIVE"))
      .orderBy(desc(pgProperty.featured), pgProperty.name);

    return rows;
  }),

  siteBySlug: publicProcedure
    .input(z.object({ slug: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const [property] = await ctx.db
        .select()
        .from(pgProperty)
        .where(eq(pgProperty.slug, input.slug))
        .limit(1);

      if (!property) {
        throw new TRPCError({ code: "NOT_FOUND", message: "PG site not found" });
      }
      return property;
    }),

  properties: publicProcedure
    .input(
      z
        .object({
          city: z.string().optional(),
          locality: z.string().optional(),
          genderPolicy: z.string().optional(),
          propertyType: z.string().optional(),
          q: z.string().optional(),
          maxRent: z.number().positive().optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const conditions = [eq(pgProperty.status, "ACTIVE")];
      if (input?.city) conditions.push(ilike(pgProperty.city, `%${input.city}%`));
      if (input?.locality) conditions.push(ilike(pgProperty.locality, `%${input.locality}%`));
      if (input?.genderPolicy && input.genderPolicy !== "ALL") {
        conditions.push(eq(pgProperty.genderPolicy, input.genderPolicy));
      }
      if (input?.propertyType && input.propertyType !== "ALL") {
        conditions.push(eq(pgProperty.propertyType, input.propertyType));
      }
      if (input?.q) {
        const pattern = `%${input.q}%`;
        const searchCond = or(
          ilike(pgProperty.name, pattern),
          ilike(pgProperty.locality, pattern),
          ilike(pgProperty.city, pattern),
          ilike(pgProperty.address, pattern),
        );
        if (searchCond) conditions.push(searchCond);
      }

      const properties = await ctx.db
        .select()
        .from(pgProperty)
        .where(and(...conditions))
        .orderBy(desc(pgProperty.featured), desc(pgProperty.createdAt));

      if (properties.length === 0) return [];

      const propertyIds = properties.map((p) => p.id);
      const rooms = await ctx.db
        .select()
        .from(pgRoom)
        .where(and(inArray(pgRoom.propertyId, propertyIds), eq(pgRoom.status, "ACTIVE")));
      const beds = await ctx.db.select().from(pgBed).where(inArray(pgBed.propertyId, propertyIds));

      return properties
        .map((prop) => {
          const propRooms = rooms.filter((r) => r.propertyId === prop.id);
          const propBeds = beds.filter((b) => b.propertyId === prop.id);
          const availableBeds = propBeds.filter((b) => b.status === "AVAILABLE").length;
          const startingRent =
            propRooms.length > 0 ? Math.min(...propRooms.map((r) => r.monthlyRent)) : null;

          return {
            ...prop,
            startingRent,
            totalRooms: propRooms.length,
            totalBeds: propBeds.length,
            availableBeds,
          };
        })
        .filter((p) => {
          if (input?.maxRent && p.startingRent !== null) {
            return p.startingRent <= input.maxRent;
          }
          return true;
        });
    }),

  propertyBySlugOrId: publicProcedure
    .input(z.object({ slugOrId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        input.slugOrId,
      );

      const [property] = await ctx.db
        .select()
        .from(pgProperty)
        .where(isUuid ? eq(pgProperty.id, input.slugOrId) : eq(pgProperty.slug, input.slugOrId))
        .limit(1);

      if (!property) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Property not found" });
      }

      const rooms = await ctx.db
        .select()
        .from(pgRoom)
        .where(and(eq(pgRoom.propertyId, property.id), eq(pgRoom.status, "ACTIVE")));

      const beds = await ctx.db.select().from(pgBed).where(eq(pgBed.propertyId, property.id));

      return {
        ...property,
        rooms: rooms.map((room) => ({
          ...room,
          beds: beds.filter((b) => b.roomId === room.id),
        })),
      };
    }),

  createOwnerLead: publicProcedure
    .input(
      z.object({
        ownerName: z.string().min(2).max(120),
        phone: z.string().refine(isValidPhone, "Enter a valid 10-digit phone number"),
        email: z.string().email().optional().or(z.literal("")),
        propertyName: z.string().min(2).max(150),
        city: z.string().default("Chennai"),
        locality: z.string().min(2).max(120),
        address: z.string().optional(),
        propertyType: z.string().default("PG"),
        genderPolicy: z.string().default("ANY"),
        propertyCount: z.number().int().min(1).default(1),
        totalRooms: z.number().int().min(1).optional(),
        totalBeds: z.number().int().min(1).optional(),
        startingRent: z.number().positive().optional(),
        amenities: z.array(z.string()).default([]),
        notes: z.string().max(2000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [lead] = await ctx.db
        .insert(ownerLead)
        .values({
          ...input,
          email: input.email || null,
        })
        .returning();

      return lead;
    }),

  vibeCheck: publicProcedure
    .input(
      z.object({
        propertyId: z.string().uuid(),
        answers: z.record(z.string(), z.number().int().min(0).max(2)),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const cleaned = cleanVibeAnswers(input.answers);
      if (!cleaned) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "No valid VibeCheck answers" });
      }

      const residents = await ctx.db
        .select({ vibeAnswers: pgTenant.vibeAnswers })
        .from(pgTenant)
        .where(and(eq(pgTenant.propertyId, input.propertyId), eq(pgTenant.status, "ACTIVE")));

      const residentVibes = residents
        .map((r) => cleanVibeAnswers(r.vibeAnswers))
        .filter((v): v is Record<string, number> => v !== null);

      return vibeMatch(cleaned, residentVibes);
    }),

  sendOtp: publicProcedure
    .input(
      z.object({
        phone: z.string().refine(isValidPhone, "Enter a valid 10-digit phone number"),
        purpose: z.enum(["BOOKING", "LOGIN", "LEAD"]).default("BOOKING"),
        propertyId: z.string().uuid().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const code = String(randomInt(100000, 999999));
      const codeHash = createHash("sha256").update(code).digest("hex");
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await ctx.db.insert(otpCode).values({
        phone: input.phone,
        purpose: input.purpose,
        propertyId: input.propertyId ?? null,
        codeHash,
        expiresAt,
      });

      return {
        sent: true,
        expiresAt,
        devCode: process.env.NODE_ENV !== "production" ? code : undefined,
      };
    }),

  verifyOtp: publicProcedure
    .input(
      z.object({
        phone: z.string().refine(isValidPhone, "Enter a valid 10-digit phone number"),
        code: z.string().length(6),
        purpose: z.enum(["BOOKING", "LOGIN", "LEAD"]).default("BOOKING"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [latest] = await ctx.db
        .select()
        .from(otpCode)
        .where(and(eq(otpCode.phone, input.phone), eq(otpCode.purpose, input.purpose)))
        .orderBy(desc(otpCode.createdAt))
        .limit(1);

      if (!latest || latest.consumedAt || latest.expiresAt < new Date()) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "OTP expired or not found" });
      }

      const givenHash = createHash("sha256").update(input.code).digest("hex");
      if (givenHash !== latest.codeHash) {
        await ctx.db
          .update(otpCode)
          .set({ attempts: latest.attempts + 1 })
          .where(eq(otpCode.id, latest.id));
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid verification code" });
      }

      const verifiedToken = randomUUID();
      await ctx.db
        .update(otpCode)
        .set({
          verifiedToken,
          tokenExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
          consumedAt: new Date(),
        })
        .where(eq(otpCode.id, latest.id));

      return { verified: true, verifiedToken };
    }),

  vibeProfileFromText: publicProcedure
    .input(z.object({ text: z.string().min(5).max(1000) }))
    .mutation(async ({ input }) => {
      const { text } = await generateText({
        model: google("gemini-2.5-flash"),
        system: `Extract VibeCheck lifestyle answers as JSON matching keys: ${VIBE_QUESTIONS.map((q) => `${q.id} (0|1|2)`).join(", ")}. Return ONLY valid JSON.`,
        prompt: input.text,
      });

      try {
        const cleanedJson = text.replace(/```json|```/g, "").trim();
        const parsed = JSON.parse(cleanedJson) as Record<string, unknown>;
        return { answers: cleanVibeAnswers(parsed) ?? {} };
      } catch {
        return { answers: {} };
      }
    }),
});
