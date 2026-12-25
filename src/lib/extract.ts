import { experienceIn, preferredSection, requirementsIn } from "./requirements.ts";
import { skillsIn } from "./skills.ts";
import type { Employment, Facts, RawJob, Role, WorkMode } from "./types.ts";

/** Postings that ask for more than this are not stored. */
const MAX_YEARS = 3;

const SENIOR =
  /^pr\b|\b(senior|sr|snr|staff|principal|lead|leader|manager|director|head|vp|vice president|architect|chief|experts?|avp|distinguished|fellow|mid[- ]level)\b|\b(ii|iii|iv|v)\b|\b(?:engineer|developer|sde|swe|analyst|scientist|mts|l)[ -]*[2-9]\b/i;
const INTERN = /\b(intern|interns|internship|internships|apprentice|apprenticeship)\b/i;
const GRADUATE =
  /\b(graduate|trainee|campus|new grad|university grad|early career|get|off[- ]?campus|development program(?:me)?)\b/i;
const ENTRY =
  /\b(fresher|freshers|junior|jr|associate|entry[- ]level)\b|\b(engineer|developer|analyst|sde|swe)[ -]*(i|1)\b/i;

// Titles that mention technology but are not technical jobs.
const NOT_TECH =
  /\b(hardware|sales|pre-?sales|account|marketing|recruit\w*|talent|hr|human resources|people|legal|counsel|finance|financial|accountant|accounting|audit\w*|tax|payroll|procurement|product management|product manager|product owner|product analyst|(?<!development )program|project|scrum|customer success|business development|partner\w*|content|copywriter|writer|editor|graphic|designer|teacher|tutor|trainer|instructor|civil|mechanical|electrical|chemical|structural|industrial|process engineer|service engineer|field engineer|facilities|hvac|warehouse|logistics|supply chain|driver|nurse|clinical|medical|operations associate|insights specialist|collections?|underwrit\w*|fraud|benefits? verification|ambassador|educator|coding specialist|medical cod\w+|transcri\w+|annotat\w+|softlines|hardlines|plc|qa\/qc|quality control|slp|loss prevention|mobile lab|growth (?:consultant|manager|associate)|compliance engineer)\b/i;

// "0 to 2 years in business development" is not a software job, whatever the title says.
const OTHER_WORK =
  /\bexperience in (?:[\w-]+ ){0,2}(?:sales|business development|recruit\w*|marketing|accounting|human resources|hvac|construction)\b|\bvoice (?:experience|process)\b/i;

// Call centres and building sites have quality jobs too. A software one says so.
const QUALITY = /\bquality\b|\bqa\b/i;
const SOFTWARE_TESTING = /\b(?:software|bugs?|test cases?|automation|regression)\b/i;

// A worldwide job can still name the one place or language it is for.
const ELSEWHERE = /\b(?:japan(?:ese)?|singapore|korean?|mandarin|german|french|spanish)\b/i;

