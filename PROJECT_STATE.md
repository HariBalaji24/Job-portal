# Project state

Last updated 25 December 2026. How the app works is in `README.md`. This file says what is live, what was checked and what is still weak. It holds no personal data and no keys, because this repository is public.

## Live

- App on Vercel, database on Supabase, both on free plans. Every push to `claude/dreamy-ritchie-iibfct` deploys to production.
- 243 boards, read every 3 hours. All 243 answered in the last full check.
- Database changes up to `drizzle/0004_my_answer.sql` are applied. Supabase's security check lists nothing.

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

Later the same day, 24,638 postings from the same boards were read once more with a second round of rules:

- 3 jobs became Eligible, on wording such as "you don't need years of experience".
- 5 became Not eligible, on a mid-senior label or a heading such as "Lead Data Engineer".
- 1 went from Eligible to Unknown, because it wants a degree that is already finished. 3 more jobs want that too, and they now say so.
- Pay shows on 57 live jobs instead of 47, and ECE by name on 38 instead of 36.

CynLr's postings only link to its own site, which the app now reads. 19 of its 43 posts are closed there. One that was Unknown asks for 5 to 8 years.

What no rule can settle, you can: a job page writes the question to send to the company and keeps your answer.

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

- `npm test`: 66 tests, in memory, no network.
- Browser suites run from outside the repository: Chromium in full on a local copy and on the live site, Firefox 162 and WebKitGTK 2.52 with one shorter flow on the live site.
- Phone checks are simulated: screen sizes, touch, offline, blocked alerts, a delivered alert. Not checked on a real phone: installing the app, receiving an alert, the download folder, and Safari on an iPhone.
- The Profile page checks the first two on the phone itself. "Send a test alert" says "It arrived" only after the phone has shown it, and the page says when CareerRadar runs as an installed app.

## Still weak

- Jobs that are posted only on Naukri, LinkedIn, Indeed, Internshala or similar portals do not arrive by themselves. "Search other portals" opens a ready search on each, and Android's share list sends a job to the Tracker form. The Naukri, Internshala, foundit and Indeed addresses match pages a web search lists. None was opened from here, and the LinkedIn and Google Jobs filters are unconfirmed.
- Sites that collect jobs from many portals were checked on 25 December 2026, and none is connected yet. Jooble gives 100 free requests a day with a key sent by email, and returns only a short snippet of each job. Adzuna allows personal job search, but asks for a paid licence when listings sit behind a login, so ask them before using it. The Muse answers programs with a browser check. Careerjet needs a publisher account; its terms were not read.
- Some boards file a job under the head office while its text names another city. For jobs that are not remote, a "Location:" line in the text wins, and the job page shows both. A city named without such a line is not used.
- An internship that wants immediate joiners is Unknown, because only you can say if you can start during your final year.
- Messages to HR are only written, never sent: LinkedIn forbids programs that send messages. Their numbers come from "Results you can prove" in Profile, so the app never makes one up. An email button shows only when a posting asks for resumes at an address.
- Every portal words a share its own way, so the title or company can come through empty or wrong. The form asks you to check them.
- Many postings do not state experience, so they stay Unknown until you ask. Two companies publish almost no text: Point72 and 10decoders.
- Few postings state a salary, a 2027 batch or ECE by name. A script searched the text of every job that was kept and found no batch year or salary that the rules had missed. On 25 December 2026, 11 open jobs showed insurance cover, a phone price or "RS232" as pay. An amount now counts only when its sentence says it is pay.
- Rules are patterns, not understanding. Unusual wording can still be misread, which is why each verdict shows its sentence.
- Zoho Recruit and Keka boards and CynLr's roles are read from career pages and can break when those change. Sources then shows the board as failed.
