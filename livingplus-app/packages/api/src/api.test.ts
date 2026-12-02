import { describe, expect, it } from "bun:test";
import { generateBookingRef, generateInvoiceCode, slugify } from "./lib/property-access";
import { appRouter } from "./routers/index";

describe("@livingplus-app/api", () => {
  it("formats slugs, booking refs, and invoice codes", () => {
    expect(slugify("LivingPlus Velachery PG!")).toBe("livingplus-velachery-pg");
    expect(generateBookingRef()).toMatch(/^LP-[A-Z0-9]+$/);
    expect(generateInvoiceCode("2026-12")).toMatch(/^INV-202612-[A-Z0-9]+$/);
  });

  it("exposes healthCheck and public.config procedures", async () => {
    const caller = appRouter.createCaller({
      session: null,
      db: {} as never,
    });

    expect(await caller.healthCheck()).toBe("OK");
    const config = await caller.public.config();
    expect(config.appName).toBe("LivingPlus");
    expect(config.singleHostMode).toBe(true);
  });
});
