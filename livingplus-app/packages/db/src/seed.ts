import "varlock/auto-load";
import { createDb } from "./index";
import { pgBed, pgProperty, pgRoom, platformCatalog } from "./schema/livingplus";
import {
  INITIAL_PLATFORM_CATALOG_SEEDS,
  PLATFORM_CATALOG_DESCRIPTIONS,
  PLATFORM_CATALOG_KEYS,
} from "@livingplus-app/shared";

async function seed() {
  const db = createDb({ DATABASE_URL: process.env.DATABASE_URL || "" });

  for (const key of PLATFORM_CATALOG_KEYS) {
    await db
      .insert(platformCatalog)
      .values({
        key,
        description: PLATFORM_CATALOG_DESCRIPTIONS[key],
        data: INITIAL_PLATFORM_CATALOG_SEEDS[key],
      })
      .onConflictDoNothing();
  }

  const [existing] = await db.select({ id: pgProperty.id }).from(pgProperty).limit(1);
  if (!existing) {
    const [prop] = await db
      .insert(pgProperty)
      .values({
        name: "LivingPlus Residency - Velachery",
        slug: "livingplus-velachery",
        address: "14, 100 Feet Bypass Road, Velachery",
        locality: "Velachery",
        city: "Chennai",
        genderPolicy: "ANY",
        propertyType: "PG",
        tagline: "Modern co-living near IT corridor",
        amenities: ["Wi-Fi", "AC", "Housekeeping", "CCTV"],
        status: "ACTIVE",
        featured: true,
      })
      .returning();

    if (prop) {
      const [room] = await db
        .insert(pgRoom)
        .values({
          propertyId: prop.id,
          roomNumber: "101",
          roomType: "SHARED",
          monthlyRent: 9500,
          depositAmount: 15000,
          hasAc: true,
          foodIncluded: true,
        })
        .returning();

      if (room) {
        await db.insert(pgBed).values([
          { propertyId: prop.id, roomId: room.id, label: "101-B1", status: "AVAILABLE" },
          { propertyId: prop.id, roomId: room.id, label: "101-B2", status: "AVAILABLE" },
        ]);
      }
    }
  }

  console.log("Seeded LivingPlus platform catalog and sample property.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
