import { sql, type SQL } from "drizzle-orm";
import {
  boolean, customType, date, index, integer, jsonb, pgTable, real, serial, text, timestamp, unique, uuid,
} from "drizzle-orm/pg-core";
import type { Answer } from "../lib/match.ts";
import type { Employment, Evidence, Level, Profile, Role, Status, WorkMode } from "../lib/types.ts";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
const at = (name: string) => timestamp(name, { withTimezone: true });
const list = (name: string) => text(name).array().notNull().default(sql`'{}'::text[]`);

// Row level security is on, so Supabase's public API can read nothing. The live
// app connects as career_app, which needs a policy on every table. See the README.

/** One company board or job feed that the collector reads. */
export const sources = pgTable(
  "sources",
  {
    id: serial("id").primaryKey(),
    provider: text("provider").notNull(),
    token: text("token").notNull(),
    company: text("company").notNull(),
    companyType: text("company_type"),
    enabled: boolean("enabled").notNull().default(true),
    /** Stops two collections that overlap from reading one board twice. */
    lastStartedAt: at("last_started_at"),
    lastSuccessAt: at("last_success_at"),
    lastError: text("last_error"),
    failures: integer("failures").notNull().default(0),
  },
  (t) => [unique("sources_provider_token").on(t.provider, t.token)],
).enableRLS();

export const fetchRuns = pgTable(
  "fetch_runs",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => sources.id, { onDelete: "cascade" }),
    startedAt: at("started_at").notNull().defaultNow(),
    ms: integer("ms").notNull(),
    ok: boolean("ok").notNull(),
    received: integer("received").notNull().default(0),
    kept: integer("kept").notNull().default(0),
    added: integer("added").notNull().default(0),
    expired: integer("expired").notNull().default(0),
    error: text("error"),
  },
  (t) => [index("fetch_runs_source_started").on(t.sourceId, t.startedAt)],
).enableRLS();

export const jobs = pgTable(
  "jobs",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").notNull().references(() => sources.id, { onDelete: "cascade" }),
    externalId: text("external_id").notNull(),
    title: text("title").notNull(),
    companyName: text("company_name").notNull(),
    url: text("url").notNull(),
    location: text("location").notNull(),
    description: text("description").notNull(),

    roles: list("roles").$type<Role[]>(),
    employment: text("employment").$type<Employment>().notNull(),
    workMode: text("work_mode").$type<WorkMode>(),
    cities: list("cities"),
    graduateProgram: boolean("graduate_program").notNull(),
    minYears: real("min_years"),
    maxYears: real("max_years"),
    preferredYears: real("preferred_years"),
    openToFreshers: boolean("open_to_freshers").notNull().default(false),
    entryLabel: boolean("entry_label").notNull().default(false),
    level: text("level").$type<Level>(),
    skills: list("skills"),
    preferredSkills: list("preferred_skills"),
    gradYears: integer("grad_years").array().notNull().default(sql`'{}'::integer[]`),
    branches: list("branches"),
    openToRelatedBranches: boolean("open_to_related_branches").notNull(),
    branchesOnly: boolean("branches_only").notNull().default(false),
    minCgpa: real("min_cgpa"),
    noBacklogs: boolean("no_backlogs").notNull(),
    topCollegesOnly: boolean("top_colleges_only").notNull().default(false),
    higherDegree: boolean("higher_degree").notNull().default(false),
    finishedDegree: boolean("finished_degree").notNull().default(false),
    onlyIn: text("only_in"),
    joinsNow: boolean("joins_now").notNull().default(false),
    /** The sentences that prove the facts above. */
    evidence: jsonb("evidence").$type<Evidence>().notNull().default({}),
    salary: text("salary"),
    deadline: date("deadline", { mode: "string" }),
    /** Whether you can apply, once you found out yourself. A collection never changes it. */
    myAnswer: text("my_answer").$type<Answer>(),
    /** How close the posting is to your resume, from 0 to 1. See closeness.ts. */
    closeness: real("closeness"),

    postedAt: at("posted_at"),
    firstSeenAt: at("first_seen_at").notNull().defaultNow(),
    lastVerifiedAt: at("last_verified_at").notNull().defaultNow(),
    missedRuns: integer("missed_runs").notNull().default(0),
    expiredAt: at("expired_at"),
    search: tsvector("search")
      .notNull()
      .generatedAlwaysAs(
        (): SQL =>
          sql`setweight(to_tsvector('english', ${jobs.title} || ' ' || ${jobs.companyName}), 'A') || to_tsvector('english', ${jobs.description})`,
      ),
  },
  (t) => [
    unique("jobs_source_external").on(t.sourceId, t.externalId),
    index("jobs_search").using("gin", t.search),
  ],
).enableRLS();

/** A job you saved or applied to. */
export const applications = pgTable("applications", {
  jobId: integer("job_id").primaryKey().references(() => jobs.id, { onDelete: "restrict" }),
  status: text("status").$type<Status>().notNull(),
  appliedOn: date("applied_on", { mode: "string" }),
  nextStep: text("next_step").notNull().default(""),
  nextStepOn: date("next_step_on", { mode: "string" }),
  notes: text("notes").notNull().default(""),
  /** The tailored resume used for this job. */
  resume: text("resume"),
  updatedAt: at("updated_at").notNull().defaultNow(),
}).enableRLS();

export const statusHistory = pgTable(
  "status_history",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id").notNull().references(() => applications.jobId, { onDelete: "cascade" }),
    status: text("status").$type<Status>().notNull(),
    at: at("at").notNull().defaultNow(),
  },
  (t) => [index("status_history_job").on(t.jobId)],
).enableRLS();

/** Dates you add yourself, such as a hiring test or a walk-in. */
export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  day: date("day", { mode: "string" }).notNull(),
  title: text("title").notNull(),
  link: text("link").notNull().default(""),
}).enableRLS();

/** Phones and laptops that get alerts. */
export const devices = pgTable("devices", {
  endpoint: text("endpoint").primaryKey(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  addedAt: at("added_at").notNull().defaultNow(),
}).enableRLS();

/** A single row: the keys that sign alerts, and what has been sent. */
export const alerts = pgTable("alerts", {
  id: integer("id").primaryKey().default(1),
  publicKey: text("public_key").notNull(),
  privateKey: text("private_key").notNull(),
  jobsSentAt: at("jobs_sent_at").notNull().defaultNow(),
  datesSentOn: date("dates_sent_on", { mode: "string" }),
}).enableRLS();

/** A single row, because the app has a single user. */
export const profile = pgTable("profile", {
  id: integer("id").primaryKey().default(1),
  data: jsonb("data").$type<Profile>().notNull(),
}).enableRLS();

/** One row for each device that is signed in. Without its row, a cookie is worth nothing. */
export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey(),
  device: text("device").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
  expiresAt: at("expires_at").notNull(),
}).enableRLS();

/** Wrong passwords, by a hash of the address they came from. */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    who: text("who").notNull(),
    at: at("at").notNull().defaultNow(),
  },
  (t) => [index("login_attempts_who_at").on(t.who, t.at)],
).enableRLS();