const ROLE_RULES: [Role, RegExp][] = [
  ["Full stack", /\bfull[- ]?stack\b|\bmern\b|\bmean\b(?= )/i],
  ["Frontend", /\bfront[- ]?end\b|\bui (?:engineer|developer)\b|\b(?:react|angular|web)(?:\.?js)? developer\b/i],
  ["Backend", /\bback[- ]?end\b|\b(?:node(?:\.?js)?|java|python|golang|php|\.net) (?:engineer|developer)\b/i],
  ["AI and ML", /\b(?:ai|ml|mlops|a\.i\.|machine learning|deep learning|nlp|computer vision|genai|gen ai|llm|artificial intelligence|applied scientist|research engineer|prompt engineer)\b/i],
  ["Data", /\bdata(?:ops)?\b(?! entry)|\banalytics\b|\bbusiness intelligence\b|\bbi (?:developer|engineer|analyst)\b|\betl\b/i],
  ["DevOps and cloud", /\bdev(?:sec)?ops\b|\bsre\b|\bsite reliability\b|\bcloud\b|\bplatform engineer\b|\binfra(?:structure)?\b|\bsystems? (?:engineer|administrator)\b|\bnetwork engineer\b|\bnoc (?:engineer|analyst)\b/i],
  ["QA and testing", /\bqa\b|\bquality (?:assurance|engineer|analyst)\b|\btest(?:er|ing)?\b(?=.*\b(?:engineer|analyst|automation|developer)\b)|\b(?:engineer|developer)\b.*\btest\b|\btester\b|\bsdet\b|\bautomation (?:engineer|tester)\b/i],
  ["Security", /\bsecurity\b(?! guard| officer)|\bcyber\s?security\b|\bpenetration test\w*\b|\bsoc analyst\b/i],
  ["Mobile", /\bandroid\b|\bios\b|\bmobile\b|\bflutter\b|\breact native\b/i],
  ["Tech support", /\btechnical (?:support|services)\b|\bsupport engineer\b|\bit support\b|\bservice desk\b|\bapplication support\b/i],
];
const SOFTWARE =
  /\b(software|sde|swe|sdet|developer|programmer|coding|embedded|firmware|abap|member of technical staff|forward deployed|solutions? engineer|graduate engineer|engineer(?:ing)? (?:trainee|intern|graduate)|web development|full[- ]?stack)\b/i;

// These titles name no job, so the description has to show technical skills.
const NO_JOB_NAMED = /^(?:entry[- ]level position|freshers?(?: hiring| openings?)?|hiring freshers)$/i;

// Recruitment at one named institute is closed to everyone else.
const OTHER_CAMPUS = /\b(?:IIT|IIM|NIT|IIIT|IISc|BITS)\b/;

const CITIES: [string, RegExp][] = [
  ["Bengaluru", /\b(bengaluru|bangalore|blr)\b/i],
  ["Chennai", /\bchennai\b/i],
  ["Hyderabad", /\b(hyderabad|secunderabad)\b/i],
  ["Pune", /\bpune\b/i],
  ["Coimbatore", /\b(coimbatore|pollachi)\b/i],
  ["Madurai", /\bmadurai\b/i],
  ["Tiruchirappalli", /\b(tiruchirappalli|tiruchirapalli|trichy)\b/i],
  ["Mumbai", /\b(mumbai|thane)\b/i],
  ["Delhi NCR", /\b(delhi|gurgaon|gurugram|noida|ncr)\b/i],
  ["Kolkata", /\bkolkata\b/i],
  ["Ahmedabad", /\b(ahmedabad|gandhinagar|gift city)\b/i],
  ["Kochi", /\b(kochi|cochin)\b/i],
  ["Thiruvananthapuram", /\b(thiruvananthapuram|trivandrum)\b/i],
  ["Jaipur", /\bjaipur\b/i],
  ["Indore", /\bindore\b/i],
  ["Chandigarh", /\b(chandigarh|mohali)\b/i],
  ["Visakhapatnam", /\b(visakhapatnam|vizag)\b/i],
  ["Hosur", /\bhosur\b/i],
];
export const ALL_CITIES = CITIES.map(([name]) => name);
const WORLDWIDE = /\b(worldwide|anywhere|global|globally|apac|asia)\b/i;

