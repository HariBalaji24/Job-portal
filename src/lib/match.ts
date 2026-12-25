import { yearsLabel } from "./format.ts";
import type { Evidence, Facts, Profile } from "./types.ts";

export type Verdict = "Eligible" | "Not eligible" | "Unknown";
/** One rule, with the sentences from the posting that state it. No quotes means the posting says nothing. */
export type Check = { label: string; asks: string; have: string; verdict: Verdict; quotes: string[] };

/** What you found out yourself, for example by asking the company. */
export const ANSWERS = ["yes", "no"] as const;
export type Answer = (typeof ANSWERS)[number];

/** Lists leave the quotes out, because they are long. */
type Asks = Omit<Facts, "evidence"> & { evidence?: Evidence; myAnswer?: Answer | null };
export type MatchJob = Asks & { postedAt: Date | null; firstSeenAt: Date; closeness: number | null };

export type Eligibility = {
  verdict: Verdict;
  /** Asks for a little more experience than you have, and nothing else rules you out. */
  stretch: boolean;
  checks: Check[];
  /** Rules that many postings have and this one leaves out. */
  unstated: string[];
};

function experienceCheck(job: Asks, me: Profile): Omit<Check, "label" | "have" | "quotes"> & { from: (keyof Evidence)[] } {
  const fresher = me.years < 1;
  if (job.minYears !== null) {
    const asks = yearsLabel(job.minYears, job.maxYears);
    if (job.minYears <= me.years) return { asks, verdict: "Eligible", from: ["years"] };
    if (fresher && job.openToFreshers) return { asks: `${asks}, yet open to freshers`, verdict: "Unknown", from: ["years", "freshers"] };
    return { asks, verdict: "Not eligible", from: ["years"] };
  }
  if (fresher && job.openToFreshers) return { asks: job.employment === "Internship" ? "An internship, open without experience" : "Freshers can apply", verdict: "Eligible", from: ["freshers"] };
  if (fresher && (job.level === "Senior" || job.level === "Experienced")) {
    const asks = job.level === "Senior" ? "A senior person" : "An experienced person, years not given";
    // "Junior" in the title against "experienced" in the text: only the company can say.
    return { asks, verdict: job.entryLabel && job.level === "Experienced" ? "Unknown" : "Not eligible", from: ["level"] };
  }
  if (job.preferredYears !== null) {
    const enough = job.preferredYears <= me.years;
    return { asks: `${yearsLabel(job.preferredYears, null)} preferred, not required`, verdict: enough ? "Eligible" : "Unknown", from: ["preferredYears"] };
  }
  if (job.level === "Some experience") return { asks: "Real experience, years not given", verdict: fresher ? "Unknown" : "Eligible", from: ["level"] };
  if (job.level === "Junior") return { asks: "A junior person, years not given", verdict: "Unknown", from: ["level"] };
  return { asks: job.entryLabel ? "Not stated. Only the title or label says junior" : "Not stated", verdict: "Unknown", from: [] };
}

/** Checks what the description states. A title alone never makes a job "Eligible". */
export function eligibility(job: Asks, me: Profile): Eligibility {
  const quotes = (...keys: (keyof Evidence)[]) => [...new Set(keys.flatMap((key) => job.evidence?.[key] ?? []))];
  const { from, ...experience } = experienceCheck(job, me);
  const checks: Check[] = [
    {
      label: "Experience",
      ...experience,
      have: me.years === 0 ? "Fresher" : yearsLabel(me.years, me.years).replace(/ to .*/, ""),
      quotes: quotes(...from),
    },
  ];

  if (job.gradYears.length) {
    checks.push({
      label: "Graduation year",
      asks: job.gradYears.join(", "),
      have: me.gradYear ? String(me.gradYear) : "Not set",
      verdict: !me.gradYear ? "Unknown" : job.gradYears.includes(me.gradYear) ? "Eligible" : "Not eligible",
      quotes: quotes("gradYears"),
    });
  }
  if (job.branches.length) {
    const listed = job.branches.includes(me.branch);
    checks.push({
      label: "Branch",
      asks: job.branches.join(", ") + (job.branchesOnly ? " only" : job.openToRelatedBranches ? " or a related field" : ""),
      have: me.branch || "Not set",
      // A list without your branch is often not exhaustive, so only the word "only" makes it a no.
      verdict: !me.branch ? "Unknown" : listed || job.openToRelatedBranches ? "Eligible" : job.branchesOnly ? "Not eligible" : "Unknown",
      quotes: quotes("branches"),
    });
  }
  if (job.minCgpa !== null) {
    checks.push({
      label: "CGPA",
      asks: `${job.minCgpa} or above`,
      have: me.cgpa === null ? "Not set" : String(me.cgpa),
      verdict: me.cgpa === null ? "Unknown" : me.cgpa >= job.minCgpa ? "Eligible" : "Not eligible",
      quotes: quotes("cgpa"),
    });
  }
  if (job.noBacklogs) {
    checks.push({
      label: "Backlogs",
      asks: "None",
      have: me.activeBacklogs === null ? "Not set" : String(me.activeBacklogs),
      verdict: me.activeBacklogs === null ? "Unknown" : me.activeBacklogs === 0 ? "Eligible" : "Not eligible",
      quotes: quotes("backlogs"),
    });
  }
  if (job.topCollegesOnly) {
    // Colleges have no official tiers, so only you can answer this one.
    checks.push({ label: "College", asks: "A top-tier college", have: "Check yours", verdict: "Unknown", quotes: quotes("college") });
  }
  if (job.higherDegree) {
    checks.push({ label: "Degree", asks: "A master's degree or a PhD", have: "A first degree", verdict: "Not eligible", quotes: quotes("degree") });
  }
  // Final exams end in May.
  if (job.finishedDegree && me.gradYear && new Date() < new Date(me.gradYear, 5)) {
    checks.push({ label: "Finished degree", asks: "A degree you already have", have: `Graduating in ${me.gradYear}`, verdict: "Unknown", quotes: quotes("finished") });
  }
  if (job.onlyIn) {
    checks.push({ label: "Country", asks: `People in ${job.onlyIn}`, have: "India", verdict: "Not eligible", quotes: quotes("country") });
  }
  if (job.joinsNow) {
    checks.push({ label: "Joining", asks: "Immediately", have: "Check yours", verdict: "Unknown", quotes: quotes("joining") });
  }

  const failed = checks.filter((c) => c.verdict === "Not eligible");
  const stated = failed.length ? "Not eligible" : checks.some((c) => c.verdict === "Unknown") ? "Unknown" : "Eligible";
  return {
    verdict: job.myAnswer ? (job.myAnswer === "yes" ? "Eligible" : "Not eligible") : stated,
    stretch: !job.myAnswer && failed.length === 1 && failed[0].label === "Experience" && job.minYears !== null && job.minYears <= me.stretchYears,
    checks,
    unstated: [...(job.gradYears.length ? [] : ["graduation year"]), ...(job.branches.length || job.openToRelatedBranches ? [] : ["branch"])],
  };
}

