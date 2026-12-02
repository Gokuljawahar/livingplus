import { defineRelationsPart } from "drizzle-orm";
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

export const pgProperty = pgTable("pg_property", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").unique(),
  name: text("name").notNull(),
  description: text("description"),
  address: text("address").notNull(),
  locality: text("locality").notNull(),
  contactPhone: text("contact_phone"),
  landmark: text("landmark"),
  city: text("city").default("Chennai").notNull(),
  pincode: text("pincode"),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  genderPolicy: text("gender_policy").default("ANY").notNull(),
  propertyType: text("property_type").default("PG").notNull(),
  tagline: text("tagline"),
  amenities: jsonb("amenities").$type<string[]>().default([]).notNull(),
  highlights: jsonb("highlights").$type<string[]>().default([]).notNull(),
  foodDetails: text("food_details"),
  nearbyPlaces: jsonb("nearby_places").$type<unknown[]>().default([]).notNull(),
  houseRules: jsonb("house_rules").$type<string[]>().default([]).notNull(),
  photoUrls: jsonb("photo_urls").$type<string[]>().default([]).notNull(),
  status: text("status").default("ACTIVE").notNull(),
  featured: boolean("featured").default(false).notNull(),
  onboardedByAdmin: boolean("onboarded_by_admin").default(false).notNull(),
  bookingLockMinutes: integer("booking_lock_minutes").default(120).notNull(),
  rentDay: integer("rent_day").default(1).notNull(),
  rentDueDay: integer("rent_due_day").default(5).notNull(),
  searchEmbedding: doublePrecision("search_embedding").array().default([]).notNull(),
  searchEmbeddingModel: text("search_embedding_model"),
  searchTextHash: text("search_text_hash"),
  searchIndexedAt: timestamp("search_indexed_at"),
  upiId: text("upi_id"),
  serviceSettings: jsonb("service_settings").$type<Record<string, unknown> | null>(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const pgPropertyAccess = pgTable(
  "pg_property_access",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").default("OWNER").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("pg_property_access_property_user_uidx").on(table.propertyId, table.userId),
    index("pg_property_access_user_role_idx").on(table.userId, table.role),
  ],
);

export const pgRoom = pgTable(
  "pg_room",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    block: text("block"),
    roomNumber: text("room_number").notNull(),
    floor: integer("floor"),
    roomType: text("room_type").default("SHARED").notNull(),
    monthlyRent: doublePrecision("monthly_rent").notNull(),
    depositAmount: doublePrecision("deposit_amount").default(0).notNull(),
    maintenanceFee: doublePrecision("maintenance_fee").default(0).notNull(),
    utilitiesSurcharge: doublePrecision("utilities_surcharge").default(0).notNull(),
    hasAc: boolean("has_ac").default(false).notNull(),
    foodIncluded: boolean("food_included").default(false).notNull(),
    foodCharge: doublePrecision("food_charge").default(0).notNull(),
    description: text("description"),
    amenities: jsonb("amenities").$type<string[]>().default([]).notNull(),
    photoUrls: jsonb("photo_urls").$type<string[]>().default([]).notNull(),
    status: text("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("pg_room_property_room_number_uidx").on(table.propertyId, table.roomNumber),
    index("pg_room_property_status_idx").on(table.propertyId, table.status),
  ],
);

export const pgBed = pgTable(
  "pg_bed",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => pgRoom.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    status: text("status").default("AVAILABLE").notNull(),
    maintenanceNote: text("maintenance_note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("pg_bed_room_label_uidx").on(table.roomId, table.label),
    index("pg_bed_room_status_idx").on(table.roomId, table.status),
    index("pg_bed_property_idx").on(table.propertyId),
  ],
);

export const pgBooking = pgTable(
  "pg_booking",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bookingRef: text("booking_ref").unique(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    bedId: uuid("bed_id").references(() => pgBed.id, { onDelete: "set null" }),
    residentName: text("resident_name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    moveInDate: timestamp("move_in_date").notNull(),
    moveOutDate: timestamp("move_out_date"),
    lockExpiresAt: timestamp("lock_expires_at"),
    status: text("status").default("PENDING").notNull(),
    notes: text("notes"),
    vibeAnswers: jsonb("vibe_answers").$type<Record<string, 0 | 1 | 2> | null>(),
    vibeSummary: text("vibe_summary"),
    rejectionReason: text("rejection_reason"),
    idempotencyKey: text("idempotency_key").unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("pg_booking_property_status_created_idx").on(
      table.propertyId,
      table.status,
      table.createdAt,
    ),
    index("pg_booking_bed_status_idx").on(table.bedId, table.status),
  ],
);

export const pgTenant = pgTable(
  "pg_tenant",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    bedId: uuid("bed_id").references(() => pgBed.id, { onDelete: "set null" }),
    bookingId: uuid("booking_id")
      .unique()
      .references(() => pgBooking.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    permanentAddress: text("permanent_address"),
    bloodGroup: text("blood_group"),
    institutionOrEmployer: text("institution_or_employer"),
    emergencyName: text("emergency_name"),
    emergencyPhone: text("emergency_phone"),
    kycType: text("kyc_type"),
    kycDocumentUrl: text("kyc_document_url"),
    kycVerified: boolean("kyc_verified").default(false).notNull(),
    kycVerifiedAt: timestamp("kyc_verified_at"),
    foodOptOut: boolean("food_opt_out").default(false).notNull(),
    vibeAnswers: jsonb("vibe_answers").$type<Record<string, 0 | 1 | 2> | null>(),
    vibeSummary: text("vibe_summary"),
    kycAiCheck: jsonb("kyc_ai_check").$type<Record<string, unknown> | null>(),
    noticeDate: timestamp("notice_date"),
    moveInDate: timestamp("move_in_date").notNull(),
    moveOutDate: timestamp("move_out_date"),
    checkedInAt: timestamp("checked_in_at"),
    checkedOutAt: timestamp("checked_out_at"),
    monthlyRent: doublePrecision("monthly_rent").notNull(),
    depositAmount: doublePrecision("deposit_amount").default(0).notNull(),
    depositReceived: doublePrecision("deposit_received").default(0).notNull(),
    depositDeductions: doublePrecision("deposit_deductions").default(0).notNull(),
    depositRefundAmount: doublePrecision("deposit_refund_amount"),
    depositRefundStatus: text("deposit_refund_status").default("NOT_APPLICABLE").notNull(),
    depositRefundReference: text("deposit_refund_reference"),
    depositRefundedAt: timestamp("deposit_refunded_at"),
    checkoutNote: text("checkout_note"),
    status: text("status").default("RESERVED").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("pg_tenant_property_status_idx").on(table.propertyId, table.status)],
);

export const pgRentEntry = pgTable(
  "pg_rent_entry",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => pgTenant.id, { onDelete: "cascade" }),
    entryType: text("entry_type").default("RENT").notNull(),
    period: text("period").notNull(),
    amount: doublePrecision("amount").notNull(),
    paidAmount: doublePrecision("paid_amount").default(0).notNull(),
    dueDate: timestamp("due_date").notNull(),
    paidAt: timestamp("paid_at"),
    status: text("status").default("DUE").notNull(),
    reference: text("reference"),
    method: text("method"),
    notes: text("notes"),
    invoiceCode: text("invoice_code").unique(),
    lastReminderAt: timestamp("last_reminder_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("pg_rent_entry_tenant_period_type_uidx").on(
      table.tenantId,
      table.period,
      table.entryType,
    ),
    index("pg_rent_entry_period_status_idx").on(table.period, table.status),
    index("pg_rent_entry_property_period_idx").on(table.propertyId, table.period),
  ],
);

