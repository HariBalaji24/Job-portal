import { skillsIn } from "./skills.ts";
import type { Employment, Facts, RawJob, Role, WorkMode } from "./types.ts";

/** Postings that ask for more than this are not stored. */
const MAX_YEARS = 3;

const SENIOR =
  /^pr\b|\b(senior|sr|snr|staff|principal|lead|leader|manager|director|head|vp|vice president|architect|chief|expert|avp|distinguished|fellow|mid[- ]level)\b|\b(ii|iii|iv|v)\b|\b(?:engineer|developer|sde|swe|analyst|scientist|mts|l)[ -]*[2-9]\b/i;
const INTERN = /\b(intern|interns|internship|internships|apprentice|apprenticeship)\b/i;
const GRADUATE =
  /\b(graduate|trainee|campus|new grad|university grad|early career|get|off[- ]?campus|development program(?:me)?)\b/i;
const ENTRY =
  /\b(fresher|freshers|junior|jr|associate|entry[- ]level)\b|\b(engineer|developer|analyst|sde|swe)[ -]*(i|1)\b/i;

// Titles that mention technology but are not technical jobs.
const NOT_TECH =
  /\b(sales|pre-?sales|account|marketing|recruit\w*|talent|hr|human resources|people|legal|counsel|finance|financial|accountant|accounting|audit\w*|tax|payroll|procurement|product management|product manager|product owner|product analyst|(?<!development )program|project|scrum|customer success|business development|partner\w*|content|copywriter|writer|editor|graphic|designer|teacher|tutor|trainer|instructor|civil|mechanical|electrical|chemical|structural|industrial|process engineer|service engineer|field engineer|facilities|hvac|warehouse|logistics|supply chain|driver|nurse|clinical|medical|operations associate|insights specialist|collections?|underwrit\w*|fraud|benefits? verification|ambassador|educator|coding specialist|medical cod\w+|transcri\w+|annotat\w+|softlines|hardlines|plc|qa\/qc|quality control|slp|loss prevention|mobile lab)\b/i;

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
];
export const ALL_CITIES = CITIES.map(([name]) => name);
const WORLDWIDE = /\b(worldwide|anywhere|global|globally|apac|asia)\b/i;

const BRANCHES: [string, RegExp][] = [
  ["CSE", /\bcomputer (?:science|engineering)\b|\bCSE\b|\bCS\b(?=[,/ ])/],
  ["IT", /\binformation technology\b|\bIT\b(?=\s*[,/)]| or )/],
  ["ECE", /\belectronics\b|\bECE\b|\bE&C\b/],
  ["EEE", /\belectrical (?:engineering|and electronics)\b|\bEEE\b/],
  ["Mechanical", /\bmechanical engineering\b/i],
];
export const BRANCH_NAMES = BRANCHES.map(([name]) => name);

const TOP_COLLEGES =
  /\bfrom (?:an? |the )?(?:tier[- ]?(?:1|one|i)|premier|top)\b[^.\n]{0,40}\b(?:college|institut|universit)\w*(?![^\n]{0,60}\bprefer)/i;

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

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** Years of experience the posting asks for. The strictest statement wins. */
export function statedYears(text: string): { min: number; max: number | null } | null {
  const pattern =
    /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)(?:\.\d)?\)?\s*(?:\+|plus|or more)?\s*(?:(?:-|–|—|to)\s*(\d{1,2})(?:\.\d)?\s*\+?\s*)?(?:years?|yrs?|yoe)\b(?!\s*(?:old|of age))/gi;
  let found: { min: number; max: number | null } | null = null;
  for (const m of text.matchAll(pattern)) {
    const before = text.slice(Math.max(0, m.index - 50), m.index);
    const around = before + text.slice(m.index, m.index + m[0].length + 70);
    // Some postings put a bare "3-7 Years" on its own line.
    const lineStart = text.lastIndexOf("\n", m.index - 1) + 1;
    const [line] = text.slice(lineStart).split("\n", 1);
    const bounded = /\+|plus|or more|\d\D+\d/i.test(m[0]) || /[>≥]\s*$/.test(before);
    const alone = bounded && !/\w/.test(line.replace(m[0], ""));
    // "3-7 years in iOS security" never says "experience".
    const asks =
      bounded &&
      (!/\w/.test(text.slice(lineStart, m.index)) ||
        /[>≥]\s*$|\bqualifications?\W*$/i.test(before) ||
        /^['’]?\s*(?:in|of|as|\w+ing)\b/i.test(text.slice(m.index + m[0].length)));
    if (!alone && !asks && !/\bexperie?n\w*|\bexp\b|\byoe\b|hands-on|minimum|at least/i.test(around)) continue;
    // "A degree or 3 years of work" gives a choice.
    if (/[a-z,)] or (?:at least |equivalent )?$/i.test(before)) continue;
    // "Our team has 20 years of experience" describes the company.
    if (/\b(our|we have|over the (?:last|past)|founded|combined|preferred)\b/i.test(before.slice(-35))) continue;
    const years = Number(m[1]) || NUMBERS.indexOf(m[1].toLowerCase()) + 1;
    if (years > 20) continue;
    // "Up to 3 years" is a ceiling, so a fresher qualifies.
    const upTo = /\b(?:up ?to|less than|under|max(?:imum)?(?: of)?)\s*$/i.test(before);
    const min = upTo ? 0 : years;
    if (!found || min > found.min) found = { min, max: upTo ? years : m[2] ? Number(m[2]) : null };
  }
  if (!found && /\b(freshers? (?:can|may|are|welcome|only)|no (?:prior |work )*experience (?:is )?(?:required|needed|necessary))/i.test(text)) {
    return { min: 0, max: null };
  }
  return found;
}

