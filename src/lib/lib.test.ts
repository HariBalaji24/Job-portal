import assert from "node:assert/strict";
import { test } from "node:test";
import { questionFor } from "./ask.ts";
import { extract, htmlToText, placed, readFacts } from "./extract.ts";
import { applyFilters, parseFilters } from "./filters.ts";
import { today, listedAs } from "./format.ts";
import { fromShare } from "./by-hand.ts";
import { hrFacts, hrMessages, NOTE_LIMIT } from "./hr.ts";
import { eligibility, match } from "./match.ts";
import type { JobItem } from "./open-jobs.ts";
import { MORE_PORTALS, searchesFor } from "./portals.ts";
import { experienceIn, graduationYears } from "./requirements.ts";
import { skillsIn } from "./skills.ts";
import { coverage, needsOwnResume, skillProof, suitability, tailor, versionOf } from "./tailor.ts";
import { EMPTY_PROFILE, ROLES, type Profile, type RawJob } from "./types.ts";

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
const required = (text: string) => {
  const found = experienceIn(text).required;
  return found && { min: found.min, max: found.max };
};
const batches = (text: string, posted?: Date) => graduationYears(text, posted ?? new Date("2026-12-20")).years;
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
  assert.deepEqual(required("0-2 years of experience in Java"), { min: 0, max: 2 });
  assert.deepEqual(required("1 to 3 yrs experience"), { min: 1, max: 3 });
  assert.equal(required("5+ years experience, with 1 year experience in Go")?.min, 5);
  assert.equal(required("Our team has 15 years of experience"), null);
  assert.equal(required("A 4 year degree"), null);
  assert.deepEqual(required("Additional Information\n5-7 Years\n\nAbout us"), { min: 5, max: 7 });
  assert.equal(required("Contract length\n2 years\n"), null);
  assert.deepEqual(required("Freshers and candidates with up to 3 years of experience"), { min: 0, max: 3 });
  assert.equal(required("Up to 5 years experience, with at least 2 years in Go")?.min, 2);
  assert.deepEqual(required("- 3-7 years in iOS security"), { min: 3, max: 7 });
  assert.equal(required("At least ten (10) years of experience")?.min, 10);
  assert.equal(required("• Three+ years of experience in research")?.min, 3);
  assert.equal(required("Knows Node.js well (>3 years)")?.min, 3);
  assert.equal(required("Senior Developer with 5+ yrs experince – .NET")?.min, 5);
  assert.equal(required("Required Qualifications 4+ years MLOps")?.min, 4);
  assert.equal(required("Has worked on distributed systems for 8+ years. Another is an ex-founder."), null);
  assert.equal(required("A degree, or at least three years of work in a similar role"), null);
  assert.equal(required("We have achieved:\n6+ Years of Experience"), null);
  assert.equal(required("You must be 18+ years of age"), null);
});

