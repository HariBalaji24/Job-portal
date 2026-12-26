# CareerRadar

A private, single-user job search app. It reads company job boards through their public APIs and career pages, keeps junior tech openings in India or open to remote applicants there, checks them against your profile, and tracks your applications.

## Run it

You need Node 22.18 or later and a Postgres database.

```
npm install
cp .env.example .env.local   # then fill in both values
npm run db:migrate           # reads DATABASE_URL from the shell
npm run collect              # reads .env.local
npm run dev
```

`npm test` runs the tests. They use an in-memory database and no network.

## How it works

| Part | Where |
| --- | --- |
| Company list | `src/collect/companies.ts`, plus any you add on the Sources page |
| Job board readers | `src/collect/providers.ts` |
| Storing and closing jobs | `src/collect/collect.ts` |
| Reading facts from a posting | `src/lib/extract.ts`, `src/lib/requirements.ts`, `src/lib/skills.ts` |
| Eligibility and match score | `src/lib/match.ts` |
| Question to a company | `src/lib/ask.ts` |
| Closeness to your resume | `src/lib/closeness.ts`, `model/` |
| Resume tailoring and PDF | `src/lib/tailor.ts`, `src/lib/pdf.ts` |
| Sign-in and sessions | `src/lib/login.ts`, `src/lib/session.ts`, `src/proxy.ts` |
| Phone alerts and the offline page | `src/lib/alerts.ts`, `public/sw.js`, `public/offline.html` |
| Calendar dates | `src/lib/agenda.ts` |
| Jobs you add yourself or share from another app | `src/lib/by-hand.ts` |
| Searches on portals the app does not read | `src/lib/portals.ts` |
| Messages to HR | `src/lib/hr.ts` |
| Tables | `src/db/schema.ts`. Run `npm run db:generate` after a change |

Rules it follows:

- A job closes after two full responses in a row without it, at least 5 hours after it was last seen. A failed fetch never closes a job.
- If a board suddenly sends nothing, or less than half of its usual list, its missing jobs stay open for 2 more days.
- A post older than a year counts as closed, because some boards never take old ones down.
- Zoho Recruit and Keka have no documented public job API. The app reads the job data in their public career pages, which their robots.txt files allow. If a page changes, that board shows as failed and its jobs stay listed.
- CynLr's job board only links to its own site, so its requirements come from `cynlr.com/careers`, which its robots.txt allows. Roles closed there are left out, even when the board still lists them.
- Salary, batch, CGPA and last date show only when the source states them. Himalayas and Jobicy end every listing about 30 or 60 days after posting, so their dates read "Listing ends", never "Applications close".
- A job still on its board that no longer fits (its text changed, or it asks for more years) closes at once, unless you track it.
- "Final-year students" counts as the batch that graduates next summer.
- One saved resume serves every job that would put the same project first. Automatic versions only change the order, never the words. A job says so when it is worth its own version.
- A small model inside the app compares your resume with each job. Neither is sent to an AI service. It gives up to 15 of the 100 match points and never changes eligibility.
- "Eligible" needs a sentence in the posting that shows freshers can apply, and no rule you miss. "Not eligible" needs a stated rule that you do not meet. Everything else is "Unknown". The job page quotes the sentence behind each rule. A title alone never makes a job eligible.
- A board's own level label counts only when it says mid-senior, director or experienced. Jobs labelled "entry level" or "associate" mostly still ask for years, so those labels prove nothing.
- A posting that wants a finished degree stays "Unknown" until you graduate.
- Your own answer on a job, "I can apply" or "I cannot apply", beats what the posting says. It is always marked as yours, and a collection never changes it.
- Required and preferred experience are read apart. Only required experience can rule you out.
- Eligibility, skills, resume strength and match score are four separate answers. The score only orders the list.
- Tailoring only reorders your resume. It cannot add a claim.
- Naukri and Internshala forbid reading their pages by a program, and Indeed closed its public search API. The app never reads those sites. It opens a ready search there, and you share a job back to it.
- It never submits an application.
- Alerts go out after a scheduled check, between 8 in the morning and 10 at night, Indian time. Each new job is announced once.
- Jobs from Himalayas, Jobicy and Remote OK show their name and link back, as their terms ask.

Your profile, resume and applications live only in the database. Keep them out of this repository.

## Hosting

The app runs on Vercel and the database on Supabase, both on free plans. Vercel needs the three variables in `.env.example`.

The app signs in to the database as `career_app`, a role that can read and write these tables and nothing else. Row level security is on for every table, so Supabase's public API cannot read them. After adding a table, enable security on it and give that role a policy, the four table rights and the use of its sequence.

Every 3 hours a Supabase cron job named `collect-jobs` sends a request to `/api/collect` with the key from `CRON_SECRET`. The key and the app's address are kept in Supabase Vault as `collect_key` and `app_url`. A second job, `collect-jobs-retry`, runs 20 minutes later and does nothing unless more than 10 boards have no success in the last hour. Two runs at once skip boards the other one has just started.

Five wrong passwords from one address lock it for 15 minutes. Sessions last 60 days and live in the `sessions` table, so signing out ends them everywhere. Changing `APP_PASSWORD` ends all of them.

`PROJECT_STATE.md` says what was last checked and what is still weak.

The keys that sign alerts are made on first use and stay in the `alerts` table.