export const WEIGHTS = { skills: 20, resume: 15, experience: 25, role: 15, location: 10, education: 10, freshness: 5 };

export type Match = {
  score: number;
  parts: { label: string; points: number; of: number }[];
  have: string[];
  missing: string[];
  missingPreferred: string[];
};

// Knowing one side of these pairs covers a posting that names the other.
const COVERS: Record<string, string[]> = {
  SQL: ["PostgreSQL", "MySQL"],
  JavaScript: ["TypeScript", "React", "Node.js"],
  "Vector databases": ["ChromaDB"],
  LLMs: ["RAG"],
  "CI/CD": ["GitHub Actions"],
  "Node.js": ["Express.js", "NestJS"],
};

/** Your skills that answer the one asked for: the same one, and any that include it. */
export const answersTo = (skill: string, mine: string[]) => [skill, ...(COVERS[skill] ?? [])].filter((s) => mine.includes(s));
export const hasSkill = (skill: string, mine: string[]) => answersTo(skill, mine).length > 0;

export function match(job: MatchJob, me: Profile, now = new Date()): Match {
  const have = job.skills.filter((s) => hasSkill(s, me.skills));
  const missing = job.skills.filter((s) => !hasSkill(s, me.skills));
  const missingPreferred = job.preferredSkills.filter((s) => !hasSkill(s, me.skills));

  // Half marks where the posting gives nothing to compare. The extra half in
  // one keeps "1 of 1 skills" below "8 of 8", since it says far less.
  const skills = (have.length + 0.5) / (job.skills.length + 1);
  // Real postings run from about 0.45 for network support to 0.75 for the
  // closest jobs, so that range is spread over the points.
  const resume = job.closeness === null ? 0.5 : Math.min(1, Math.max(0, (job.closeness - 0.45) / 0.3));
  const { checks } = eligibility(job, me);
  // Proof counts most. Words like "junior" in a title are worth more than silence.
  const experience = job.myAnswer === "yes" ? 1 : { Eligible: 1, Unknown: job.entryLabel || job.openToFreshers ? 0.7 : job.level === "Some experience" ? 0.3 : 0.5, "Not eligible": 0 }[checks[0].verdict];
  const role = !me.roles.length ? 0.5 : job.roles.some((r) => me.roles.includes(r)) ? 1 : 0;
  const location =
    (job.workMode === "Remote" && me.openToRemote) || job.cities.some((c) => me.cities.includes(c))
      ? 1
      : job.cities.length === 0
        ? 0.5
        : 0.2;
  const education = checks.slice(1);
  const educationFit = education.length
    ? education.reduce((sum, c) => sum + { Eligible: 1, Unknown: 0.5, "Not eligible": 0 }[c.verdict], 0) / education.length
    : 0.5;
  const days = (now.getTime() - (job.postedAt ?? job.firstSeenAt).getTime()) / 864e5;
  const freshness = Math.max(0, 1 - Math.max(0, days - 1) / 45);

  const parts = [
    { label: "Skills", points: skills * WEIGHTS.skills, of: WEIGHTS.skills },
    { label: "Like your resume", points: resume * WEIGHTS.resume, of: WEIGHTS.resume },
    { label: "Experience", points: experience * WEIGHTS.experience, of: WEIGHTS.experience },
    { label: "Role", points: role * WEIGHTS.role, of: WEIGHTS.role },
    { label: "Location", points: location * WEIGHTS.location, of: WEIGHTS.location },
    { label: "Other rules", points: educationFit * WEIGHTS.education, of: WEIGHTS.education },
    { label: "Freshness", points: freshness * WEIGHTS.freshness, of: WEIGHTS.freshness },
  ].map((p) => ({ ...p, points: Math.round(p.points) }));

  return { score: parts.reduce((sum, p) => sum + p.points, 0), parts, have, missing, missingPreferred };
}
