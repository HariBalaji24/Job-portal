import assert from "node:assert/strict";
import { test } from "node:test";
import { extract, graduationYears, htmlToText, readFacts, statedYears } from "./extract.ts";
import { applyFilters, parseFilters } from "./filters.ts";
import { today } from "./format.ts";
import { eligibility, match } from "./match.ts";
import type { JobItem } from "./open-jobs.ts";
import { skillsIn } from "./skills.ts";
import { coverage, needsOwnResume, tailor, versionOf } from "./tailor.ts";
import { EMPTY_PROFILE, type Profile, type RawJob } from "./types.ts";

const raw = (over: Partial<RawJob> = {}): RawJob => ({
  externalId: "x",
  title: "Software Engineer",
  company: "Acme",
  url: "https://example.com",
  location: "Bangalore, India",
  description: "",
  postedAt: "2026-12-20T00:00:00Z",
  ...over,
});
const facts = (over: Partial<RawJob> = {}) => {
  const f = extract(raw(over));
  assert.ok(f, `expected "${over.title ?? "Software Engineer"}" to be kept`);
  return f;
};
const me: Profile = {
  ...EMPTY_PROFILE,
  gradYear: 2027,
  branch: "ECE",
  cgpa: 8,
  skills: ["React", "Node.js", "PostgreSQL", "TypeScript"],
  roles: ["Full stack", "Software engineering"],
  cities: ["Bengaluru"],
};

test("reads stated years", () => {
  assert.deepEqual(statedYears("0-2 years of experience in Java"), { min: 0, max: 2 });
  assert.deepEqual(statedYears("1 to 3 yrs experience"), { min: 1, max: 3 });
  assert.equal(statedYears("5+ years experience, with 1 year experience in Go")?.min, 5);
  assert.equal(statedYears("Our team has 15 years of experience"), null);
  assert.equal(statedYears("A 4 year degree"), null);
  assert.equal(statedYears("Freshers are welcome")?.min, 0);
  assert.deepEqual(statedYears("Additional Information\n5-7 Years\n\nAbout us"), { min: 5, max: 7 });
  assert.equal(statedYears("Contract length\n2 years\n"), null);
  assert.deepEqual(statedYears("Freshers and candidates with up to 3 years of experience"), { min: 0, max: 3 });
  assert.equal(statedYears("Up to 5 years experience, with at least 2 years in Go")?.min, 2);
  assert.deepEqual(statedYears("- 3-7 years in iOS security"), { min: 3, max: 7 });
  assert.equal(statedYears("At least ten (10) years of experience")?.min, 10);
  assert.equal(statedYears("• Three+ years of experience in research")?.min, 3);
  assert.equal(statedYears("Knows Node.js well (>3 years)")?.min, 3);
  assert.equal(statedYears("Senior Developer with 5+ yrs experince – .NET")?.min, 5);
  assert.equal(statedYears("Required Qualifications 4+ years MLOps")?.min, 4);
  assert.equal(statedYears("Has worked on distributed systems for 8+ years. Another is an ex-founder."), null);
  assert.equal(statedYears("A degree, or at least three years of work in a similar role"), null);
  assert.equal(statedYears("We have achieved:\n6+ Years of Experience"), null);
  assert.equal(statedYears("You must be 18+ years of age"), null);
});

test("keeps junior tech jobs and drops the rest", () => {
  assert.equal(facts({ description: "2+ years of experience" }).minYears, 2);
  assert.equal(facts().minYears, null, "unstated experience stays unknown, not zero");
  assert.equal(facts({ entryLevel: true }).minYears, 0);
  assert.equal(facts({ entryLevel: true, description: "2+ years of experience" }).minYears, 2, "the text beats the label");
  for (const over of [
    { description: "4+ years of experience" },
    { title: "Senior Software Engineer" },
    { title: "Senior Data Engineer", commitment: "Internship" },
    { title: "Technical Program Manager, Cloud" },
    { title: "Software Engineer II" },
    { title: "Software Engineer 3 - Atlas" },
    { title: "Sales Executive" },
    { title: "Enterprise Sales Specialist, Document AI" },
    { title: "Product Manager Gen AI" },
    { title: "Data Analyst - Finance" },
    { title: "Mechanical Engineer" },
    { title: "IIT Delhi - Software Engineering Intern" },
    { title: "ASC Coding Specialist" },
    { title: "Telugu Audio Transcription QA" },
    { title: "Engineering Manager" },
    { title: "Freshers Hiring", description: "International voice process" },
    { location: "London" },
    { location: "Indiana, USA" },
    { location: "Remote, US" },
  ]) {
    assert.equal(extract(raw(over)), null, JSON.stringify(over));
  }
});