export const pgMaintenanceTicket = pgTable(
  "pg_maintenance_ticket",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    bedId: uuid("bed_id"),
    tenantId: uuid("tenant_id").references(() => pgTenant.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    category: text("category").default("OTHER").notNull(),
    priority: text("priority").default("NORMAL").notNull(),
    status: text("status").default("OPEN").notNull(),
    imageUrl: text("image_url"),
    assignedTo: text("assigned_to"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("pg_maintenance_property_status_priority_idx").on(
      table.propertyId,
      table.status,
      table.priority,
    ),
  ],
);

export const pgPaymentClaim = pgTable(
  "pg_payment_claim",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => pgTenant.id, { onDelete: "cascade" }),
    rentEntryId: uuid("rent_entry_id")
      .notNull()
      .references(() => pgRentEntry.id, { onDelete: "cascade" }),
    amount: doublePrecision("amount").notNull(),
    reference: text("reference").notNull(),
    status: text("status").default("PENDING").notNull(),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at"),
    responseNote: text("response_note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("pg_payment_claim_property_ref_uidx").on(table.propertyId, table.reference),
    index("pg_payment_claim_property_status_created_idx").on(
      table.propertyId,
      table.status,
      table.createdAt,
    ),
    index("pg_payment_claim_tenant_status_idx").on(table.tenantId, table.status),
  ],
);