export function graduationYears(text: string, posted = new Date()): number[] {
  const years = new Set<number>();
  // The final year ends in summer, so in December 2026 it means the 2027 batch.
  if (/\bfinal[- ]years?\b(?!\s*(?:projects?|results?))/i.test(text)) years.add(posted.getFullYear() + (posted.getMonth() >= 5 ? 1 : 0));
  const cue = /\b(batch(?:es)?|graduat\w*|pass(?:ing|ed)?[- ]?out|class of|pass(?:ing)? year|year of passing)\b/gi;
  for (const m of text.matchAll(cue)) {
    const near = text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 50);
    const range = near.match(/\b(20[23]\d)\s*(?:-|–|to)\s*(20[23]\d)\b/);
    if (range) for (let y = Number(range[1]); y <= Number(range[2]); y++) years.add(y);
    for (const y of near.matchAll(/\b20[23]\d\b/g)) years.add(Number(y[0]));
  }
  return [...years].sort();
}

function branchesOf(text: string) {
  const branches = new Set<string>();
  let related = false;
  const degree = /\b(b\.?\s?tech|b\.?e\.?(?=[ ,/(])|bachelor\w*|degree|m\.?tech|branch(?:es)?|stream|20[23]\d batch)\b/gi;
  for (const m of text.matchAll(degree)) {
    const near = text.slice(Math.max(0, m.index - 60), m.index + 180);
    for (const [name, re] of BRANCHES) if (re.test(near)) branches.add(name);
    if (/\b(?:related|equivalent|similar|relevant|technical|quantitative|any)\s+(?:\w+\s+){0,2}(?:field|discipline|degree|branch|stream|subject|area)|\bany (?:engineering|graduate|branch)|\ball branches/i.test(near)) related = true;
  }
  return { branches: [...branches], related };
}

function cgpaOf(text: string): number | null {
  const m =
    text.match(/\bc?gpa\b[^\d\n]{0,30}(\d(?:\.\d{1,2})?)(?!\d|%)/i) ??
    text.match(/\b(\d\.\d{1,2})\s*(?:\/\s*10\s*)?c?gpa\b/i);
  const value = m ? Number(m[1]) : null;
  return value !== null && value >= 5 && value <= 10 ? value : null;
}

function salaryOf(raw: RawJob): string | null {
  if (raw.salary?.trim()) return raw.salary.trim();
  const m = raw.description.match(
    /(?:₹|\bINR\b|\bRs\.?)\s*[\d,.]+(?:\s*(?:-|–|to)\s*(?:₹|INR|Rs\.?)?\s*[\d,.]+)?\s*(?:lpa|lakhs?(?: per annum)?|k|\/ ?month|per month|per annum|p\.a\.)?|\b\d+(?:\.\d+)?\s*(?:-|–|to)\s*\d+(?:\.\d+)?\s*LPA\b/i,
  );
  const text = m?.[0].replace(/[\s,.]+$/, "");
  return text && /\d{2}|lpa|lakh/i.test(text) ? text : null;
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

function preferredSection(text: string): string {
  const m = text.match(
    /(?:^|\n)[^\n]{0,40}\b(?:nice[- ]to[- ]have|good to have|preferred|bonus|plus points|brownie)\b[^\n]*\n([\s\S]{0,1200})/i,
  );
  // Ends at the next blank line that starts a new heading.
  return m ? m[0].split(/\n\n(?=[^•\n]{3,60}\n)/)[0] : "";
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

  // Companies sometimes label a senior job "internship", so the title decides.
  if (!INTERN.test(title) && SENIOR.test(title.replace(/\bI\s*\/\s*II\b/, "I"))) return false;
  const years = statedYears(raw.description);
  return isInternship(raw) || !years || years.min <= MAX_YEARS;
}

const citiesOf = (raw: RawJob) => CITIES.filter(([, re]) => re.test(raw.location)).map(([name]) => name);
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
  const years = statedYears(raw.description);

  // An internship or graduate title settles the level when no years are given.
  const entry = internship || graduateProgram || raw.entryLevel || ENTRY.test(title);
  const employment: Employment = internship
    ? "Internship"
    : /\b(contract|contractor|freelance|temporary)\b/i.test(`${title} ${raw.commitment ?? ""}`)
      ? "Contract"
      : "Full-time";
  const workMode: WorkMode | null =
    raw.workMode ?? (remote ? "Remote" : /\bhybrid\b/i.test(`${raw.location} ${raw.description}`) ? "Hybrid" : null);

  const optional = preferredSection(raw.description);
  const required = skillsIn(`${title}\n${optional ? raw.description.replace(optional, "\n") : raw.description}`);
  const { branches, related } = branchesOf(raw.description);

  return {
    roles,
    employment,
    workMode,
    cities,
    graduateProgram,
    minYears: internship ? 0 : (years?.min ?? (entry ? 0 : null)),
    maxYears: internship ? null : (years?.max ?? null),
    skills: required,
    preferredSkills: skillsIn(optional).filter((s) => !required.includes(s)),
    gradYears: graduationYears(
      // A title such as "Freshers 2026/27" names two batches.
      `${title.replace(/\b(20[23]\d)\/([23]\d)\b/, "$1-20$2").replace(/\bfreshers?\b/i, "$& batch")}\n${raw.description}`,
      raw.postedAt ? new Date(raw.postedAt) : undefined,
    ),
    branches,
    openToRelatedBranches: related,
    minCgpa: cgpaOf(raw.description),
    noBacklogs: /\bno (?:active |standing |current |pending )*(?:backlogs?|arrears?)\b/i.test(raw.description),
    topCollegesOnly: TOP_COLLEGES.test(raw.description),
    salary: salaryOf(raw),
    deadline: deadlineOf(raw.description, raw.postedAt) ?? raw.deadline ?? null,
  };
}
