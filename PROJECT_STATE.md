# Project state

Last updated 25 December 2026. How the app works is in `README.md`. This file says what is live, what was checked and what is still weak. It holds no personal data and no keys, because this repository is public.

## Live

- App on Vercel, database on Supabase, both on free plans. Every push to `claude/dreamy-ritchie-iibfct` deploys to production.
- 235 boards, read every 3 hours. All 235 answered in the last full check.
- Database changes up to `drizzle/0003_evidence_and_sessions.sql` are applied. Supabase's security check lists nothing.

## Job relevance

The same 24,378 postings from the 235 boards, read by the old rules and the new ones:

| | Before | After |
| --- | --- | --- |
| Shown as worth trying | 375 | 352 |
| Eligible | 105, 32 of them without proof | 78, all with a quote |
| Unknown | 270 | 116 |
| A little over your level, listed last | mixed in with the rest | 158 |
| Top 100 | 49 eligible, 26 unknown, 23 over your level, 2 others | 66 eligible, 34 unknown, none over your level |

Every quote on the job pages was compared with the posting by a script, and the proof for each of the top 100 was read. That reading found three weak matches, now fixed: a sentence about pay used as proof, a title that said "Computer Science or AI only", and a hardware internship.

"One resume suits 344 of 367 jobs" was wrong. It only counted the jobs that would put the same project first. The resume page now counts how many of the needed skills the resume names.

## Security

- 5 wrong passwords from one address lock it for 15 minutes, for the right password too. 40 tries at the same moment do not get past the count, and made-up address headers do not help.
- Sessions are rows in the database. A copied cookie stops working at sign out, and Profile can sign out every other device.
- Every page, PDF, query and action checks the session. Signed out, all of them refuse. The collection endpoint needs its own key.
- Scripts need a nonce, so text from a posting cannot run. Private pages and PDFs are never stored by a cache.
- The app's database role reads and writes its own tables only. Supabase's public roles can reach none.

There is no lock across all addresses on purpose: it would let a stranger keep you out. The password has to be long and random instead.

## Reliability

- A failed read never closes a job. A job closes after it is missing from two full answers at least 5 hours after it was last seen.
- If a board suddenly sends nothing, or under half of its usual list, missing jobs stay open for 2 more days and Sources says so.
- Two collections at once cannot read the same board twice, and a job cannot be stored twice. Checked live: two runs 3 seconds apart shared the 235 boards, 0 failed, while 40 page loads all worked.
- Supabase's pooler stops answering when two queries share one connection. That stalled overlapping collections and could hang a busy page. `src/db/index.ts` now gives each query its own connection and a limit of 30 seconds. Keep both settings.
- If the database goes away, each board fails alone and the next run catches up. A second run follows after 20 minutes when more than 10 boards have no success in the last hour.

## Tests

- `npm test`: 54 tests, in memory, no network.
- Browser suites run from outside the repository: Chromium in full on a local copy and on the live site, Firefox 162 and WebKitGTK 2.52 with one shorter flow on the live site.
- Phone checks are simulated: screen sizes, touch, offline, blocked alerts. Not checked on a real phone: installing the app, receiving an alert, the download folder, and Safari on an iPhone.

## Still weak

- Many postings do not state experience, so they stay Unknown. A few companies publish almost no text: CynLr, Point72, 10decoders.
- Few postings state a salary, a 2027 batch or ECE by name.
- Rules are patterns, not understanding. Unusual wording can still be misread, which is why each verdict shows its sentence.
- Zoho Recruit and Keka boards are read from their career pages and can break when those change.
