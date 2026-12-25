CREATE TABLE "login_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"who" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "login_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"device" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "min_years" SET DATA TYPE real;--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "max_years" SET DATA TYPE real;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "preferred_years" real;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "open_to_freshers" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "entry_label" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "level" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "branches_only" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "higher_degree" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "only_in" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "joins_now" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "evidence" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "last_started_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "login_attempts_who_at" ON "login_attempts" USING btree ("who","at");