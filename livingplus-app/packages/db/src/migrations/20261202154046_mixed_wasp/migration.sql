CREATE TABLE "account" (
	"id" text PRIMARY KEY,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL UNIQUE,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY,
	"slug" text UNIQUE,
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"email_verified" boolean DEFAULT false NOT NULL,
	"phone" text UNIQUE,
	"phone_verified_at" timestamp,
	"role" text DEFAULT 'PG_OWNER' NOT NULL,
	"image" text,
	"google_uid" text UNIQUE,
	"google_linked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversation_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text,
	"channel" text DEFAULT 'web' NOT NULL,
	"role" text DEFAULT 'RESIDENT' NOT NULL,
	"state_json" text DEFAULT '[]' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "otp_code" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"phone" text NOT NULL,
	"property_id" text,
	"purpose" text DEFAULT 'BOOKING' NOT NULL,
	"code_hash" text NOT NULL,
	"verified_token" text UNIQUE,
	"token_expires_at" timestamp,
	"expires_at" timestamp NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"consumed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owner_lead" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"property_name" text NOT NULL,
	"city" text DEFAULT 'Chennai' NOT NULL,
	"locality" text NOT NULL,
	"address" text,
	"property_type" text DEFAULT 'PG' NOT NULL,
	"gender_policy" text DEFAULT 'ANY' NOT NULL,
	"property_count" integer DEFAULT 1 NOT NULL,
	"total_rooms" integer,
	"total_beds" integer,
	"starting_rent" double precision,
	"amenities" jsonb DEFAULT '[]' NOT NULL,
	"notes" text,
	"status" text DEFAULT 'NEW' NOT NULL,
	"internal_notes" text,
	"onboarded_property_id" text,
	"onboarded_owner_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_bed" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"room_id" uuid NOT NULL,
	"label" text NOT NULL,
	"status" text DEFAULT 'AVAILABLE' NOT NULL,
	"maintenance_note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_booking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"booking_ref" text UNIQUE,
	"property_id" uuid NOT NULL,
	"bed_id" uuid,
	"resident_name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"move_in_date" timestamp NOT NULL,
	"move_out_date" timestamp,
	"lock_expires_at" timestamp,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"notes" text,
	"vibe_answers" jsonb,
	"vibe_summary" text,
	"rejection_reason" text,
	"idempotency_key" text UNIQUE,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_condition_report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"notes" text,
	"photo_urls" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_by" text,
	"created_by_role" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_electricity_bill" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"period" text NOT NULL,
	"total_amount" double precision NOT NULL,
	"image_url" text,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"split_json" text DEFAULT '[]' NOT NULL,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_expense" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"category" text DEFAULT 'OTHER' NOT NULL,
	"amount" double precision NOT NULL,
	"spent_on" timestamp NOT NULL,
	"note" text,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_maintenance_ticket" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"bed_id" uuid,
	"tenant_id" uuid,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"category" text DEFAULT 'OTHER' NOT NULL,
	"priority" text DEFAULT 'NORMAL' NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"image_url" text,
	"assigned_to" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_payment_claim" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"rent_entry_id" uuid NOT NULL,
	"amount" double precision NOT NULL,
	"reference" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp,
	"response_note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_property" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"slug" text UNIQUE,
	"name" text NOT NULL,
	"description" text,
	"address" text NOT NULL,
	"locality" text NOT NULL,
	"contact_phone" text,
	"landmark" text,
	"city" text DEFAULT 'Chennai' NOT NULL,
	"pincode" text,
	"latitude" double precision,
	"longitude" double precision,
	"gender_policy" text DEFAULT 'ANY' NOT NULL,
	"property_type" text DEFAULT 'PG' NOT NULL,
	"tagline" text,
	"amenities" jsonb DEFAULT '[]' NOT NULL,
	"highlights" jsonb DEFAULT '[]' NOT NULL,
	"food_details" text,
	"nearby_places" jsonb DEFAULT '[]' NOT NULL,
	"house_rules" jsonb DEFAULT '[]' NOT NULL,
	"photo_urls" jsonb DEFAULT '[]' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"onboarded_by_admin" boolean DEFAULT false NOT NULL,
	"booking_lock_minutes" integer DEFAULT 120 NOT NULL,
	"rent_day" integer DEFAULT 1 NOT NULL,
	"rent_due_day" integer DEFAULT 5 NOT NULL,
	"search_embedding" double precision[] DEFAULT '{}'::double precision[] NOT NULL,
	"search_embedding_model" text,
	"search_text_hash" text,
	"search_indexed_at" timestamp,
	"upi_id" text,
	"service_settings" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_property_access" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'OWNER' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_rent_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"entry_type" text DEFAULT 'RENT' NOT NULL,
	"period" text NOT NULL,
	"amount" double precision NOT NULL,
	"paid_amount" double precision DEFAULT 0 NOT NULL,
	"due_date" timestamp NOT NULL,
	"paid_at" timestamp,
	"status" text DEFAULT 'DUE' NOT NULL,
	"reference" text,
	"method" text,
	"notes" text,
	"invoice_code" text UNIQUE,
	"last_reminder_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_resident_notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"entity_id" text,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_room" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"block" text,
	"room_number" text NOT NULL,
	"floor" integer,
	"room_type" text DEFAULT 'SHARED' NOT NULL,
	"monthly_rent" double precision NOT NULL,
	"deposit_amount" double precision DEFAULT 0 NOT NULL,
	"maintenance_fee" double precision DEFAULT 0 NOT NULL,
	"utilities_surcharge" double precision DEFAULT 0 NOT NULL,
	"has_ac" boolean DEFAULT false NOT NULL,
	"food_included" boolean DEFAULT false NOT NULL,
	"food_charge" double precision DEFAULT 0 NOT NULL,
	"description" text,
	"amenities" jsonb DEFAULT '[]' NOT NULL,
	"photo_urls" jsonb DEFAULT '[]' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_room_change_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"requester_id" uuid NOT NULL,
	"request_type" text DEFAULT 'SWAP' NOT NULL,
	"from_bed_id" uuid,
	"to_bed_id" uuid,
	"partner_id" uuid,
	"preferences" text,
	"reason" text,
	"status" text DEFAULT 'PENDING_MATCH' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_service_order" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"type" text NOT NULL,
	"for_date" date NOT NULL,
	"slot" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_price" double precision DEFAULT 0 NOT NULL,
	"notes" text,
	"status" text DEFAULT 'REQUESTED' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pg_tenant" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"bed_id" uuid,
	"booking_id" uuid UNIQUE,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"permanent_address" text,
	"blood_group" text,
	"institution_or_employer" text,
	"emergency_name" text,
	"emergency_phone" text,
	"kyc_type" text,
	"kyc_document_url" text,
	"kyc_verified" boolean DEFAULT false NOT NULL,
	"kyc_verified_at" timestamp,
	"food_opt_out" boolean DEFAULT false NOT NULL,
	"vibe_answers" jsonb,
	"vibe_summary" text,
	"kyc_ai_check" jsonb,
	"notice_date" timestamp,
	"move_in_date" timestamp NOT NULL,
	"move_out_date" timestamp,
	"checked_in_at" timestamp,
	"checked_out_at" timestamp,
	"monthly_rent" double precision NOT NULL,
	"deposit_amount" double precision DEFAULT 0 NOT NULL,
	"deposit_received" double precision DEFAULT 0 NOT NULL,
	"deposit_deductions" double precision DEFAULT 0 NOT NULL,
	"deposit_refund_amount" double precision,
	"deposit_refund_status" text DEFAULT 'NOT_APPLICABLE' NOT NULL,
	"deposit_refund_reference" text,
	"deposit_refunded_at" timestamp,
	"checkout_note" text,
	"status" text DEFAULT 'RESERVED' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ph_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"property_id" uuid NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"entity_type" text,
	"entity_id" text,
	"detail" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_catalog" (
	"key" text PRIMARY KEY,
	"description" text,
	"data" jsonb NOT NULL,
	"updated_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");--> statement-breakpoint
