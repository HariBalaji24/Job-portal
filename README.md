# Fresher Radar

Jobs and internships in India for people with 0 to 3 years of experience, read from company job boards and linked to the original posting.

## Run it

```
npm install
npm run dev
npm test
```

No API keys or database needed.

## How it works

- `src/lib/companies.ts`: the company boards to scan (Greenhouse, Lever, Ashby). Add companies here.
- `src/lib/sources.ts`: fetches the boards. The home page is rebuilt at most every 30 minutes.
- `src/lib/classify.ts`: keeps openings in India that ask for 3 years or less, and picks out city, field and skills.
- `src/lib/store.ts`: saved jobs, application status and skills, kept in the browser's localStorage.
- `src/lib/sample.ts`: invented listings, shown with a notice when no board can be reached in development or at build time.

A posting that states no years of experience is kept only if its title says intern, trainee, graduate, junior or similar.