test("finds roles, level and place", () => {
  assert.deepEqual(facts({ title: "Full Stack Developer" }).roles, ["Full stack"]);
  assert.deepEqual(facts({ title: "AI Engineer" }).roles, ["AI and ML"]);
  assert.deepEqual(facts({ title: "Graduate Engineer Trainee" }).roles, ["Software engineering"]);
  assert.equal(facts({ title: "Graduate Engineer Trainee" }).graduateProgram, true);
  assert.equal(facts({ title: "Software Developer, 2027 Leadership Development Program" }).minYears, 0);
  assert.deepEqual(facts({ title: "DataOps Engineer I" }).roles, ["Data"]);
  assert.deepEqual(facts({ title: "MLOps Engineer" }).roles, ["AI and ML"]);
  assert.equal(facts({ title: "Technical Support Engineer I/II" }).minYears, 0);
  assert.equal(facts({ title: "Entry Level Position", description: "Python and Linux" }).minYears, 0);
  assert.deepEqual(facts({ title: "NOC Analyst" }).roles, ["DevOps and cloud"]);
  assert.deepEqual(facts({ title: "Embedded Engineer" }).roles, ["Software engineering"]);
  assert.deepEqual(facts({ location: "Trichy; Madurai" }).cities, ["Madurai", "Tiruchirappalli"]);
  assert.equal(facts({ title: "SDE Intern" }).employment, "Internship");
  assert.equal(facts({ description: "Degree in CS or IT from a Tier-1 institute (IITs, NITs)" }).topCollegesOnly, true);
  assert.equal(facts({ description: "Work with top academic institutions. B.Tech from Tier-1 college / M.S or M.Tech is preferred" }).topCollegesOnly, false);
  assert.equal(facts({ title: "Internal Tools Developer" }).employment, "Full-time");
  assert.deepEqual(facts({ location: "Gurugram; Bangalore" }).cities, ["Bengaluru", "Delhi NCR"]);
  assert.equal(facts({ location: "Remote, Worldwide" }).workMode, "Remote");
});

test("reads eligibility rules", () => {
  assert.deepEqual(graduationYears("Open to 2026 and 2027 batch"), [2026, 2027]);
  assert.deepEqual(graduationYears("graduating between 2025 - 2027"), [2025, 2026, 2027]);
  assert.deepEqual(graduationYears("Founded in 2021"), []);
  const f = facts({ description: "B.Tech in CSE, IT or ECE. Minimum CGPA of 7.5. No active backlogs. Apply by 31 December 2026." });
  assert.deepEqual(f.branches, ["CSE", "IT", "ECE"]);
  assert.equal(f.minCgpa, 7.5);
  assert.equal(f.noBacklogs, true);
  assert.equal(f.deadline, "2026-12-31");
  assert.equal(facts({ description: "Apply by 31 December 2026", deadline: "2027-02-01" }).deadline, "2026-12-31", "the posting's own words win");
  assert.equal(facts({ deadline: "2027-02-01" }).deadline, "2027-02-01");
  assert.equal(facts({ description: "Salary ₹8–12 LPA" }).salary, "₹8–12 LPA");
  assert.equal(facts({ description: "GPA 3.5/4.0" }).minCgpa, null);
});

test("leaves out jobs that only sound technical", () => {
  const long = "You will work with the team every day. ".repeat(12);
  assert.equal(extract(raw({ title: "Quality Analyst", description: `${long} Join call calibration sessions.` })), null);
  assert.ok(extract(raw({ title: "Quality Analyst", description: `${long} Write test cases and report bugs.` })));
  assert.ok(extract(raw({ title: "Quality Analyst", description: "Cut short..." })), "a short text cannot rule a job out");
  for (const title of ["QA/QC Engineer", "Executive - SLP & Security", "Analyst - Residue Mobile Lab", "IN_RBIC_PLC & Industry automation engineer"]) {
    assert.equal(extract(raw({ title })), null, title);
  }
  const remote = { location: "Remote, APAC", workMode: "Remote" as const };
  assert.equal(extract(raw({ ...remote, title: "Software Engineer (Japan, Singapore)" })), null);
  assert.ok(extract(raw({ ...remote, title: "Software Engineer (APAC)" })));
});

test("splits required and preferred skills", () => {
  const f = facts({ description: "Requirements\n• React and SQL\n\nNice to have\n• AWS\n• React\n" });
  assert.deepEqual(f.skills, ["SQL", "React"]);
  assert.deepEqual(f.preferredSkills, ["AWS"]);
  assert.deepEqual(skillsIn("JavaScript"), ["JavaScript"]);
  assert.deepEqual(skillsIn("react to change, go to market"), []);
});

test("decodes double-escaped HTML", () => {
  assert.equal(htmlToText("&lt;p&gt;0&amp;ndash;2 years&lt;/p&gt;"), "0–2 years");
});

test("gives one of three verdicts", () => {
  const verdict = (description: string, title?: string) =>
    eligibility(facts({ description, ...(title && { title }) }), me).verdict;
  assert.equal(verdict("0-1 years experience. 2027 batch. B.Tech ECE or CSE."), "Eligible");
  assert.equal(verdict("0-1 years experience. 2025 batch only."), "Not eligible");
  assert.equal(verdict("3+ years of experience"), "Not eligible");
  assert.equal(verdict("1+ years of experience"), "Unknown", "within the stretch range");
  assert.equal(verdict("B.Tech in Computer Science"), "Unknown", "branch not listed is not a no");
  assert.equal(verdict("A great team"), "Unknown");
  assert.equal(verdict("0 years experience. CGPA of 8.5 required"), "Not eligible");
});

