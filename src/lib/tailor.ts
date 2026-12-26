import { answersTo, hasSkill } from "./match.ts";
import { quoteAt } from "./requirements.ts";
import { skillAt, skillsIn } from "./skills.ts";

/**
 * Tailors a Markdown resume to one posting by reordering what is already
 * there. It never adds a word, so it cannot claim something untrue.
 *
 * Expected shape:
 *   # Name
 *   contact line
 *   ## Section
 *   ### Entry | dates
 *   - bullet
 */
type Entry = { head: string[]; bullets: string[] };
type Section = { title: string; intro: string[]; entries: Entry[]; bullets: string[] };

const isBullet = (line: string) => /^\s*[-*•]\s+/.test(line);

function parse(markdown: string) {
  const header: string[] = [];
  const sections: Section[] = [];
  for (const line of markdown.replace(/\r/g, "").split("\n")) {
    const section = sections.at(-1);
    if (/^##\s/.test(line)) sections.push({ title: line, intro: [], entries: [], bullets: [] });
    else if (!section) header.push(line);
    else if (/^###\s/.test(line)) section.entries.push({ head: [line], bullets: [] });
    else {
      const entry = section.entries.at(-1);
      if (isBullet(line)) (entry ?? section).bullets.push(line);
      else if (line.trim()) (entry?.head ?? section.intro).push(line);
    }
  }
  return { header, sections };
}

const relevance = (text: string, wanted: string[]) => skillsIn(text).filter((s) => wanted.includes(s)).length;

/** Stable sort, so equally relevant lines keep the order you wrote them in. */
const byRelevance = <T>(items: T[], text: (item: T) => string, wanted: string[]) =>
  items
    .map((item) => ({ item, score: relevance(text(item), wanted) }))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);

/** "- Languages: C++, Python" becomes "- Languages: Python, C++" for a Python job. */
function reorderInline(line: string, wanted: string[]) {
  const m = line.match(/^(\s*[-*•]\s+(?:\*\*)?[^:]+:(?:\*\*)?\s*)(.+)$/);
  if (!m || /\([^)]*,/.test(m[2])) return line;
  return m[1] + byRelevance(m[2].split(/,\s*/), (s) => s, wanted).join(", ");
}

export function tailor(resume: string, job: { skills: string[]; preferredSkills: string[] }) {
  const wanted = [...job.skills, ...job.preferredSkills];
  const { header, sections } = parse(resume);
  const out = [...header];
  for (const s of sections) {
    const isSkills = /skill/i.test(s.title);
    // Jobs stay in date order. Only projects are reordered as whole entries.
    const isProjects = /project/i.test(s.title);
    const entries = isProjects
      ? byRelevance(s.entries, (e) => [...e.head, ...e.bullets].join(" "), wanted)
      : s.entries;
    out.push(s.title, ...s.intro);
    out.push(...byRelevance(s.bullets, (b) => b, wanted).map((b) => (isSkills ? reorderInline(b, wanted) : b)));
    for (const e of entries) out.push(...e.head, ...byRelevance(e.bullets, (b) => b, wanted));
    out.push("");
  }
  return out.join("\n").trim();
}

/** The heading of each project, in the order the resume has them. */
export const projects = (resume: string) =>
  parse(resume).sections.filter((s) => /project/i.test(s.title)).flatMap((s) => s.entries.map((e) => e.head[0]));

/** True when a job calls for another project first. Otherwise your usual resume does the same work. */
export const needsOwnResume = (resume: string, job: { skills: string[]; preferredSkills: string[] }) =>
  projects(resume).join("\n") !== projects(tailor(resume, job)).join("\n");

/** Changes when the resume does, so a device can tell if its saved PDF is old. */
export const versionOf = (resume: string) =>
  [...resume].reduce((hash, char) => (Math.imul(hash, 31) + char.codePointAt(0)!) | 0, 0).toString(36);

type Wanted = { skills: string[]; preferredSkills: string[] };

/** Which of the posting's skills the resume names, and which it leaves out. */
export function coverage(resume: string, job: Wanted, mySkills: string[]) {
  const wanted = [...job.skills, ...job.preferredSkills];
  const inResume = skillsIn(resume);
  const absent = wanted.filter((s) => !hasSkill(s, inResume));
  return {
    named: wanted.filter((s) => hasSkill(s, inResume)),
    // You have these, so naming them is honest.
    addable: absent.filter((s) => hasSkill(s, mySkills)),
    gaps: absent.filter((s) => !hasSkill(s, mySkills)),
  };
}

export type SkillProof = {
  skill: string;
  preferred: boolean;
  /** The sentence of the posting that names it. */
  asked: string | null;
  /** The skill of yours that answers it. */
  mine: string | null;
  /** The projects and jobs on your resume that show it. */
  shownIn: string[];
  inResume: boolean;
};

const namesAny = (text: string, skills: string[]) => skills.some((s) => skillAt(text, s));

/** For each skill in the posting: who asks, and what on your resume shows it. */
export function skillProof(resume: string, job: Wanted & { title: string; description: string }, mySkills: string[]): SkillProof[] {
  const inResume = skillsIn(resume);
  const entries = parse(resume).sections.flatMap((s) => s.entries);
  const text = `${job.title}\n${job.description}`;
  return [...job.skills.map((skill) => ({ skill, preferred: false })), ...job.preferredSkills.map((skill) => ({ skill, preferred: true }))].map((s) => {
    const at = skillAt(text, s.skill);
    const answers = answersTo(s.skill, [...mySkills, ...inResume]);
    return {
      ...s,
      asked: at && quoteAt(text, at.index, at.length),
      mine: answers[0] ?? null,
      shownIn: entries
        .filter((e) => namesAny([...e.head, ...e.bullets].join("\n"), answers))
        // "### FitNow: Full-Stack Fitness Platform | dates" becomes "FitNow".
        .map((e) => e.head[0].replace(/^###\s*/, "").split(/ \| |: /)[0]),
      inResume: hasSkill(s.skill, inResume),
    };
  });
}

export type Suitability = { level: "Strong" | "Fair" | "Weak" | "Cannot tell"; named: number; asked: number };

/** How much of what the job must have is on your resume. It says nothing about whether you may apply. */
export function suitability(resume: string, job: { skills: string[] }): Suitability {
  const inResume = skillsIn(resume);
  const asked = job.skills.length;
  const named = job.skills.filter((s) => hasSkill(s, inResume)).length;
  const share = named / asked;
  // One or two named skills are too few to judge a resume by.
  const level = asked < 3 ? "Cannot tell" : share >= 0.6 ? "Strong" : share >= 0.35 ? "Fair" : "Weak";
  return { level, named, asked };
}

/** For pasting into Claude, which can rewrite the wording at no extra cost. */
export function claudePrompt(resume: string, job: { title: string; companyName: string; description: string }) {
  return `Tailor my resume for the job below.

Rules:
- Use only facts that are in my resume. Do not invent skills, numbers, employers or dates.
- Reword bullets to use the posting's terms where they truthfully describe what I did.
- Put the most relevant projects and bullets first. Keep it to one page.
- Return the full resume in the same Markdown format, then list the requirements I do not meet.

JOB: ${job.title} at ${job.companyName}
${job.description.slice(0, 8000)}

MY RESUME:
${resume}`;
}