export const pgResidentNotification = pgTable(
  "pg_resident_notification",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => pgTenant.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    entityId: text("entity_id"),
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("pg_resident_notification_tenant_read_created_idx").on(
      table.tenantId,
      table.readAt,
      table.createdAt,
    ),
    index("pg_resident_notification_property_type_created_idx").on(
      table.propertyId,
      table.type,
      table.createdAt,
    ),
  ],
);

export const pgRoomChangeRequest = pgTable(
  "pg_room_change_request",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => pgTenant.id, { onDelete: "cascade" }),
    requestType: text("request_type").default("SWAP").notNull(),
    fromBedId: uuid("from_bed_id").references(() => pgBed.id, { onDelete: "set null" }),
    toBedId: uuid("to_bed_id").references(() => pgBed.id, { onDelete: "set null" }),
    partnerId: uuid("partner_id").references(() => pgTenant.id, { onDelete: "set null" }),
    preferences: text("preferences"),
    reason: text("reason"),
    status: text("status").default("PENDING_MATCH").notNull(),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("pg_room_change_property_status_idx").on(table.propertyId, table.status),
    index("pg_room_change_requester_status_idx").on(table.requesterId, table.status),
  ],
);

export const pgExpense = pgTable(
  "pg_expense",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    category: text("category").default("OTHER").notNull(),
    amount: doublePrecision("amount").notNull(),
    spentOn: timestamp("spent_on").notNull(),
    note: text("note"),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("pg_expense_property_spent_on_idx").on(table.propertyId, table.spentOn)],
);

export const pgElectricityBill = pgTable(
  "pg_electricity_bill",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    period: text("period").notNull(),
    totalAmount: doublePrecision("total_amount").notNull(),
    imageUrl: text("image_url"),
    status: text("status").default("DRAFT").notNull(),
    splitJson: text("split_json").default("[]").notNull(),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("pg_electricity_bill_property_period_status_idx").on(
      table.propertyId,
      table.period,
      table.status,
    ),
  ],
);

export const otpCode = pgTable(
  "otp_code",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    phone: text("phone").notNull(),
    propertyId: text("property_id"),
    purpose: text("purpose").default("BOOKING").notNull(),
    codeHash: text("code_hash").notNull(),
    verifiedToken: text("verified_token").unique(),
    tokenExpiresAt: timestamp("token_expires_at"),
    expiresAt: timestamp("expires_at").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    consumedAt: timestamp("consumed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("otp_code_phone_purpose_created_idx").on(table.phone, table.purpose, table.createdAt),
  ],
);

export const phAuditLog = pgTable(
  "ph_audit_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    detail: text("detail"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("ph_audit_log_property_created_idx").on(table.propertyId, table.createdAt)],
);

export const conversationSession = pgTable(
  "conversation_session",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id"),
    channel: text("channel").default("web").notNull(),
    role: text("role").default("RESIDENT").notNull(),
    stateJson: text("state_json").default("[]").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("conversation_session_user_updated_idx").on(table.userId, table.updatedAt)],
);

export const pgConditionReport = pgTable(
  "pg_condition_report",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => pgTenant.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    notes: text("notes"),
    photoUrls: text("photo_urls").array().default([]).notNull(),
    createdBy: text("created_by"),
    createdByRole: text("created_by_role"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("pg_condition_report_tenant_created_idx").on(table.tenantId, table.createdAt),
    index("pg_condition_report_property_idx").on(table.propertyId),
  ],
);

export const pgServiceOrder = pgTable(
  "pg_service_order",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => pgProperty.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => pgTenant.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    forDate: date("for_date", { mode: "date" }).notNull(),
    slot: text("slot").notNull(),
    quantity: integer("quantity").default(1).notNull(),
    unitPrice: doublePrecision("unit_price").default(0).notNull(),
    notes: text("notes"),
    status: text("status").default("REQUESTED").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("pg_service_order_property_date_idx").on(table.propertyId, table.forDate),
    index("pg_service_order_tenant_date_idx").on(table.tenantId, table.forDate),
  ],
);

