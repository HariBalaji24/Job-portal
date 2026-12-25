import type { Evidence, Level } from "./types.ts";

// Reads what a posting asks for from its description. Every answer keeps the
// sentence it came from, so the job page can show the proof.

/** The sentence or line around a match, cut to a readable length. */
export function quoteAt(text: string, index: number, length: number): string {
  const before = text.slice(0, index);
  const start = Math.max(...["\n", ". ", "• ", "! ", "? "].map((s) => { const i = before.lastIndexOf(s); return i < 0 ? 0 : i + s.length; }));
  const after = text.slice(index + length).search(/\n|[.!?](?:\s|$)|•/);
  const end = after < 0 ? text.length : index + length + after;
  let quote = text.slice(start, end);
  if (quote.length > 220) {
    const from = Math.max(0, index - start - 90);
    quote = `${from ? "…" : ""}${quote.slice(from, from + 210)}${from + 210 < quote.length ? "…" : ""}`;
  }
  // A cut can split an emoji in two, and Postgres refuses half of one.
  return quote.toWellFormed().replace(/\s+/g, " ").replace(/^[\s\-–*•:]+/, "").trim();
}

const first = (text: string, pattern: RegExp) => {
  const m = text.match(pattern);
  return m ? quoteAt(text, m.index!, m[0].length) : undefined;
};

/** The part of a posting that lists extras, such as "Nice to have". */
export function preferredSection(text: string): string {
  const m = text.match(
    /(?:^|\n)[^\n]{0,40}\b(?:nice[- ]to[- ]have|good to have|preferred|bonus|plus points|brownie)\b[^\n]{0,40}\n([\s\S]{0,1200})/i,
  );
  // Ends at the next blank line that starts a new heading.
  return m ? m[0].split(/\n\n(?=[^•\n]{3,60}\n)/)[0] : "";
}

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const PREFERRED = /\bprefer\w*|\brecommend\w*|\bideally\b|\bnice[- ]to[- ]have\b|\bgood to have\b|\bdesir(?:ed|able)\b|\bbonus\b|\b(?:a|added|is) plus\b|\badvantage\b/i;
const WISH = "(?:preferred|desired|desirable|a plus|an added advantage|an advantage|a bonus|nice[- ]to[- ]have|good to have|optional)";
/** "Ideally 2 years" and "2 years preferred" are wishes. "2 years, preferably in Java" still requires 2 years. */
const WISHED_BEFORE = /\b(?:prefer\w*|ideally|nice[- ]to[- ]have|good to have|desir(?:ed|able)|bonus)\b[^.;\n]*$/i;
const WISHED_AFTER = new RegExp(`^[^.;,()\\n]*(?:\\(\\s*|\\b(?:is|are|would be|will be)\\s+|\\b)(?:highly |strongly |also |considered )*${WISH}\\s*\\)?\\s*(?:[.;,\\n]|$)`, "i");

export type Years = { min: number; max: number | null; quote: string };