export function htmlToText(html: string): string {
  const decode = (s: string) =>
    s
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&#x27;|&rsquo;|&#8217;/g, "'")
      .replace(/&nbsp;|&#160;/g, " ")
      .replace(/&ndash;|&#8211;/g, "–")
      .replace(/&mdash;|&#8212;/g, "—")
      .replace(/&bull;|&#8226;/g, "•")
      .replace(/&#(?:x([0-9a-f]{1,4})|(\d{1,5}));/gi, (_, hex, code) => String.fromCharCode(hex ? parseInt(hex, 16) : Number(code)))
      .replace(/&amp;/g, "&");
  // Greenhouse escapes its HTML once more, so decode, strip tags, decode.
  return decode(
    decode(html)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<li[^>]*>/gi, "\n• ")
      .replace(/<br\s*\/?>|<\/(?:p|div|h[1-6]|ul|ol|li|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function salaryOf(raw: RawJob): string | null {
  if (raw.salary?.trim()) return raw.salary.trim();
  // An amount can also be insurance cover or the price of a phone, so the text has to say that it is pay.
  const amounts = raw.description.matchAll(
    /(?:₹|\bINR\b|\bRs(?:\.|\b))\s*[\d,.]+(?:\s*(?:-|–|to)\s*(?:₹|INR|Rs\.?)?\s*[\d,.]+)?\s*(?:lpa|lakhs?(?: per annum)?|k|\/ ?month|per month|per annum|p\.a\.)?|\b\d+(?:\.\d+)?\s*(?:-|–|to)\s*\d+(?:\.\d+)?\s*LPA\b/gi,
  );
  for (const m of amounts) {
    const text = m[0].replace(/[\s,.]+$/, "");
    // Only the same sentence: "3x your salary. We chip in INR 35,000 for a desk" is no pay.
    const before = raw.description.slice(Math.max(0, m.index - 60), m.index).split(/[.!?]\s/).at(-1)!;
    const isPay = /lpa|month|annum|p\.a/i.test(text) || /\b(?:salary|stipend|compensation|ctc|pay|package|remuneration|budget(?=\s*:))\b/i.test(before);
    if (isPay && !/insur|\bcover/i.test(before) && /\d{2}|lpa|lakh/i.test(text)) return text;
  }
  return null;
}

function deadlineOf(text: string, postedAt: string | null): string | null {
  const m = text.match(
    /\b(?:apply (?:by|before)|last date(?: to apply)?|application deadline|applications? close[sd]?(?: on)?|deadline)\b[^\d\n]{0,25}?((?:\d{1,2}(?:st|nd|rd|th)?\s+[A-Z][a-z]{2,8}|[A-Z][a-z]{2,8}\s+\d{1,2}(?:st|nd|rd|th)?),?\s+20\d\d|20\d\d-\d\d-\d\d)/i,
  );
  if (!m) return null;
  const time = Date.parse(`${m[1].replace(/(\d)(?:st|nd|rd|th)/i, "$1")} UTC`);
  const iso = /^\d{4}-/.test(m[1]) ? Date.parse(m[1]) : time;
  if (Number.isNaN(iso) || (postedAt && iso < Date.parse(postedAt))) return null;
  return new Date(iso).toISOString().slice(0, 10);
}

function rolesOf(title: string): Role[] {
  const roles = ROLE_RULES.filter(([, re]) => re.test(title)).map(([role]) => role);
  if (roles.length === 0 && SOFTWARE.test(title)) roles.push("Software engineering");
  return roles;
}

/** Reads the facts from a posting, or returns null if it is not worth storing. */
export function extract(raw: RawJob): Facts | null {
  return isJuniorTech(raw) ? readFacts(raw) : null;
}

function isJuniorTech(raw: RawJob): boolean {
  const title = raw.title.trim().replaceAll("_", " ");
  if (NOT_TECH.test(title) || OTHER_CAMPUS.test(title)) return false;
  // Some lists cut the text short, so only a full posting can fail this.
  if (QUALITY.test(title) && raw.description.length > 400 && !SOFTWARE_TESTING.test(raw.description)) return false;
  // A list without descriptions lets it through, so that the provider reads the full job.
  const unnamed = NO_JOB_NAMED.test(title) && (!raw.description || skillsIn(raw.description).length > 1);
  if (!unnamed && rolesOf(title).length === 0) return false;

  const inIndia = citiesOf(raw).length > 0 || /\bindia\b/i.test(raw.location);
  if (!inIndia && !(isRemote(raw) && WORLDWIDE.test(raw.location) && !ELSEWHERE.test(title))) return false;

  // Companies sometimes label a senior job "internship", so the title decides,
  // unless the description itself says that no experience is fine.
  const { required, preferred } = experienceIn(raw.description);
  if (!INTERN.test(title) && SENIOR.test(title.replace(/\bI\s*\/\s*II\b/, "I")) && required?.min !== 0) return false;
  if (required && OTHER_WORK.test(required.quote)) return false;
  return isInternship(raw) || (required ?? preferred)?.min === undefined || (required ?? preferred)!.min <= MAX_YEARS;
}

const citiesOf = (raw: Pick<RawJob, "location">) => {
  const place = raw.location.replace(/ \(listed as .*\)$/, "");
  return CITIES.filter(([, re]) => re.test(place)).map(([name]) => name);
};

/**
 * Some boards file every job under the head office, while the text says "Location: Madurai / Hosur".
 * The text is about the job itself, so it wins, and both places stay readable.
 */
export function placed<T extends RawJob>(raw: T): T {
  if (isRemote(raw)) return raw;
  const listed = citiesOf(raw);
  for (const [, line] of raw.description.matchAll(/\blocation(?:\s*:|\s+[–-])\s*([^\n]{2,90})/gi)) {
    // Text without line breaks runs on into the next label, such as "Mumbai / Hyderabad Role Type: Permanent".
    const place = line.split(/\s+(?:Role|Job|Type|Employment|Experience|Salary|CTC|Department|Duration|Education|Qualification|Company|Domain|Shift|Notice|About|Key)\b/)[0].replace(/\s*\([^)]*$/, "").trim();
    const cities = citiesOf({ location: place });
    if (cities.length === 0) continue;
    return cities.join() === listed.join() ? raw : { ...raw, location: raw.location.trim() ? `${place} (listed as ${raw.location})` : place };
  }
  return raw;
}

const isRemote = (raw: RawJob) => raw.workMode === "Remote" || /\bremote\b/i.test(raw.location);
const isInternship = (raw: RawJob) => INTERN.test(raw.title) || INTERN.test(raw.commitment ?? "");

/** Reads the facts from any posting, including one you add by hand. */
export function readFacts(raw: RawJob): Facts {
  const title = raw.title.trim();
  const roles = rolesOf(title);
  if (roles.length === 0) roles.push("Software engineering");
  const cities = citiesOf(raw);
  const remote = isRemote(raw);
  const internship = isInternship(raw);
  const graduateProgram = GRADUATE.test(title);
  const asks = requirementsIn(raw.description, internship, raw.postedAt ? new Date(raw.postedAt) : undefined, title);
  const employment: Employment = internship
    ? "Internship"
    : /\b(contract|contractor|freelance|temporary)\b/i.test(`${title} ${raw.commitment ?? ""}`)
      ? "Contract"
      : "Full-time";
  const workMode: WorkMode | null =
    raw.workMode ?? (remote ? "Remote" : /\bhybrid\b/i.test(`${raw.location} ${raw.description}`) ? "Hybrid" : null);

  const optional = preferredSection(raw.description);
  const required = skillsIn(`${title}\n${optional ? raw.description.replace(optional, "\n") : raw.description}`);

  return {
    roles,
    employment,
    workMode,
    cities,
    graduateProgram,
    minYears: asks.required?.min ?? null,
    maxYears: asks.required?.max ?? null,
    preferredYears: asks.preferred?.min ?? null,
    openToFreshers: asks.freshers !== undefined,
    entryLabel: internship || graduateProgram || raw.entryLevel === true || ENTRY.test(title),
    level: asks.level?.level ?? null,
    skills: required,
    preferredSkills: skillsIn(optional).filter((s) => !required.includes(s)),
    gradYears: asks.batch.years,
    branches: asks.branch.branches,
    openToRelatedBranches: asks.branch.related,
    branchesOnly: asks.branch.only,
    minCgpa: asks.cgpa?.value ?? null,
    noBacklogs: asks.backlogs !== undefined,
    topCollegesOnly: asks.college !== undefined,
    higherDegree: asks.degree !== undefined,
    finishedDegree: asks.finished !== undefined,
    // A job in an Indian city is open to people in India, whatever the small print says.
    onlyIn: remote && cities.length === 0 ? (asks.country?.country ?? null) : null,
    joinsNow: asks.joining !== undefined,
    evidence: asks.evidence,
    salary: salaryOf(raw),
    deadline: deadlineOf(raw.description, raw.postedAt) ?? raw.deadline ?? null,
  };
}
