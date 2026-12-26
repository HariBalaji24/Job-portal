import { projects, tailor } from "./tailor.ts";
import type { Profile } from "./types.ts";

/** The longest note LinkedIn takes with an invitation from a free account. */
export const NOTE_LIMIT = 200;

/** The address a posting asks you to send your resume to. Other addresses in it are for complaints or special needs. */
const APPLY_TO = /\b(?:resume|cv|portfolio|application)\b[^.\n]{0,80}?\bto:?\s+([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/i;

type HrJob = { title: string; companyName: string; description: string; skills: string[]; preferredSkills: string[]; application: { resume: string | null } | null };

/** Everything a message to HR may say. The numbers are your own sentences from Profile, so none is made up. */
export function hrFacts(job: HrJob, me: Profile, question: string) {
  const resume = job.application?.resume ?? tailor(me.resume, job);
  // "### Shop: Online Store | 2026" becomes ["Shop", "Online Store"].
  const built = projects(resume).map((head) => head.replace(/^###\s*/, "").split(" | ")[0].split(/: (.+)/));
  const rank = (line: string) => {
    const at = built.findIndex(([name]) => line.includes(name));
    return at < 0 ? built.length : at;
  };
  return {
    title: job.title,
    company: job.companyName,
    me: me.name,
    study: me.branch && me.gradYear ? (me.gradYear < new Date().getFullYear() ? `I graduated in ${me.branch} in ${me.gradYear}.` : `I study ${me.branch} and graduate in ${me.gradYear}.`) : "",
    projects: built.slice(0, 2).map(([name, about]) => ({ name, about })),
    // The project that fits this job best is quoted first.
    results: me.results.split("\n").map((line) => line.trim()).filter(Boolean).sort((a, b) => rank(a) - rank(b)).slice(0, 3),
    code: /\bgithub\.com\/[\w-]+/i.exec(resume)?.[0] ?? null,
    question,
    to: APPLY_TO.exec(job.description)?.[1] ?? null,
  };
}

export function hrMessages(f: ReturnType<typeof hrFacts>, theirName: string) {
  const who = theirName.trim();
  const built = f.projects.map((p) => (p.about ? `${p.name} (${p.about})` : p.name)).join(" and ");
  const write = (resume: string) =>
    [
      who ? `Hello ${who},` : "Hello,",
      `I would like to apply for ${f.title} at ${f.company}. ${f.study}`.trim(),
      [built && `I built ${built}.${f.results.length ? " In numbers:" : ""}`, ...f.results.map((line) => `• ${line}`)].filter(Boolean).join("\n"),
      [`${f.question} ${resume}`, f.code && `My code: ${f.code}`].filter(Boolean).join("\n"),
      `Thank you,\n${f.me}`.trim(),
    ]
      .filter(Boolean)
      .join("\n\n");

  const start = `${who ? `Hi ${who}` : "Hi"}, I'm applying for ${f.title.split(/ [-–|(]/)[0]} at ${f.company}.`;
  const end = " May I ask you one question?";
  // A result is cut at its first comma, and left out when it still does not fit.
  const result = f.results
    .map((line) => ` ${f.projects.some((p) => line.startsWith(p.name)) ? "My project " : ""}${line.split(/, |\.$/)[0]}.`)
    .find((line) => start.length + line.length + end.length <= NOTE_LIMIT);

  return {
    note: `${start}${result ?? ""}${end}`.slice(0, NOTE_LIMIT),
    message: write("May I send you my resume?"),
    mail: f.to && `mailto:${f.to}?subject=${encodeURIComponent(`Application for ${f.title}`)}&body=${encodeURIComponent(write("My resume is attached.").replaceAll("\n", "\r\n"))}`,
  };
}
