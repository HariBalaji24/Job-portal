import type { Facts, Profile } from "./types.ts";

export type Verdict = "Eligible" | "Not eligible" | "Unknown";
export type Check = { label: string; asks: string; have: string; verdict: Verdict };

export type MatchJob = Facts & { postedAt: Date | null; firstSeenAt: Date; closeness: number | null };

/** Checks only what the posting states. Skills never make a job "Not eligible". */
export function eligibility(job: Facts, me: Profile): { verdict: Verdict; checks: Check[] } {
  const checks: Check[] = [];

  if (job.minYears !== null) {
    const asks =
      job.minYears === 0 && !job.maxYears
        ? "No experience needed"
        : job.maxYears
          ? `${job.minYears} to ${job.maxYears} years`
          : `${job.minYears}+ ${job.minYears === 1 ? "year" : "years"}`;
    checks.push({
      label: "Experience",
      asks,
      have: me.years === 0 ? "Fresher" : `${me.years} ${me.years === 1 ? "year" : "years"}`,
      verdict: job.minYears <= me.years ? "Eligible" : job.minYears <= me.stretchYears ? "Unknown" : "Not eligible",
    });
  }
  if (job.gradYears.length) {
    checks.push({
      label: "Graduation year",
      asks: job.gradYears.join(", "),
      have: me.gradYear ? String(me.gradYear) : "Not set",
      verdict: !me.gradYear ? "Unknown" : job.gradYears.includes(me.gradYear) ? "Eligible" : "Not eligible",
    });
  }
  if (job.branches.length) {
    const listed = job.branches.includes(me.branch);
    checks.push({
      label: "Branch",
      asks: job.branches.join(", ") + (job.openToRelatedBranches ? " or a related field" : ""),
      have: me.branch || "Not set",
      // A list without your branch is often not exhaustive, so it is never a hard no.
      verdict: me.branch && (listed || job.openToRelatedBranches) ? "Eligible" : "Unknown",
    });
  }
  if (job.minCgpa !== null) {
    checks.push({
      label: "CGPA",
      asks: `${job.minCgpa} or above`,
      have: me.cgpa === null ? "Not set" : String(me.cgpa),
      verdict: me.cgpa === null ? "Unknown" : me.cgpa >= job.minCgpa ? "Eligible" : "Not eligible",
    });
  }
  if (job.noBacklogs) {
    checks.push({
      label: "Backlogs",
      asks: "None",
      have: me.activeBacklogs === null ? "Not set" : String(me.activeBacklogs),
      verdict: me.activeBacklogs === null ? "Unknown" : me.activeBacklogs === 0 ? "Eligible" : "Not eligible",
    });
  }
  if (job.topCollegesOnly) {
    // Colleges have no official tiers, so only you can answer this one.
    checks.push({ label: "College", asks: "A top-tier college", have: "Check yours", verdict: "Unknown" });
  }

  const verdict = checks.some((c) => c.verdict === "Not eligible")
    ? "Not eligible"
    : checks.length === 0 || job.minYears === null || checks.some((c) => c.verdict === "Unknown")
      ? "Unknown"
      : "Eligible";
  return { verdict, checks };
}

export const WEIGHTS = { skills: 20, resume: 15, experience: 20, role: 15, location: 10, education: 10, freshness: 10 };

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

export function hasSkill(skill: string, mine: string[]) {
  return mine.includes(skill) || (COVERS[skill] ?? []).some((s) => mine.includes(s));
}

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
  const experience =
    job.minYears === null ? 0.5 : job.minYears <= me.years ? 1 : Math.max(0, 1 - (job.minYears - me.years) / 3);
  const role = !me.roles.length ? 0.5 : job.roles.some((r) => me.roles.includes(r)) ? 1 : 0;
  const location =
    (job.workMode === "Remote" && me.openToRemote) || job.cities.some((c) => me.cities.includes(c))
      ? 1
      : job.cities.length === 0
        ? 0.5
        : 0.2;
  const education = eligibility(job, me).checks.filter((c) => c.label !== "Experience");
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
    { label: "Education", points: educationFit * WEIGHTS.education, of: WEIGHTS.education },
    { label: "Freshness", points: freshness * WEIGHTS.freshness, of: WEIGHTS.freshness },
  ].map((p) => ({ ...p, points: Math.round(p.points) }));

  return { score: parts.reduce((sum, p) => sum + p.points, 0), parts, have, missing, missingPreferred };
}
