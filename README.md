# CareerRadar

A private, single-user job search app. It reads company job boards through their public APIs, keeps junior tech openings in India or open to remote applicants there, checks them against your profile, and tracks your applications.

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
| Job board APIs | `src/collect/providers.ts` |
| Storing and closing jobs | `src/collect/collect.ts` |
| Reading facts from a posting | `src/lib/extract.ts`, `src/lib/skills.ts` |
| Eligibility and match score | `src/lib/match.ts` |
| Resume tailoring | `src/lib/tailor.ts` |
| Tables | `src/db/schema.ts`. Run `npm run db:generate` after a change |

Rules it follows:

- A job closes after two full responses in a row without it. A failed fetch never closes a job.
- Salary, batch, CGPA and deadline show only when the posting states them.
- "Not eligible" needs a stated rule that you do not meet. Anything unclear is marked for you to check.
- Tailoring only reorders your resume. It cannot add a claim.
- It never submits an application.
- Jobs from Himalayas, Jobicy and Remote OK show their name and link back, as their terms ask.

Your profile, resume and applications live only in the database. Keep them out of this repository.

## Schedule

`.github/workflows/collect.yml` collects every 3 hours once the repository has a `DATABASE_URL` secret. GitHub pauses schedules in a public repository after 60 days without a commit. You can turn it back on from the Actions tab.