export const ownerLead = pgTable(
  "owner_lead",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerName: text("owner_name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    propertyName: text("property_name").notNull(),
    city: text("city").default("Chennai").notNull(),
    locality: text("locality").notNull(),
    address: text("address"),
    propertyType: text("property_type").default("PG").notNull(),
    genderPolicy: text("gender_policy").default("ANY").notNull(),
    propertyCount: integer("property_count").default(1).notNull(),
    totalRooms: integer("total_rooms"),
    totalBeds: integer("total_beds"),
    startingRent: doublePrecision("starting_rent"),
    amenities: jsonb("amenities").$type<string[]>().default([]).notNull(),
    notes: text("notes"),
    status: text("status").default("NEW").notNull(),
    internalNotes: text("internal_notes"),
    onboardedPropertyId: text("onboarded_property_id"),
    onboardedOwnerId: text("onboarded_owner_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("owner_lead_status_created_idx").on(table.status, table.createdAt),
    index("owner_lead_phone_idx").on(table.phone),
  ],
);

export const platformCatalog = pgTable("platform_catalog", {
  key: text("key").primaryKey(),
  description: text("description"),
  data: jsonb("data").$type<unknown>().notNull(),
  updatedBy: text("updated_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const livingplusRelations = defineRelationsPart(
  {
    user,
    pgProperty,
    pgPropertyAccess,
    pgRoom,
    pgBed,
    pgBooking,
    pgTenant,
    pgRentEntry,
    pgMaintenanceTicket,
    pgPaymentClaim,
    pgResidentNotification,
    pgRoomChangeRequest,
    pgExpense,
    pgElectricityBill,
    phAuditLog,
    pgConditionReport,
    pgServiceOrder,
  },
  (r) => ({
    pgProperty: {
      rooms: r.many.pgRoom({ from: r.pgProperty.id, to: r.pgRoom.propertyId }),
      access: r.many.pgPropertyAccess({ from: r.pgProperty.id, to: r.pgPropertyAccess.propertyId }),
      bookings: r.many.pgBooking({ from: r.pgProperty.id, to: r.pgBooking.propertyId }),
      tenants: r.many.pgTenant({ from: r.pgProperty.id, to: r.pgTenant.propertyId }),
      auditLogs: r.many.phAuditLog({ from: r.pgProperty.id, to: r.phAuditLog.propertyId }),
      maintenanceTickets: r.many.pgMaintenanceTicket({
        from: r.pgProperty.id,
        to: r.pgMaintenanceTicket.propertyId,
      }),
      expenses: r.many.pgExpense({ from: r.pgProperty.id, to: r.pgExpense.propertyId }),
      electricityBills: r.many.pgElectricityBill({
        from: r.pgProperty.id,
        to: r.pgElectricityBill.propertyId,
      }),
      paymentClaims: r.many.pgPaymentClaim({
        from: r.pgProperty.id,
        to: r.pgPaymentClaim.propertyId,
      }),
      residentNotifications: r.many.pgResidentNotification({
        from: r.pgProperty.id,
        to: r.pgResidentNotification.propertyId,
      }),
      roomChangeRequests: r.many.pgRoomChangeRequest({
        from: r.pgProperty.id,
        to: r.pgRoomChangeRequest.propertyId,
      }),
      serviceOrders: r.many.pgServiceOrder({
        from: r.pgProperty.id,
        to: r.pgServiceOrder.propertyId,
      }),
      conditionReports: r.many.pgConditionReport({
        from: r.pgProperty.id,
        to: r.pgConditionReport.propertyId,
      }),
    },
    pgPropertyAccess: {
      property: r.one.pgProperty({ from: r.pgPropertyAccess.propertyId, to: r.pgProperty.id }),
      user: r.one.user({ from: r.pgPropertyAccess.userId, to: r.user.id }),
    },
    pgRoom: {
      property: r.one.pgProperty({ from: r.pgRoom.propertyId, to: r.pgProperty.id }),
      beds: r.many.pgBed({ from: r.pgRoom.id, to: r.pgBed.roomId }),
    },
    pgBed: {
      room: r.one.pgRoom({ from: r.pgBed.roomId, to: r.pgRoom.id }),
      bookings: r.many.pgBooking({ from: r.pgBed.id, to: r.pgBooking.bedId }),
      tenants: r.many.pgTenant({ from: r.pgBed.id, to: r.pgTenant.bedId }),
    },
    pgBooking: {
      property: r.one.pgProperty({ from: r.pgBooking.propertyId, to: r.pgProperty.id }),
      bed: r.one.pgBed({ from: r.pgBooking.bedId, to: r.pgBed.id }),
      tenant: r.one.pgTenant({ from: r.pgBooking.id, to: r.pgTenant.bookingId }),
    },
    pgTenant: {
      property: r.one.pgProperty({ from: r.pgTenant.propertyId, to: r.pgProperty.id }),
      bed: r.one.pgBed({ from: r.pgTenant.bedId, to: r.pgBed.id }),
      booking: r.one.pgBooking({ from: r.pgTenant.bookingId, to: r.pgBooking.id }),
      rentEntries: r.many.pgRentEntry({ from: r.pgTenant.id, to: r.pgRentEntry.tenantId }),
      conditionReports: r.many.pgConditionReport({
        from: r.pgTenant.id,
        to: r.pgConditionReport.tenantId,
      }),
      serviceOrders: r.many.pgServiceOrder({
        from: r.pgTenant.id,
        to: r.pgServiceOrder.tenantId,
      }),
      maintenanceTickets: r.many.pgMaintenanceTicket({
        from: r.pgTenant.id,
        to: r.pgMaintenanceTicket.tenantId,
      }),
      paymentClaims: r.many.pgPaymentClaim({
        from: r.pgTenant.id,
        to: r.pgPaymentClaim.tenantId,
      }),
      notifications: r.many.pgResidentNotification({
        from: r.pgTenant.id,
        to: r.pgResidentNotification.tenantId,
      }),
    },
    pgRentEntry: {
      tenant: r.one.pgTenant({ from: r.pgRentEntry.tenantId, to: r.pgTenant.id }),
      paymentClaims: r.many.pgPaymentClaim({
        from: r.pgRentEntry.id,
        to: r.pgPaymentClaim.rentEntryId,
      }),
    },
    pgMaintenanceTicket: {
      property: r.one.pgProperty({ from: r.pgMaintenanceTicket.propertyId, to: r.pgProperty.id }),
      tenant: r.one.pgTenant({ from: r.pgMaintenanceTicket.tenantId, to: r.pgTenant.id }),
    },
    pgPaymentClaim: {
      property: r.one.pgProperty({ from: r.pgPaymentClaim.propertyId, to: r.pgProperty.id }),
      tenant: r.one.pgTenant({ from: r.pgPaymentClaim.tenantId, to: r.pgTenant.id }),
      rentEntry: r.one.pgRentEntry({ from: r.pgPaymentClaim.rentEntryId, to: r.pgRentEntry.id }),
    },
    pgResidentNotification: {
      property: r.one.pgProperty({
        from: r.pgResidentNotification.propertyId,
        to: r.pgProperty.id,
      }),
      tenant: r.one.pgTenant({ from: r.pgResidentNotification.tenantId, to: r.pgTenant.id }),
    },
    pgRoomChangeRequest: {
      property: r.one.pgProperty({ from: r.pgRoomChangeRequest.propertyId, to: r.pgProperty.id }),
      requester: r.one.pgTenant({ from: r.pgRoomChangeRequest.requesterId, to: r.pgTenant.id }),
      partner: r.one.pgTenant({ from: r.pgRoomChangeRequest.partnerId, to: r.pgTenant.id }),
      fromBed: r.one.pgBed({ from: r.pgRoomChangeRequest.fromBedId, to: r.pgBed.id }),
      toBed: r.one.pgBed({ from: r.pgRoomChangeRequest.toBedId, to: r.pgBed.id }),
    },
    pgExpense: {
      property: r.one.pgProperty({ from: r.pgExpense.propertyId, to: r.pgProperty.id }),
    },
    pgElectricityBill: {
      property: r.one.pgProperty({ from: r.pgElectricityBill.propertyId, to: r.pgProperty.id }),
    },
    phAuditLog: {
      property: r.one.pgProperty({ from: r.phAuditLog.propertyId, to: r.pgProperty.id }),
    },
    pgConditionReport: {
      property: r.one.pgProperty({ from: r.pgConditionReport.propertyId, to: r.pgProperty.id }),
      tenant: r.one.pgTenant({ from: r.pgConditionReport.tenantId, to: r.pgTenant.id }),
    },
    pgServiceOrder: {
      property: r.one.pgProperty({ from: r.pgServiceOrder.propertyId, to: r.pgProperty.id }),
      tenant: r.one.pgTenant({ from: r.pgServiceOrder.tenantId, to: r.pgTenant.id }),
    },
  }),
);
