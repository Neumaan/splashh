-- Purpose: create the M0 platform tables, their enums, constraints and indexes.
-- Rollback: drop the append-only trigger and function, then the three tables and
--   three enum types in reverse dependency order. Forward-only in deployment:
--   reverse this in a new migration only after an expand-then-contract release.
-- Deploy order: this migration must be applied in CI with DIRECT_URL before the
--   Render deploy hook is called (D127, D151).
CREATE TYPE "public"."job_run_status" AS ENUM('running', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "public"."webhook_provider" AS ENUM('dodo', 'resend');--> statement-breakpoint
CREATE TYPE "public"."webhook_status" AS ENUM('received', 'processing', 'processed', 'failed');--> statement-breakpoint
CREATE TABLE "job_runs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"job_name" text NOT NULL,
	"run_id" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" "job_run_status" DEFAULT 'running' NOT NULL,
	"error" text,
	CONSTRAINT "job_runs_terminal_has_finished_at" CHECK ("job_runs"."status" = 'running' or "job_runs"."finished_at" is not null),
	CONSTRAINT "job_runs_job_name_length" CHECK (char_length("job_runs"."job_name") between 1 and 120),
	CONSTRAINT "job_runs_run_id_length" CHECK (char_length("job_runs"."run_id") between 1 and 255),
	CONSTRAINT "job_runs_error_length" CHECK ("job_runs"."error" is null or char_length("job_runs"."error") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "settings_key_length" CHECK (char_length("settings"."key") between 1 and 120)
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"provider" "webhook_provider" NOT NULL,
	"provider_event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" "webhook_status" DEFAULT 'received' NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	CONSTRAINT "webhook_events_terminal_has_processed_at" CHECK ("webhook_events"."status" in ('received', 'processing') or "webhook_events"."processed_at" is not null),
	CONSTRAINT "webhook_events_provider_event_id_length" CHECK (char_length("webhook_events"."provider_event_id") between 1 and 255),
	CONSTRAINT "webhook_events_event_type_length" CHECK (char_length("webhook_events"."event_type") between 1 and 120),
	CONSTRAINT "webhook_events_last_error_length" CHECK ("webhook_events"."last_error" is null or char_length("webhook_events"."last_error") <= 2000),
	CONSTRAINT "webhook_events_attempts_non_negative" CHECK ("webhook_events"."attempts" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "job_runs_run_id_unique" ON "job_runs" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "job_runs_job_name_started_at_idx" ON "job_runs" USING btree ("job_name","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "webhook_events_provider_event_unique" ON "webhook_events" USING btree ("provider","provider_event_id");--> statement-breakpoint
CREATE INDEX "webhook_events_received_at_idx" ON "webhook_events" USING btree ("received_at");--> statement-breakpoint
-- Append-only rule (D125): only the four processing columns may change. DELETE
-- is intentionally allowed so the 30-day retention step can remove old rows.
CREATE FUNCTION webhook_events_append_only() RETURNS trigger AS $$
BEGIN
  IF NEW.provider IS DISTINCT FROM OLD.provider
     OR NEW.provider_event_id IS DISTINCT FROM OLD.provider_event_id
     OR NEW.event_type IS DISTINCT FROM OLD.event_type
     OR NEW.payload IS DISTINCT FROM OLD.payload
     OR NEW.received_at IS DISTINCT FROM OLD.received_at THEN
    RAISE EXCEPTION 'webhook_events is append-only except processing columns';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER webhook_events_append_only
  BEFORE UPDATE ON webhook_events
  FOR EACH ROW EXECUTE FUNCTION webhook_events_append_only();