test("keeps junior tech jobs and drops the rest", () => {
  assert.equal(facts({ description: "2+ years of experience" }).minYears, 2);
  assert.equal(facts().minYears, null, "unstated experience stays unknown, not zero");
  assert.equal(facts({ entryLevel: true }).minYears, null, "a label is not proof");
  assert.equal(facts({ entryLevel: true }).entryLabel, true);
  assert.equal(facts({ entryLevel: true, description: "2+ years of experience" }).minYears, 2);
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
  assert.equal(facts({ title: "Software Developer, 2027 Leadership Development Program" }).entryLabel, true);
  assert.deepEqual(facts({ title: "DataOps Engineer I" }).roles, ["Data"]);
  assert.deepEqual(facts({ title: "MLOps Engineer" }).roles, ["AI and ML"]);
  assert.equal(facts({ title: "Technical Support Engineer I/II" }).entryLabel, true);
  assert.equal(facts({ title: "Entry Level Position", description: "Python and Linux" }).entryLabel, true);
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
  assert.deepEqual(batches("Open to 2026 and 2027 batch"), [2026, 2027]);
  assert.deepEqual(batches("graduating between 2025 - 2027"), [2025, 2026, 2027]);
  assert.deepEqual(batches("Founded in 2021"), []);
  const f = facts({ description: "B.Tech in CSE, IT or ECE. Minimum CGPA of 7.5. No active backlogs. Apply by 31 December 2026." });
  assert.deepEqual(f.branches, ["CSE", "IT", "ECE"]);
  assert.equal(f.minCgpa, 7.5);
  assert.equal(f.noBacklogs, true);
  assert.equal(f.deadline, "2026-12-31");
  assert.equal(facts({ description: "Apply by 31 December 2026", deadline: "2027-02-01" }).deadline, "2026-12-31", "the posting's own words win");
  assert.equal(facts({ deadline: "2027-02-01" }).deadline, "2027-02-01");
  assert.equal(facts({ description: "Salary ₹8–12 LPA" }).salary, "₹8–12 LPA");
  assert.equal(facts({ description: "Budget: ₹50,000 (fixed)" }).salary, "₹50,000");
  // Real sentences whose amounts are not pay.
  for (const text of ["Medical insurance coverage up to ₹5 Lakhs", "Health cover of INR 10 lakh per annum", "It has to work on a ₹10k phone", "A yearly learning budget of INR 35,000", "Worth 3x your annual salary. We chip in INR 35,000 for a desk", "Interfaces such as UART/RS232"]) {
    assert.equal(facts({ description: text }).salary, null, text);
  }
  assert.equal(facts({ description: "Insurance coverage up to ₹5 Lakhs for you and your parents.\n\nBenefits and more about the team.\n\nStipend: ₹15,000 per month" }).salary, "₹15,000 per month");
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
  assert.equal(verdict("1+ years of experience"), "Not eligible");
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

/** What the app says about one description, in one line. */
const judge = (over: Partial<RawJob>) => {
  const found = eligibility(facts(over), me);
  return { verdict: found.verdict, stretch: found.stretch, unstated: found.unstated, checks: Object.fromEntries(found.checks.map((c) => [c.label, c])) };
};

test("experience: required, preferred, a range and not stated are four different things", () => {
  assert.deepEqual(experienceIn("2 years of experience, preferably in Java").preferred, null);
  assert.equal(required("2 years of experience, preferably in Java")?.min, 2);
  for (const wish of ["Ideally 2 years of experience", "2 years of experience preferred", "Requirements\n• Java\n\nNice to have\n• 2 years of experience in Go\n"]) {
    assert.equal(required(wish), null, wish);
    assert.equal(experienceIn(wish).preferred?.min, 2, wish);
  }
  assert.deepEqual(required("(1-3) years of experience"), { min: 1, max: 3 });
  assert.deepEqual(required("6 months of experience"), { min: 0.5, max: null });

  const must = judge({ description: "You need 2+ years of professional experience in Java." });
  assert.equal(must.verdict, "Not eligible");
  assert.equal(must.stretch, true, "2 years is within reach, and nothing else fails");
  assert.deepEqual(must.checks.Experience.quotes, ["You need 2+ years of professional experience in Java"]);
  assert.equal(judge({ description: "You need 3+ years of experience." }).stretch, false);

  const wish = judge({ description: "Ideally 2 years of experience in Java." });
  assert.equal(wish.verdict, "Unknown", "a wish does not rule you out");
  assert.match(wish.checks.Experience.quotes[0], /Ideally/);

  const both = judge({ description: "1 to 3 years of experience. Freshers are welcome to apply." });
  assert.equal(both.verdict, "Unknown", "the posting contradicts itself");
  assert.equal(both.checks.Experience.quotes.length, 2);

  const silent = judge({ description: "We build payment software with Java." });
  assert.equal(silent.verdict, "Unknown");
  assert.deepEqual(silent.checks.Experience.quotes, []);
  assert.deepEqual(silent.unstated, ["graduation year", "branch"]);
});

test("a title or a label never makes a job eligible", () => {
  for (const title of ["Junior Software Engineer", "Software Engineer - Fresher", "Graduate Engineer Trainee", "Software Engineer I"]) {
    const found = judge({ title, description: "We build payment software with Java." });
    assert.equal(found.verdict, "Unknown", title);
    assert.deepEqual(found.checks.Experience.quotes, [], title);
  }
  const proven = judge({ description: "Freshers can apply. We build payment software." });
  assert.equal(proven.verdict, "Eligible");
  assert.deepEqual(proven.checks.Experience.quotes, ["Freshers can apply"]);
});

test("senior people wanted in the text beats a plain title", () => {
  const found = judge({ description: "We are looking for a senior engineer to lead the team." });
  assert.equal(found.verdict, "Not eligible");
  assert.match(found.checks.Experience.quotes[0], /senior engineer/);
});

test("batch, branch and country rules carry the words that state them", () => {
  const fits = judge({ description: "Freshers can apply. Only 2027 graduates. B.E/B.Tech in ECE, CSE or IT." });
  assert.equal(fits.verdict, "Eligible");
  assert.match(fits.checks["Graduation year"].quotes[0], /2027 graduates/);
  assert.match(fits.checks.Branch.quotes[0], /ECE/);
  assert.equal(judge({ description: "Freshers can apply. Only 2026 graduates." }).verdict, "Not eligible");
  assert.equal(judge({ description: "Freshers can apply. Only 2027 graduates. B.Tech in CSE or IT." }).checks.Branch.verdict, "Unknown");
  assert.equal(judge({ description: "Freshers can apply. B.Tech in CSE or IT only." }).checks.Branch.verdict, "Not eligible");
  assert.equal(judge({ description: "Freshers can apply. B.Tech in CSE or a related field." }).checks.Branch.verdict, "Eligible");

  for (const [description, tooHigh] of [
    ["A master's or PhD in the field. Current PhD students are welcome.", true],
    ["Freshers can apply. PhD in Computer Science is required.", true],
    ["Freshers can apply. Bachelor's or Master's in Computer Science.", false],
    ["Freshers can apply. B.E, B.Tech, M.Tech or MCA.", false],
    ["Freshers can apply. Our founder was a computer science Ph.D.", false],
  ] as const) assert.equal(judge({ description }).checks.Degree?.verdict === "Not eligible", tooHigh, description);
  assert.equal(judge({ description: "We build software. Current PhD students are welcome." }).verdict, "Unknown");

  const abroad = judge({ location: "Remote, Worldwide", workMode: "Remote", description: "Freshers can apply. You must be authorized to work in the United States." });
  assert.equal(abroad.verdict, "Not eligible");
  assert.match(abroad.checks.Country.quotes[0], /United States/);
});

test("work that is not software is left out, whatever the title says", () => {
  assert.equal(extract(raw({ title: "Software Engineer", description: "2 years of experience in sales or business development." })), null);
  assert.equal(extract(raw({ title: "Growth Associate" })), null);
});

test("jobs over your level come last, and other rules can be asked for alone", () => {
  const job = (id: number, description: string, score: number) => {
    const f = facts({ description });
    const { verdict, stretch } = eligibility(f, me);
    return { ...f, id, score, verdict, stretch, closeness: null, postedAt: null, firstSeenAt: new Date(), provider: "lever", deadline: null } as unknown as JobItem;
  };
  const jobs = [job(1, "2 years of experience", 99), job(2, "Freshers can apply", 40), job(3, "We build software", 60), job(4, "8+ days of leave. Only 2025 graduates.", 90)];
  const ids = (fit: string) => applyFilters(jobs, parseFilters({ fit }), 2027).shown.map((j) => j.id);
  assert.deepEqual(ids(""), [3, 2, 1]);
  assert.deepEqual(ids("eligible"), [2]);
  assert.deepEqual(ids("unknown"), [3]);
  assert.deepEqual(ids("all"), [3, 2, 1, 4]);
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
  assert.deepEqual(batches("Final-year students or 2025/2026 graduates may apply", winter), [2025, 2026, 2027]);
  assert.deepEqual(batches("Open to final year students", new Date("2027-02-01")), [2027]);
  assert.deepEqual(batches("Internships and final-year projects count", winter), []);
  assert.deepEqual(batches("Fortune ranked us in 2025", winter), []);
  const facts = readFacts({ externalId: "1", title: "Software Engineer Freshers 2026/27", company: "A", location: "Pune", url: "https://a.example", description: "2027 batch, ECE or CSE", postedAt: null });
  assert.deepEqual(facts.gradYears, [2026, 2027]);
  assert.equal(facts.evidence.gradYears, "Software Engineer Freshers 2026/27", "the quote is the title as it was posted");

  const strict = extract(raw({ title: "AI Engineer - Freshers (Computer Science or AI Only)", description: "Freshers can apply. Bachelor's degree in Computer Science or a related field." }))!;
  assert.deepEqual([strict.branches, strict.openToRelatedBranches, strict.branchesOnly], [["CSE"], false, false], "a strict title makes the branch something to check");
  assert.equal(strict.evidence.branches, "AI Engineer - Freshers (Computer Science or AI Only)");
  assert.equal(extract(raw({ title: "Hardware Intern - Robotics & AI" })), null);
  assert.deepEqual(facts.branches.toSorted(), ["CSE", "ECE"]);
});

test("every skill shows who asks for it and what on the resume proves it", () => {
  const job = { title: "Developer", description: "You know Python well.\nWe use AWS and vector databases.\nC++ helps.", skills: ["Python", "AWS", "Vector databases"], preferredSkills: ["C++"] };
  const [python, aws, vectors, cpp] = skillProof(RESUME, job, ["Python", "ChromaDB", "C++"]);
  assert.deepEqual(python, { skill: "Python", preferred: false, asked: "You know Python well", mine: "Python", shownIn: ["Search"], inResume: true });
  assert.equal(aws.mine, null);
  assert.deepEqual(aws.shownIn, []);
  assert.equal(vectors.mine, "ChromaDB", "a vector database you used answers the general ask");
  assert.deepEqual(vectors.shownIn, ["Search"]);
  assert.equal(cpp.preferred, true);
  assert.deepEqual([cpp.inResume, cpp.shownIn], [true, []], "listed, but no project shows it");
});

test("resume suitability needs enough skills to judge by", () => {
  const level = (...skills: string[]) => suitability(RESUME, { skills }).level;
  assert.equal(level("Python", "JavaScript", "React"), "Strong");
  assert.equal(level("Python", "JavaScript", "AWS", "Kafka"), "Fair");
  assert.equal(level("Python", "AWS", "Kafka", "Go"), "Weak");
  assert.equal(level("Python", "JavaScript"), "Cannot tell");
  assert.equal(level(), "Cannot tell");
});

test("proof that freshers fit comes in many forms", () => {
  for (const description of [
    "Bachelor's degree (completed or in progress) in computer science",
    "You don't need years of enterprise deployment experience",
    "We evaluate demonstrated ability rather than years of experience, degrees or titles",
    "We want an innovative Software Developer (frontend)fresherto join our team",
  ]) {
    const { Experience } = judge({ description }).checks;
    assert.equal(Experience.verdict, "Eligible", description);
    assert.equal(Experience.quotes.length, 1, description);
  }
  assert.equal(judge({ description: "You need years of experience in Java" }).verdict, "Unknown");
});

test("a level the company set counts only where it proves something", () => {
  const level = (label: string, text = "Build things.") => judge({ description: `Job level: ${label}.\n\n${text}` });
  assert.equal(level("Mid-Senior Level").verdict, "Not eligible");
  assert.deepEqual(level("Mid-Senior Level").checks.Experience.quotes, ["Job level: Mid-Senior Level"]);
  // Most jobs with these labels still ask for years, so neither is a yes or a no.
  assert.equal(level("Experienced").verdict, "Not eligible");
  assert.equal(level("Entry level").verdict, "Unknown");
  assert.equal(level("Associate").verdict, "Unknown");
  assert.equal(level("Mid-Senior Level", "Freshers can apply.").verdict, "Eligible", "the text beats the label");
  assert.equal(judge({ title: "Data Specialist", description: "Lead Data Engineer\n\nPrimary skills" }).verdict, "Not eligible");
  assert.equal(judge({ title: "Data Specialist", description: "Lead data projects.\n\nPrimary skills" }).verdict, "Unknown");
});

test("reads branches from the bullets under a degree", () => {
  const f = facts({ description: "• A Bachelor's degree (B.E. or B.Tech) in:\n• Computer Science\n\n• Electronics & Telecommunications\n\n• Strong basics" });
  assert.deepEqual([f.branches, f.evidence.branches], [["CSE", "ECE"], "Computer Science"]);
  assert.deepEqual(facts({ description: "A degree in any field\n• Electronics shops are our customers" }).branches, []);
});

test("a degree that has to be finished is something a student must check", () => {
  const student = { ...me, gradYear: new Date().getFullYear() + 1 };
  const check = (description: string, who = student) => eligibility(facts({ description }), who).checks.find((c) => c.label === "Finished degree");
  assert.equal(check("• Recently completed a Bachelor's degree (B.E. or B.Tech.) in ECE")?.verdict, "Unknown");
  assert.equal(check("Graduated within the last 6 months")?.quotes[0], "Graduated within the last 6 months");
  assert.equal(check("Currently pursuing or recently completed a degree in ECE"), undefined);
  assert.equal(check("We recently completed our Series B"), undefined);
  assert.equal(check("Recently completed a degree in ECE", { ...me, gradYear: 2020 }), undefined, "you have yours");
});

test("your own answer settles a job, and the question asks only what is open", () => {
  const f = facts({ description: "B.Tech in Computer Science" });
  const open = eligibility(f, me);
  assert.equal(open.verdict, "Unknown");
  assert.equal(eligibility({ ...f, myAnswer: "yes" }, me).verdict, "Eligible");
  assert.equal(eligibility({ ...f, myAnswer: "no" }, me).verdict, "Not eligible");
  const ask = (description: string, salary: string | null = null) => {
    const { checks, unstated } = eligibility(facts({ description }), me);
    return questionFor({ title: "Developer", companyName: "Acme", salary, employment: "Full-time" }, me, checks, unstated).split("\n").slice(1, -1);
  };
  assert.deepEqual(ask("B.Tech in Computer Science"), ["1. Can a fresher without work experience apply?", "2. Can 2027 graduates apply?", "3. Is the ECE branch accepted?", "4. What is the pay?"]);
  assert.deepEqual(ask("2027 batch, ECE or CSE", "INR 4 LPA"), ["1. Can a fresher without work experience apply?"]);
});

test("an internship for immediate joiners is not called Eligible", () => {
  const f = facts({ title: "Full Stack Developer Intern", description: "Students are welcome.\n• Joining: Immediate joiners only.\n• Location: In-office, Bengaluru." });
  const { verdict, checks, unstated } = eligibility(f, me);
  assert.equal(verdict, "Unknown");
  assert.deepEqual(checks.find((c) => c.label === "Joining")?.quotes, ["Joining: Immediate joiners only"]);
  assert.match(questionFor({ title: "Intern", companyName: "Acme", salary: null, employment: f.employment }, me, checks, unstated), /can I do it during my final year\?/);
  assert.equal(eligibility(facts({ title: "Full Stack Developer Intern", description: "Students are welcome." }), me).verdict, "Eligible");
});

test("the place in the text wins over the one the board files it under", () => {
  const at = (location: string, description: string) => {
    const moved = placed(raw({ location, description }));
    return [moved.location, extract(moved)?.cities.join()];
  };
  assert.deepEqual(at("Chennai, India", "Experience: 0–1 Year\nLocation: Madurai / Hosur\nAbout the Job"), ["Madurai / Hosur (listed as Chennai, India)", "Madurai,Hosur"]);
  assert.deepEqual(at("Mumbai, Maharashtra", "Location: Mumbai / Hyderabad Role Type: Permanent Our Pune office"), ["Mumbai / Hyderabad (listed as Mumbai, Maharashtra)", "Hyderabad,Mumbai"]);
  assert.equal(listedAs("Madurai / Hosur (listed as Chennai, India)"), "Chennai, India");
  assert.equal(listedAs("Chennai (Work from office)"), null);
  assert.deepEqual(at("Head Office, India", "Location: Chennai"), ["Chennai (listed as Head Office, India)", "Chennai"]);
  assert.deepEqual(at("", "Location: Bengaluru"), ["Bengaluru", "Bengaluru"]);
  // Nothing to correct.
  for (const text of ["Location: Bangalore", "Location: this role is hybrid", "Accommodation based on location-based rules. Our Pune office", "We have offices in Pune"]) {
    assert.deepEqual(at("Bengaluru, India", text), ["Bengaluru, India", "Bengaluru"], text);
  }
  assert.equal(at("Remote, India", "Location: Pune")[0], "Remote, India");
});

test("a message to HR quotes your own results and fits LinkedIn", () => {
  const you: Profile = {
    ...me,
    name: "Me",
    gradYear: 2100,
    resume: "# Me\ngithub.com/some-one | India\n## Projects\n### Shop: Online Store | 2026\nReact\n- Built it\n### Finder: Code Search | 2026\nPython\n- Built it",
    results: "I solved 99+ puzzles.\nShop loads in 1.2 seconds, down from 4.\n\nFinder is right for 86% of questions, on 66 questions.",
  };
  const job = { title: "Python Intern - Backend (Remote)", companyName: "Acme", description: "Contact help@acme.com for special needs. Send your resume and portfolio link to hr@acme.co.", skills: ["Python"], preferredSkills: [], application: null };
  const f = hrFacts(job, you, "Can 2100 graduates apply?");
  assert.deepEqual(f.results.map((r) => r.split(" ")[0]), ["Finder", "Shop", "I"], "the project that fits the job comes first");
  const { note, message, mail } = hrMessages(f, " Priya ");
  assert.equal(note, "Hi Priya, I'm applying for Python Intern at Acme. My project Finder is right for 86% of questions. May I ask you one question?");
  assert.equal(
    message,
    "Hello Priya,\n\nI would like to apply for Python Intern - Backend (Remote) at Acme. I study ECE and graduate in 2100.\n\nI built Finder (Code Search) and Shop (Online Store). In numbers:\n• Finder is right for 86% of questions, on 66 questions.\n• Shop loads in 1.2 seconds, down from 4.\n• I solved 99+ puzzles.\n\nCan 2100 graduates apply? May I send you my resume?\nMy code: github.com/some-one\n\nThank you,\nMe",
  );
  assert.ok(mail?.startsWith("mailto:hr@acme.co?subject=Application%20for%20Python"));
  assert.match(decodeURIComponent(mail ?? ""), /My resume is attached\./);

  // Nothing is invented, and only an address that wants resumes is used.
  const bare = hrMessages(hrFacts({ ...job, title: "Engineer ".repeat(20), description: "Report fraud to hr@acme.co" }, { ...you, results: "", gradYear: 2020 }, "Is it open?"), "");
  assert.doesNotMatch(bare.message, /In numbers|undefined|null|\[/);
  assert.match(bare.message, /^Hello,[\s\S]*I graduated in ECE in 2020\./);
  assert.equal(bare.mail, null);
  assert.ok(bare.note.length <= NOTE_LIMIT);
});

test("opens the right search on each portal", () => {
  const urls = (...args: Parameters<typeof searchesFor>) => searchesFor(...args).map((p) => p.url);
  // Each of these pages exists in a web search.
  const known = [
    "https://www.naukri.com/fresher-software-developer-jobs-in-chennai",
    "https://internshala.com/internships/software-development-internship-in-chennai/",
    "https://internshala.com/fresher-jobs/software-development-jobs-in-chennai/",
    "https://www.foundit.in/search/fresher-software-developer-jobs-in-chennai",
  ];
  for (const url of known) assert.ok(urls("Software engineering", "Chennai").includes(url), url);
  assert.ok(urls("Data", "Hyderabad").includes("https://www.foundit.in/search/fresher-data-analyst-jobs-in-hyderabad-secunderabad"));
  assert.ok(urls("Data", null).includes("https://internshala.com/internships/data-science-internship/"));
  for (const role of ROLES) for (const url of urls(role, "Pune")) assert.doesNotMatch(url, /undefined|null|\s/);
  for (const [, url] of MORE_PORTALS) assert.equal(new URL(url).protocol, "https:");
});

test("fills the form from what a phone shares", () => {
  const share = (over: Parameters<typeof fromShare>[0]) => {
    const { title, company, link } = fromShare(over)!;
    return [title, company, link];
  };
  const link = "https://www.linkedin.com/jobs/view/4123";
  assert.deepEqual(share({ text: `Check out this job at Acme: ${link}` }), ["", "", link], "the title is not in there");
  assert.deepEqual(share({ title: "Software Engineer at Acme Labs", text: link }), ["Software Engineer", "Acme Labs", link]);
  assert.deepEqual(share({ title: "Data Intern at Acme in Chennai | Internshala", url: link }), ["Data Intern", "Acme", link]);
  const page = "https://internshala.com/internship/detail/work-from-home-web-scraping-internship-at-smollan-india1786527587";
  assert.deepEqual(share({ text: `Look at this ${page}` }), ["Web Scraping Internship", "Smollan India", page]);
  assert.equal(fromShare({}), null);
  assert.equal(fromShare({ text: `${link}\n${"We need Java. ".repeat(20)}` })!.description?.startsWith("We need Java."), true);
});