test("filters by last date and orders by likeness to the resume", () => {
  const job = (id: number, days: number | null, closeness: number | null) =>
    ({ ...facts(), id, closeness, score: 50, verdict: "Eligible", postedAt: null, firstSeenAt: new Date(), provider: "lever",
      deadline: days === null ? null : today(new Date(Date.now() + days * 864e5)) }) as unknown as JobItem;
  const jobs = [job(1, null, 0.5), job(2, 0, 0.7), job(3, 7, null), job(4, 8, 0.6)];
  const ids = (params: Record<string, string>) => applyFilters(jobs, parseFilters({ sort: "resume", ...params }), 2027).shown.map((j) => j.id);
  assert.deepEqual(ids({}), [2, 4, 1, 3]);
  assert.deepEqual(ids({ closing: "soon" }), [2, 3]);
  assert.deepEqual(ids({ closing: "later" }), [4]);
  assert.deepEqual(ids({ closing: "unknown" }), [1]);
  assert.deepEqual(ids({ closing: "nonsense" }).length, 4);
});

test("scores better fits higher and explains gaps", () => {
  const now = new Date("2026-12-21T00:00:00Z");
  const at = { postedAt: new Date("2026-12-20T00:00:00Z"), firstSeenAt: now };
  const good = match({ ...facts({ title: "Full Stack Developer", description: "0-1 years experience. React, Node.js, SQL. 2027 batch" }), ...at, closeness: 0.8 }, me, now);
  const poor = match({ ...facts({ title: "QA Engineer", location: "Pune", description: "3 years experience. Selenium, Java" }), ...at, closeness: 0.4 }, me, now);
  assert.ok(good.score >= 95, String(good.score));
  const thin = match({ ...facts({ title: "Full Stack Developer", description: "0-1 years experience. React. 2027 batch" }), ...at, closeness: 0.8 }, me, now);
  assert.ok(thin.score < good.score, "one matching skill is weaker evidence than several");
  assert.ok(poor.score < 40, String(poor.score));
  assert.deepEqual(poor.missing, ["Java", "Selenium"]);
});

const RESUME = `# Name
mail

## Skills
- **Languages:** C++, JavaScript, Python

## Projects
### Site | 2025
- Styled pages with CSS
- Built the API in Node.js
### Search | 2026
- Wrote Python workers
- Stored vectors in ChromaDB

## Experience
### Intern | 2025
- Used React`;

test("tailoring reorders the resume without adding or losing a line", () => {
  const job = { skills: ["Python", "Vector databases", "ChromaDB"], preferredSkills: [] };
  const out = tailor(RESUME, job);
  assert.ok(out.indexOf("### Search") < out.indexOf("### Site"));
  assert.match(out, /Languages:\*\* Python, C\+\+, JavaScript/);
  const words = (s: string) => s.split(/[\s,]+/).filter(Boolean).sort();
  assert.deepEqual(words(out), words(RESUME));
});

test("coverage separates honest additions from real gaps", () => {
  const c = coverage(RESUME, { skills: ["React", "PostgreSQL", "AWS"], preferredSkills: [] }, me.skills);
  assert.deepEqual(c, { named: ["React"], addable: ["PostgreSQL"], gaps: ["AWS"] });
});

test("one resume serves every job that puts the same project first", () => {
  const resume = "# Me\n## Projects\n### Shop\n- React, CSS\n### Search\n- Python, SQL\n## Skills\n- Python, React";
  assert.equal(needsOwnResume(resume, { skills: ["React"], preferredSkills: [] }), false);
  assert.equal(needsOwnResume(resume, { skills: [], preferredSkills: [] }), false);
  assert.equal(needsOwnResume(resume, { skills: ["Python", "SQL"], preferredSkills: [] }), true);
  assert.equal(versionOf(resume), versionOf(`${resume}`));
  assert.notEqual(versionOf(resume), versionOf(`${resume}.`));
});

test("a batch is read from the final year, a title and a list of branches", () => {
  const winter = new Date("2026-12-20");
  assert.deepEqual(graduationYears("Final-year students or 2025/2026 graduates may apply", winter), [2025, 2026, 2027]);
  assert.deepEqual(graduationYears("Open to final year students", new Date("2027-02-01")), [2027]);
  assert.deepEqual(graduationYears("Internships and final-year projects count", winter), []);
  assert.deepEqual(graduationYears("Fortune ranked us in 2025", winter), []);
  const facts = readFacts({ externalId: "1", title: "Software Engineer Freshers 2026/27", company: "A", location: "Pune", url: "https://a.example", description: "2027 batch, ECE or CSE", postedAt: null });
  assert.deepEqual(facts.gradYears, [2026, 2027]);
  assert.deepEqual(facts.branches.toSorted(), ["CSE", "ECE"]);
});
