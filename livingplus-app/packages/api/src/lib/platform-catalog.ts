import type { Database } from "@livingplus-app/db";
import { platformCatalog } from "@livingplus-app/db/schema/livingplus";
import {
  INITIAL_PLATFORM_CATALOG_SEEDS,
  PLATFORM_CATALOG_DESCRIPTIONS,
  PLATFORM_CATALOG_KEYS,
} from "@livingplus-app/shared";

let seededOnce = false;

export async function ensurePlatformCatalogSeeded(db: Database): Promise<void> {
  if (seededOnce) return;

  const existing = await db.select({ key: platformCatalog.key }).from(platformCatalog);
  const existingKeys = new Set(existing.map((row) => row.key));

  const missing = PLATFORM_CATALOG_KEYS.filter((key) => !existingKeys.has(key));
  if (missing.length > 0) {
    await db
      .insert(platformCatalog)
      .values(
        missing.map((key) => ({
          key,
          description: PLATFORM_CATALOG_DESCRIPTIONS[key],
          data: INITIAL_PLATFORM_CATALOG_SEEDS[key],
        })),
      )
      .onConflictDoNothing();
  }

  seededOnce = true;
}

export function resetCatalogSeedCache(): void {
  seededOnce = false;
}
