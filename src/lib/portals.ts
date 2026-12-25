import type { Role } from "./types.ts";

// These portals forbid reading their pages by a program or offer no free way to do it.
// So the app only opens a search on them, and you share the jobs you like back to it.

/** What to search for, and the name of the same field on Internshala. */
const WORDS: Record<Role, [search: string, internshala: string]> = {
  "Full stack": ["full stack developer", "full stack development"],
  Frontend: ["front end developer", "front end development"],
  Backend: ["backend developer", "backend development"],
  "Software engineering": ["software developer", "software development"],
  "AI and ML": ["machine learning", "machine learning"],
  Data: ["data analyst", "data science"],
  "DevOps and cloud": ["devops", "devops"],
  "QA and testing": ["software testing", "software testing"],
  Security: ["cyber security", "cyber security"],
  Mobile: ["android developer", "mobile app development"],
  "Tech support": ["technical support", "technical support"],
};

/** Portals that join two names for one city. */
const TWO_NAMES: Record<string, string> = { Bengaluru: "bengaluru bangalore", Hyderabad: "hyderabad secunderabad" };

const slug = (...words: string[]) => words.filter(Boolean).join(" ").toLowerCase().replaceAll(" ", "-");
const query = (base: string, params: Record<string, string>) => `${base}?${new URLSearchParams(params)}`;

/** One search for freshers on each portal. Without a city it covers all of India. */
export function searchesFor(role: Role, city: string | null) {
  const [words, field] = WORDS[role];
  const place = city ?? "India";
  const inCity = city ? `in ${city}` : "";
  const inBoth = city ? `in ${TWO_NAMES[city] ?? city}` : "";
  return [
    { name: "Naukri", url: `https://www.naukri.com/${slug("fresher", words, "jobs", inCity)}` },
    { name: "LinkedIn", note: "internships and entry level", url: query("https://www.linkedin.com/jobs/search/", { keywords: words, location: city ? `${city}, India` : place, f_E: "1,2" }) },
    { name: "Indeed", note: "newest first", url: query("https://in.indeed.com/jobs", { q: `${words} fresher`, l: place, sort: "date" }) },
    { name: "Internshala", note: "internships", url: `https://internshala.com/internships/${slug(field, "internship", inCity)}/` },
    { name: "Internshala", note: "fresher jobs", url: `https://internshala.com/fresher-jobs/${slug(field, "jobs", inCity)}/` },
    { name: "foundit", note: "was Monster", url: `https://www.foundit.in/search/${slug("fresher", words, "jobs", inBoth)}` },
    { name: "Google Jobs", note: "many portals at once", url: query("https://www.google.com/search", { q: `${words} fresher jobs ${city ? inCity : "in India"}`, udm: "8" }) },
  ];
}

export const MORE_PORTALS = [
  ["Unstop internships", "https://unstop.com/internships"],
  ["Unstop jobs", "https://unstop.com/jobs"],
  ["Freshersworld", "https://www.freshersworld.com/jobs/category/it-software-job-vacancies"],
  ["Apna", "https://apna.co/jobs"],
  ["Shine", "https://www.shine.com"],
  ["TimesJobs", "https://www.timesjobs.com"],
  ["Cutshort", "https://cutshort.io/jobs"],
  ["Hirist", "https://www.hirist.tech"],
  ["Instahyre", "https://www.instahyre.com"],
  ["Wellfound", "https://wellfound.com/jobs"],
  ["Glassdoor", "https://www.glassdoor.co.in/Job/index.htm"],
  ["National Career Service", "https://www.ncs.gov.in"],
  ["AICTE internships", "https://internship.aicte-india.org"],
] as const;
