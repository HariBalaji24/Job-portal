import type { Category, Job, RawJob } from "./types.ts";

const MAX_YEARS = 3;

const SENIOR =
  /\b(senior|sr|staff|principal|lead|manager|director|head|vp|vice president|architect|chief|expert|avp)\b|\b(ii|iii|iv|v)\b/i;
// "Account manager" style titles are often entry level, so they are allowed
// through when the posting itself states 0 to 3 years.
const SOFT_SENIOR = /\b(product|account|project|program|community|social media|content|marketing|customer success) manager\b/i;
const INTERN = /\b(intern|interns|internship|internships|apprentice|apprenticeship)\b/i;
const ENTRY =
  /\b(fresher|freshers|graduate|trainee|junior|jr|associate|entry[- ]level|campus|new grad|university grad)\b|\b(engineer|developer|analyst|sde|swe)[ -]*(i|1)\b/i;

const CITIES: [string, RegExp][] = [
  ["Bengaluru", /\b(bengaluru|bangalore)\b/i],
  ["Hyderabad", /\bhyderabad\b/i],
  ["Chennai", /\bchennai\b/i],
  ["Pune", /\bpune\b/i],
  ["Mumbai", /\b(mumbai|thane)\b/i],
  ["Delhi NCR", /\b(delhi|gurgaon|gurugram|noida|ncr)\b/i],
  ["Kolkata", /\bkolkata\b/i],
  ["Ahmedabad", /\bahmedabad\b/i],
  ["Kochi", /\b(kochi|cochin)\b/i],
  ["Coimbatore", /\bcoimbatore\b/i],
  ["Jaipur", /\bjaipur\b/i],
  ["Indore", /\bindore\b/i],
];

const CATEGORY_RULES: [Category, RegExp][] = [
  ["Data and AI", /\b(data|machine learning|ml|ai|analytics|scientist|nlp|business intelligence|bi)\b/i],
  ["Design", /\b(design|designer|ux|ui|graphic|illustrator|motion|video editor)\b/i],
  ["Software", /\b(software|engineer|engineering|developer|sde|swe|devops|frontend|backend|full[- ]?stack|qa|tester|android|ios|security|cloud|sre)\b/i],
  ["Product", /\b(product|program|project)\b/i],
  ["Marketing and sales", /\b(marketing|sales|content|seo|social|brand|growth|account|business development|bdr|sdr|community|customer|support)\b/i],
];

const SKILLS: [string, RegExp][] = [
  ["JavaScript", /\bjavascript\b/i],
  ["TypeScript", /\btypescript\b/i],
  ["React", /\breact(\.?js)?\b/i],
  ["Next.js", /\bnext\.?js\b/i],
  ["Node.js", /\bnode(\.?js)?\b/i],
  ["Python", /\bpython\b/i],
  ["Java", /\bjava\b/i],
  ["C++", /\bc\+\+/i],
  ["Go", /\bgolang\b|\bGo\b(?=[,/)]| or | and )/],
  ["SQL", /\b(sql|mysql|postgres(ql)?)\b/i],
  ["MongoDB", /\bmongo(db)?\b/i],
  ["AWS", /\baws\b/i],
  ["Docker", /\bdocker\b/i],
  ["Kubernetes", /\b(kubernetes|k8s)\b/i],
  ["Machine learning", /\bmachine learning\b/i],
  ["Excel", /\bexcel\b(?! (in|at)\b)/i],
  ["Power BI", /\bpower ?bi\b/i],
  ["Figma", /\bfigma\b/i],
  ["HTML and CSS", /\b(html5?|css3?)\b/i],
  ["Git", /\bgit\b/i],
  ["Linux", /\blinux\b/i],
  ["SEO", /\bseo\b/i],
];

export const ALL_SKILLS = SKILLS.map(([name]) => name);

export function htmlToText(html: string): string {
  const decode = (s: string) =>
    s
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&rsquo;|&#8217;/g, "'")
      .replace(/&nbsp;|&#160;/g, " ")
      .replace(/&ndash;|&#8211;/g, "–")
      .replace(/&amp;/g, "&");
  // Greenhouse escapes its HTML once more, so decode, strip tags, decode.
  return decode(decode(html).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/** Fewest years of experience the posting asks for, or null if not stated. */
export function statedYears(text: string): number | null {
  const pattern =
    /(\d{1,2})(?:\.\d)?\s*(?:\+|plus)?\s*(?:(?:-|–|—|to)\s*\d{1,2}(?:\.\d)?\s*\+?\s*)?(?:years?|yrs?)\b/gi;
  let strictest: number | null = null;
  for (const m of text.matchAll(pattern)) {
    const around = text.slice(Math.max(0, m.index - 50), m.index + m[0].length + 70);
    if (!/experience|\bexp\b|hands-on|minimum|at least/i.test(around)) continue;
    // "Our team has 20 years of experience" describes the company.
    if (/\b(our|we have|over the (last|past)|founded|combined)\b/i.test(text.slice(Math.max(0, m.index - 35), m.index))) continue;
    const years = Number(m[1]);
    if (years > 20) continue;
    strictest = Math.max(strictest ?? 0, years);
  }
  return strictest;
}

function categoryOf(title: string): Category {
  return CATEGORY_RULES.find(([, re]) => re.test(title))?.[0] ?? "Business";
}

/** Returns a Job if it is in India and open to 0 to 3 years, else null. */
export function classify(raw: RawJob): Job | null {
  const cities = CITIES.filter(([, re]) => re.test(raw.location)).map(([name]) => name);
  if (cities.length === 0 && !/\bindia\b/i.test(raw.location)) return null;

  const internship = INTERN.test(raw.title) || INTERN.test(raw.commitment ?? "");
  const stated = internship ? null : statedYears(raw.description);

  if (!internship) {
    const softSenior = SOFT_SENIOR.test(raw.title) && stated !== null;
    const titleWithoutSoft = softSenior ? raw.title.replace(SOFT_SENIOR, "") : raw.title;
    if (SENIOR.test(titleWithoutSoft)) return null;
    if (stated === null && !ENTRY.test(raw.title)) return null;
    if (stated !== null && stated > MAX_YEARS) return null;
  }

  const text = `${raw.title} ${raw.description}`;
  return {
    id: raw.id,
    title: raw.title.trim(),
    company: raw.company,
    url: raw.url,
    cities,
    remote: raw.remote || /\bremote\b/i.test(raw.location),
    internship,
    minYears: stated ?? 0,
    yearsStated: stated !== null,
    category: categoryOf(raw.title),
    skills: SKILLS.filter(([, re]) => re.test(text)).map(([name]) => name),
    postedAt: raw.postedAt,
  };
}