/** Years of experience the posting requires, and years it would only like. The strictest statement of each wins. */
export function experienceIn(text: string): { required: Years | null; preferred: Years | null } {
  const pattern =
    /\b(\d{1,2}(?:\.\d)?|one|two|three|four|five|six|seven|eight|nine|ten)\)?\s*(?:\+|plus|or more)?\s*(?:(months?)\s*)?(?:(?:-|–|—|\/|to)\s*(\d{1,2}(?:\.\d)?)\)?\s*\+?\s*)?(years?|yrs?|yoe|months?)\b(?!\s*(?:old|of age))/gi;
  const extras = preferredSection(text);
  const extrasAt = extras ? text.indexOf(extras) : -1;
  const found: { required: Years | null; preferred: Years | null } = { required: null, preferred: null };
  for (const m of text.matchAll(pattern)) {
    const before = text.slice(Math.max(0, m.index - 50), m.index);
    const after = text.slice(m.index + m[0].length);
    const around = before + m[0] + after.slice(0, 70);
    // Some postings put a bare "3-7 Years" on its own line.
    const lineStart = text.lastIndexOf("\n", m.index - 1) + 1;
    const [line] = text.slice(lineStart).split("\n", 1);
    const months = /month/i.test(m[4]);
    const bounded = !months && (/\+|plus|or more|\d\D+\d/i.test(m[0]) || /[>≥]\s*$/.test(before));
    const alone = bounded && !/\w/.test(line.replace(m[0], ""));
    // "3-7 years in iOS security" never says "experience".
    const asks =
      bounded &&
      (!/\w/.test(text.slice(lineStart, m.index)) ||
        /[>≥]\s*$|\bqualifications?\W*$/i.test(before) ||
        /^['’]?\s*(?:in|of|as|\w+ing)\b/i.test(after));
    const named = months
      ? /^['’]?\s*(?:of\s+)?(?:[\w-]+\s+){0,3}experie?n|\bexperie?n\w*\W+(?:of\s+)?(?:at least\s+|minimum\s+)?$/i
      : /\bexperie?n\w*|\bexp\b|\byoe\b|hands-on|minimum|at least/i;
    if (!alone && !asks && !(months ? named.test(after.slice(0, 60)) || named.test(before) : named.test(around))) continue;
    // "A degree or 3 years of work" gives a choice.
    if (/[a-z,)] or (?:at least |equivalent )?$/i.test(before) || /^\W*or (?:schooling|a degree)\b/i.test(after)) continue;
    // "Our team has 20 years of experience" describes the company.
    if (/\b(our|we have|over the (?:last|past)|founded|combined|one of us|has been)\b/i.test(before.slice(-35))) continue;
    // "Training: minimum 6 months to 1 year" is how long the job lasts.
    if (/\b(?:duration|tenure|training|bond|probation|commitment|contract|notice period|internship)\b[^.\n]{0,30}$/i.test(before)) continue;

    const unit = months ? 12 : 1;
    const value = (Number(m[1]) || NUMBERS.indexOf(m[1].toLowerCase()) + 1) / (m[2] ? 12 : unit);
    if (value > 20) continue;
    // "Up to 3 years" is a ceiling, so a fresher qualifies.
    const upTo = /\b(?:up ?to|less than|under|max(?:imum)?(?: of)?)\s*$/i.test(before);
    const years: Years = {
      min: upTo ? 0 : Math.round(value * 100) / 100,
      max: upTo ? value : m[3] ? Number(m[3]) / unit : null,
      quote: quoteAt(text, m.index, m[0].length),
    };
    const lead = before.split(/[.;\n•]/).at(-1)!;
    const inExtras = extrasAt >= 0 && m.index >= extrasAt && m.index < extrasAt + extras.length;
    const firm = /\b(?:minimum|at least|must|required|should)\b/i.test(lead + after.slice(0, 60).split(/[.;\n•]/)[0]);
    const kind = years.min > 0 && (WISHED_BEFORE.test(lead) || WISHED_AFTER.test(after.slice(0, 120)) || (inExtras && !firm)) ? "preferred" : "required";
    if (!found[kind] || years.min > found[kind].min) found[kind] = years;
  }
  return found;
}

const NO_FRESHERS = /\bno freshers\b|\bnot (?:for|open to|suitable for) freshers\b|\bfreshers?,? (?:please |kindly )?(?:do not|don['’]t|need not|should not|cannot|excuse|are not)\b/i;
const FRESHERS = [
  /\bfreshers?(?:to)?\b(?! who (?:joined|have))/gi,
  /\b(?:recent|new|fresh|graduating|current)\s+(?:[\w-]+ )?(?:graduates?|grads?|pass-?outs?)\b/gi,
  /\b(?:final|pre-?final|penultimate|last)[- ]year\s+(?:[\w./-]+ )?(?:students?|undergraduates?|engineering|b\.?\s?tech|b\.?e\b)|\bfinal[- ]years?\s*(?:,|\(|or\b|and\b|\/)/gi,
  /\bno (?:prior |previous |professional |formal |work |working |full-time |industry )*experience (?:is |are )?(?:required|needed|necessary|mandatory)\b/gi,
  /\b(?:work|professional|industry|full-time) experience is not (?:required|needed|necessary|mandatory|expected)\b/gi,
  /\b(?:pursuing|enrolled in|studying (?:for|towards)|completing)\b[^.\n]{0,70}\b(?:degree|diploma|bachelor|master|b\.?\s?tech|b\.?e\b|bca|mca|engineering|graduation|program)/gi,
  /\b(?:degree|graduation|b\.?\s?tech)\b[^.\n]{0,25}\bin progress\b/gi,
  /\b(?:don['’]t|do not) need (?:[\w-]+ )?years\b|\brather than (?:your |the )?years of experience\b/gi,
  /\b(?:entry[- ]level|early[- ]careers?)\s+(?:[\w-]+\s+){0,2}?(?:roles?|positions?|jobs?|opportunit\w+|engineers?|developers?|professionals?|candidates?|individuals?|talent)\b/gi,
  /(?:^|\n)\W*(?:college |university |engineering )?(?:students?|undergraduates)\b|\bstudents?\b[^.\n]{0,60}\b(?:are welcome|are eligible|(?:can|may) (?:also )?apply|encouraged to apply)\b/gi,
];
/** Companies also name freshers when they describe their own customers. */
const ABOUT_THEM = /\bmillions?\b|\bjob-ready\b|\bconnecting\b|\bour (?:students|users|customers|learners)\b|\b(?:mentor|coach|guide|train|supervise)\w*\b/i;
const INTERN = /\b(?:intern(?:ship)?s?|stipend|trainees?|apprentice\w*)\b/gi;
// "One year of experience, internships included" asks for less than it seems to.
const PROJECTS_COUNT = /\b(?:including|incl\.?|through|via|or)\s+(?:[\w-]+,?\s+){0,3}(?:internships?|projects?|coursework)\b|\b(?:internships?|projects?)\b[^.\n]{0,40}\b(?:counts?|included|considered|welcome|accepted)\b|,\s*internship,/i;

const HIGH_DEGREE = /\b[Pp][Hh]\.?\s?[Dd]\b|\b[Dd]octora(?:l|te)\b|\b[Mm]aster['’]?s\b(?=\s*(?:or|and|degree|in|\/|,))|\bM\.?\s?[Tt]ech\b|\bM\.S\.|\bMS(?= (?:or|in|and) |\/)/g;
const FIRST_DEGREE = /\b[Bb]achelor|\bBACHELOR|\b[Uu]ndergrad|\bB\.?\s?(?:[Tt]ech|TECH|E|Sc|S|A)\b|\bBTech|\bBCA\b|\b[Dd]iploma|\b[Aa]ny (?:degree|graduate)|\b(?:[Ee]ngineering|[Cc]ollege|[Uu]niversity|[Tt]echnical|STEM) (?:degree|graduate)|\b(?:[Aa]|[Yy]our|[Rr]elevant|[Aa]cademic) degree\b|\b[Dd]egree in\b|\b[Gg]raduates?\b(?! degree)/;

/** The sentence that asks for a master's degree or a PhD, in a posting where no first degree is enough. */
export function higherDegreeIn(text: string): string | undefined {
  if (FIRST_DEGREE.test(text)) return undefined;
  const main = text.replace(preferredSection(text), "");
  for (const m of main.matchAll(HIGH_DEGREE)) {
    const quote = quoteAt(main, m.index, m[0].length);
    if (!PREFERRED.test(quote) && !/\b(?:welcome|our|we|team|founded|led by|alongside|was|he|she)\b/i.test(quote)) return quote;
  }
}

/** The sentence that shows freshers or students can apply. */
export function fresherQuote(text: string, internship: boolean, yearsQuote = ""): string | undefined {
  if (NO_FRESHERS.test(text)) return undefined;
  for (const pattern of internship ? [...FRESHERS, INTERN] : FRESHERS) {
    for (const m of text.matchAll(pattern)) {
      const quote = quoteAt(text, m.index + m[0].search(/\w/), m[0].trim().length);
      // "Early-career people with 1 to 2 years" are not freshers.
      if (!ABOUT_THEM.test(quote) && !(/\bph\.?\s?d\b/i.test(quote) && !FIRST_DEGREE.test(quote)) && !((experienceIn(quote).required?.min ?? 0) > 0)) return quote;
    }
  }
  return PROJECTS_COUNT.test(yearsQuote) ? yearsQuote : undefined;
}

const JOB = "(?:engineer|developer|architect|analyst|scientist|programmer|consultant|specialist|administrator|tester)";
const SENIOR_ROLE = new RegExp(`\\b(?:seeking|looking for|hiring|as|for|join us as)\\s+(?:an?|our)\\s+(?:[\\w-]+ ){0,2}?(?:senior|staff|principal|lead)\\s+(?:[\\w+#./&-]+ ){0,3}${JOB}\\b`, "i");
const EXPERIENCED = /\b(?:seeking|looking for|hiring|need|require)\s+(?:an?\s+)?(?:[\w-]+,?\s+(?:and\s+)?){0,4}?(?:experienced|seasoned)\s+[\w.#+]|\b(?:multiple|several|many|extensive|significant)\s+(?:[\w-]+\s+){0,2}years\b[^.\n]{0,60}\bexperience\b|\bextensive\s+(?:[\w/-]+\s+){0,4}experience\b/i;
const SOME_EXPERIENCE = /\b(?:proven|strong|solid|hands[- ]on|prior|previous|demonstrated|practical|substantial|commercial|professional|industry|deep|production),?\s+(?:[\w/-]+\s+){0,4}experience\b/gi;
/** Sentences about the company, the team or what the job teaches. */
const NOT_A_RULE = /\b(?:our|we|us)\b|\b(?:gain|get|build|receive|offers?|opportunity|you will|you['’]ll)\b/i;
const JUNIOR_ROLE = new RegExp(`\\b(?:an?|our|the|as)\\s+(?:[\\w-]+ )?(?:junior|jr\\.?|trainee|associate|graduate)\\s+(?:[\\w+#./&-]+ ){0,3}${JOB}\\b`, "i");

/** Companies also set a level. "Entry level" and "Associate" jobs often ask for years, so only the levels above them prove something. */
const LABEL = /^Job level: (?:mid-senior|director|experienced)\b[^.\n]*/im;
/** "Lead Data Engineer" as the first line says more than a vague title above it. */
const SENIOR_HEADING = new RegExp(`^\\W*(?:job title:?\\s*)?(?:senior|sr\\.?|staff|principal|lead)\\s+(?:[\\w+#./&-]+ ){0,3}${JOB}\\b[^.\\n]{0,30}(?=\\n|$)`, "i");

/** What the description calls the person it wants, when it gives no number of years. */
export function levelIn(text: string): { level: Level; quote: string } | null {
  const [senior, experienced, junior] = [SENIOR_ROLE, EXPERIENCED, JUNIOR_ROLE].map((pattern) => first(text, pattern));
  const [heading, label] = [SENIOR_HEADING, LABEL].map((pattern) => first(text, pattern));
  if (senior ?? heading) return { level: "Senior", quote: (senior ?? heading)! };
  // "Extensive internship experience" is something a student can have.
  if (experienced && !/\bintern/i.test(experienced)) return { level: "Experienced", quote: experienced };
  if (label) return { level: "Experienced", quote: label };
  if (junior) return { level: "Junior", quote: junior };
  const main = text.replace(preferredSection(text), "");
  for (const m of main.matchAll(SOME_EXPERIENCE)) {
    const quote = quoteAt(main, m.index, m[0].length);
    if (!NOT_A_RULE.test(quote) && !PREFERRED.test(quote)) return { level: "Some experience", quote };
  }
  return null;
}

export function graduationYears(text: string, posted = new Date()): { years: number[]; quote?: string } {
  const years = new Set<number>();
  let quote: string | undefined;
  const cue = /\b(batch(?:es)?|graduat\w*|pass(?:ing|ed)?[- ]?outs?|class of|pass(?:ing)? year|year of passing|freshers?)\b/gi;
  for (const m of text.matchAll(cue)) {
    const at = Math.max(0, m.index - 40);
    // A year in the next line belongs to something else.
    const lead = text.slice(at, m.index).split("\n").at(-1)!;
    const near = lead + text.slice(m.index, m.index + m[0].length + 50).split("\n")[0];
    const range = near.match(/\b(20[23]\d)\s*(?:-|–|to|\/)\s*(?:20)?([23]\d)\b/);
    if (range) for (let y = Number(range[1]); y <= 2000 + Number(range[2]); y++) years.add(y);
    for (const y of near.matchAll(/\b20[23]\d\b/g)) years.add(Number(y[0]));
    const year = near.search(/\b20[23]\d\b/);
    if (year >= 0) quote ??= quoteAt(text, m.index - lead.length + year, 4);
  }
  // The final year ends in summer, so in December 2026 it means the 2027 batch.
  const final = text.match(/\bfinal[- ]years?\b(?!\s*(?:projects?|results?|exams?))/i);
  if (final) {
    years.add(posted.getFullYear() + (posted.getMonth() >= 5 ? 1 : 0));
    quote ??= quoteAt(text, final.index!, final[0].length);
  }
  return { years: [...years].sort(), quote };
}

const BRANCHES: [string, RegExp][] = [
  ["CSE", /\bcomputer (?:science|engineering)\b|\bCSE\b|\bCS\b(?=[,/ ])/i],
  ["IT", /\binformation (?:technology|science)\b|\bIT\b(?=\s*[,/)]| or )/],
  ["ECE", /\belectronics\b|\bECE\b|\bE&C\b|\bEC\b(?=[,/])|\bEXTC\b|\bE&TC\b|\btelecommunications?\b(?=[^.\n]{0,20}engineering)/i],
  ["EEE", /\belectrical (?:engineering|and electronics|& electronics|or)\b|\bEEE\b/i],
  ["Mechanical", /\bmechanical engineering\b/i],
];
export const BRANCH_NAMES = BRANCHES.map(([name]) => name);
const ANY_BRANCH =
  /\bSTEM\b|(?:,|\bor\b|\/)\s*engineering\b|\b(?:related|equivalent|similar|relevant|technical|quantitative|allied|any|other)\s+(?:\w+\s+){0,2}(?:fields?|disciplines?|degrees?|branch(?:es)?|streams?|subjects?|areas?|specialization)\b|\bany (?:engineering|graduate|branch|degree|stream)|\ball branches|\bin engineering\b|\bor (?:a )?related\b|\bengineering (?:degree|graduates?|background)\b/i;

export function branchesIn(text: string): { branches: string[]; related: boolean; only: boolean; quote?: string } {
  const branches = new Set<string>();
  let related = false;
  let only = false;
  let quote: string | undefined;
  // "BE" is a degree and "be" is not, so the case matters here.
  const degree = /\b(?:B\.?\s?[Tt]ech|BTECH|b\.?tech|B\.?\s?E\b|[Bb]achelor\w*|BACHELOR\w*|[Dd]egree|M\.?\s?[Tt]ech|[Bb]ranch(?:es)?|[Ss]treams?|20[23]\d batch|[Gg]raduat(?:es?|ion))\b/g;
  for (const m of text.matchAll(degree)) {
    const lead = text.slice(Math.max(0, m.index - 60), m.index).split("\n").at(-1)!;
    const [line] = text.slice(m.index, m.index + 180).split("\n");
    // "Bachelor's degree in:" goes on in the bullets below it. The length stays the same for the quote.
    const bullets = line.trimEnd().endsWith(":") ? text.slice(m.index + line.length, m.index + 330).match(/^(?:\s*\n\s*•[^\n]{0,60})+/)?.[0] : "";
    const near = lead + line + (bullets ?? "").replaceAll("\n", " ");
    const inside = (part: string) => BRANCHES.filter(([, re]) => re.test(part));
    const named = inside(near).map(([name]) => name);
    if (named.length === 0 && !ANY_BRANCH.test(near)) continue;
    for (const name of named) branches.add(name);
    if (ANY_BRANCH.test(near)) related = true;
    // "Only 2027 graduates. B.Tech in CSE" is not "CSE only".
    if (near.split(/[.;]\s/).some((part) => /\bonly\b/i.test(part) && inside(part).length)) only = true;
    const at = named.length ? near.search(BRANCHES.find(([name]) => name === named[0])![1]) : lead.length;
    quote ??= quoteAt(text, m.index - lead.length + at, 1);
  }
  return { branches: [...branches], related, only: only && !related, quote };
}

export function cgpaIn(text: string): { value: number; quote: string } | null {
  const m =
    text.match(/\bc?gpa\b[^\d\n]{0,30}(\d(?:\.\d{1,2})?)(?!\d|%)/i) ??
    text.match(/\b(\d\.\d{1,2})\s*(?:\/\s*10\s*)?c?gpa\b/i);
  const value = m ? Number(m[1]) : null;
  return value !== null && value >= 5 && value <= 10 ? { value, quote: quoteAt(text, m!.index!, m![0].length) } : null;
}

const PLACES: [string, RegExp][] = [
  ["the United States", /\b(?:USA?|U\.S\.A?\.?|United States)(?![\w-])/],
  ["Canada", /\bCanad(?:a|ian)\b/],
  ["the United Kingdom", /\b(?:UK|U\.K\.|United Kingdom)\b/],
  ["Europe", /\b(?:Europe|European Union|EU|EMEA|EEA)\b/],
  ["Latin America", /\b(?:LATAM|Latin America|South America|Brazil|Mexico|Argentina|Colombia)\b/],
  ["Africa", /\b(?:Africa|Nigeria|Kenya|Egypt)\b/],
  ["the Philippines", /\bPhilippines\b/],
  ["Australia", /\b(?:Australia|New Zealand)\b/],
  ["Japan", /\bJapan\b/],
  ["Singapore", /\bSingapore\b/],
  ["another European country", /\b(?:Germany|France|Spain|Portugal|Poland|Romania|Ukraine|Ireland|Netherlands|Italy)\b/],
];
const INDIA_TOO = /\bindian?\b|\bapac\b|\basia\b|\bworldwide\b|\banywhere\b|\bglobal(?:ly)?\b|\bany country\b|\ball countries\b/i;
const MUST_LIVE =
  /[^.\n]*(?:\b(?:must|should|need to|needs to|required to|have to)\b[^.\n]{0,50}\b(?:based|located|resid\w+|live|living)\b[^.\n]{0,15}\b(?:in|within)\b|\b(?:open|available|limited|restricted)\s+(?:only\s+)?(?:to|for)\s+(?:candidates|applicants|residents|people|those|individuals|citizens)\b|\b(?:only|exclusively)\s+(?:hiring|considering|accepting|open|available)\b|\b(?:hiring|remote|based|located|candidates|applicants|residents)\s+(?:in|within|from)\b[^.\n]{0,50}\bonly\b|\b(?:authori[sz]ed|eligible|permitted|right|authori[sz]ation) to (?:live and )?work in\b|\bcitizens(?:hip)?\b)[^.\n]*/gi;

/** The country a remote job is kept for, when that leaves India out. */
export function countryIn(text: string): { country: string; quote: string } | null {
  // The dots in "U.S." are not ends of sentences.
  const plain = text.replace(/\bU\.S\.(?:A\.)?/g, "US").replace(/\bU\.K\./g, "UK");
  for (const m of plain.matchAll(MUST_LIVE)) {
    if (INDIA_TOO.test(m[0])) continue;
    const places = PLACES.filter(([, re]) => re.test(m[0])).map(([name]) => name);
    if (places.length) return { country: places.join(" or "), quote: quoteAt(plain, m.index, m[0].length) };
  }
  return null;
}

const FINISHED = /[^.\n•]*\b(?:(?:recently|already|must have|should have|having) (?:completed|finished|graduated)|graduated (?:in|within) the (?:last|past))\b[^\n•]*/gi;

/** The sentence that wants a finished degree, when it leaves no room for students. */
export function finishedDegreeIn(text: string): string | undefined {
  for (const m of text.matchAll(FINISHED)) {
    if (/\bdegree|\bbachelor|\bgraduat|\bb\.?\s?(?:tech|e)\b|\bengineering\b/i.test(m[0]) && !/\bpursuing\b|\bcurrently\b|\bstudents?\b|\bfinal[- ]year|\bin progress\b|\bprefer/i.test(m[0])) {
      return quoteAt(text, m.index + m[0].search(/\w/), m[0].trim().length);
    }
  }
}

const NO_BACKLOGS = /\bno (?:active |standing |current |pending |history of )*(?:backlogs?|arrears?)\b/i;
const TOP_COLLEGES =
  /\b(?:from|at) (?:an? |the |india['’]s )?(?:tier[- ]?(?:1|one|i)|premier|top)\b[^.\n]{0,40}\b(?:college|institut|universit)\w*(?![^\n]{0,60}\bprefer)/i;
const JOIN_NOW = /\b(?:only\s+)?immediate(?:ly)?\s+(?:joiners?|joinees?|joining|start|availab\w*)\b/i;

/** Everything the description asks for, with the sentences that say so. */
export function requirementsIn(text: string, internship: boolean, posted?: Date, title = "") {
  const { required, preferred } = experienceIn(text);
  const freshers = fresherQuote(text, internship, required?.quote);
  const level = levelIn(text);
  const batch = graduationYears(`${title}\n${text}`, posted);
  // "(Computer Science or AI Only)" in the title beats "or a related field" below it, enough to make you check.
  const titled = /\bonly\b/i.test(title) ? branchesIn(`Degree ${title}`) : null;
  const branch = titled?.branches.length ? { ...titled, related: false, only: false, quote: title } : branchesIn(text);
  const cgpa = cgpaIn(text);
  const country = countryIn(text);
  const backlogs = first(text, NO_BACKLOGS);
  const college = first(text, TOP_COLLEGES);
  const degree = higherDegreeIn(text);
  const finished = finishedDegreeIn(text);
  const joining = internship ? undefined : first(text, JOIN_NOW);
  const evidence: Evidence = {
    years: required?.quote, preferredYears: preferred?.quote, freshers, level: level?.quote, gradYears: batch.quote,
    branches: branch.quote, cgpa: cgpa?.quote, country: country?.quote, backlogs, college, degree, finished, joining,
  };
  return { required, preferred, freshers, level, batch, branch, cgpa, country, backlogs, college, degree, finished, joining, evidence };
}