CREATE INDEX "conversation_session_user_updated_idx" ON "conversation_session" ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "otp_code_phone_purpose_created_idx" ON "otp_code" ("phone","purpose","created_at");--> statement-breakpoint
CREATE INDEX "owner_lead_status_created_idx" ON "owner_lead" ("status","created_at");--> statement-breakpoint
CREATE INDEX "owner_lead_phone_idx" ON "owner_lead" ("phone");--> statement-breakpoint
CREATE UNIQUE INDEX "pg_bed_room_label_uidx" ON "pg_bed" ("room_id","label");--> statement-breakpoint
CREATE INDEX "pg_bed_room_status_idx" ON "pg_bed" ("room_id","status");--> statement-breakpoint
CREATE INDEX "pg_bed_property_idx" ON "pg_bed" ("property_id");--> statement-breakpoint
CREATE INDEX "pg_booking_property_status_created_idx" ON "pg_booking" ("property_id","status","created_at");--> statement-breakpoint
CREATE INDEX "pg_booking_bed_status_idx" ON "pg_booking" ("bed_id","status");--> statement-breakpoint
CREATE INDEX "pg_condition_report_tenant_created_idx" ON "pg_condition_report" ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "pg_condition_report_property_idx" ON "pg_condition_report" ("property_id");--> statement-breakpoint
CREATE INDEX "pg_electricity_bill_property_period_status_idx" ON "pg_electricity_bill" ("property_id","period","status");--> statement-breakpoint
CREATE INDEX "pg_expense_property_spent_on_idx" ON "pg_expense" ("property_id","spent_on");--> statement-breakpoint
CREATE INDEX "pg_maintenance_property_status_priority_idx" ON "pg_maintenance_ticket" ("property_id","status","priority");--> statement-breakpoint
CREATE UNIQUE INDEX "pg_payment_claim_property_ref_uidx" ON "pg_payment_claim" ("property_id","reference");--> statement-breakpoint
CREATE INDEX "pg_payment_claim_property_status_created_idx" ON "pg_payment_claim" ("property_id","status","created_at");--> statement-breakpoint
CREATE INDEX "pg_payment_claim_tenant_status_idx" ON "pg_payment_claim" ("tenant_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "pg_property_access_property_user_uidx" ON "pg_property_access" ("property_id","user_id");--> statement-breakpoint
CREATE INDEX "pg_property_access_user_role_idx" ON "pg_property_access" ("user_id","role");--> statement-breakpoint
CREATE UNIQUE INDEX "pg_rent_entry_tenant_period_type_uidx" ON "pg_rent_entry" ("tenant_id","period","entry_type");--> statement-breakpoint
CREATE INDEX "pg_rent_entry_period_status_idx" ON "pg_rent_entry" ("period","status");--> statement-breakpoint
CREATE INDEX "pg_rent_entry_property_period_idx" ON "pg_rent_entry" ("property_id","period");--> statement-breakpoint
CREATE INDEX "pg_resident_notification_tenant_read_created_idx" ON "pg_resident_notification" ("tenant_id","read_at","created_at");--> statement-breakpoint
CREATE INDEX "pg_resident_notification_property_type_created_idx" ON "pg_resident_notification" ("property_id","type","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pg_room_property_room_number_uidx" ON "pg_room" ("property_id","room_number");--> statement-breakpoint
CREATE INDEX "pg_room_property_status_idx" ON "pg_room" ("property_id","status");--> statement-breakpoint
CREATE INDEX "pg_room_change_property_status_idx" ON "pg_room_change_request" ("property_id","status");--> statement-breakpoint
CREATE INDEX "pg_room_change_requester_status_idx" ON "pg_room_change_request" ("requester_id","status");--> statement-breakpoint
CREATE INDEX "pg_service_order_property_date_idx" ON "pg_service_order" ("property_id","for_date");--> statement-breakpoint
CREATE INDEX "pg_service_order_tenant_date_idx" ON "pg_service_order" ("tenant_id","for_date");--> statement-breakpoint
CREATE INDEX "pg_tenant_property_status_idx" ON "pg_tenant" ("property_id","status");--> statement-breakpoint
CREATE INDEX "ph_audit_log_property_created_idx" ON "ph_audit_log" ("property_id","created_at");--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_bed" ADD CONSTRAINT "pg_bed_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_bed" ADD CONSTRAINT "pg_bed_room_id_pg_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "pg_room"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_booking" ADD CONSTRAINT "pg_booking_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_booking" ADD CONSTRAINT "pg_booking_bed_id_pg_bed_id_fkey" FOREIGN KEY ("bed_id") REFERENCES "pg_bed"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "pg_condition_report" ADD CONSTRAINT "pg_condition_report_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_condition_report" ADD CONSTRAINT "pg_condition_report_tenant_id_pg_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "pg_tenant"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_electricity_bill" ADD CONSTRAINT "pg_electricity_bill_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_expense" ADD CONSTRAINT "pg_expense_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_maintenance_ticket" ADD CONSTRAINT "pg_maintenance_ticket_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_maintenance_ticket" ADD CONSTRAINT "pg_maintenance_ticket_tenant_id_pg_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "pg_tenant"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "pg_payment_claim" ADD CONSTRAINT "pg_payment_claim_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_payment_claim" ADD CONSTRAINT "pg_payment_claim_tenant_id_pg_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "pg_tenant"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_payment_claim" ADD CONSTRAINT "pg_payment_claim_rent_entry_id_pg_rent_entry_id_fkey" FOREIGN KEY ("rent_entry_id") REFERENCES "pg_rent_entry"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_property_access" ADD CONSTRAINT "pg_property_access_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_property_access" ADD CONSTRAINT "pg_property_access_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_rent_entry" ADD CONSTRAINT "pg_rent_entry_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_rent_entry" ADD CONSTRAINT "pg_rent_entry_tenant_id_pg_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "pg_tenant"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_resident_notification" ADD CONSTRAINT "pg_resident_notification_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_resident_notification" ADD CONSTRAINT "pg_resident_notification_tenant_id_pg_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "pg_tenant"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_room" ADD CONSTRAINT "pg_room_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_room_change_request" ADD CONSTRAINT "pg_room_change_request_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_room_change_request" ADD CONSTRAINT "pg_room_change_request_requester_id_pg_tenant_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "pg_tenant"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_room_change_request" ADD CONSTRAINT "pg_room_change_request_from_bed_id_pg_bed_id_fkey" FOREIGN KEY ("from_bed_id") REFERENCES "pg_bed"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "pg_room_change_request" ADD CONSTRAINT "pg_room_change_request_to_bed_id_pg_bed_id_fkey" FOREIGN KEY ("to_bed_id") REFERENCES "pg_bed"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "pg_room_change_request" ADD CONSTRAINT "pg_room_change_request_partner_id_pg_tenant_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "pg_tenant"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "pg_service_order" ADD CONSTRAINT "pg_service_order_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_service_order" ADD CONSTRAINT "pg_service_order_tenant_id_pg_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "pg_tenant"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_tenant" ADD CONSTRAINT "pg_tenant_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pg_tenant" ADD CONSTRAINT "pg_tenant_bed_id_pg_bed_id_fkey" FOREIGN KEY ("bed_id") REFERENCES "pg_bed"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "pg_tenant" ADD CONSTRAINT "pg_tenant_booking_id_pg_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "pg_booking"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "ph_audit_log" ADD CONSTRAINT "ph_audit_log_property_id_pg_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "pg_property"("id") ON DELETE CASCADE;