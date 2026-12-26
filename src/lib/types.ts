export const ROLES = [
  "Full stack",
  "Frontend",
  "Backend",
  "Software engineering",
  "AI and ML",
  "Data",
  "DevOps and cloud",
  "QA and testing",
  "Security",
  "Mobile",
  "Tech support",
] as const;
export type Role = (typeof ROLES)[number];

export const EMPLOYMENT = ["Full-time", "Internship", "Contract"] as const;
export type Employment = (typeof EMPLOYMENT)[number];

export const WORK_MODES = ["On-site", "Hybrid", "Remote"] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const STATUSES = ["Saved", "Applied", "Assessment", "Interview", "Offer", "Rejected"] as const;
export type Status = (typeof STATUSES)[number];

/** One posting as a provider sends it, before anything is read from the text. */
export type RawJob = {
  externalId: string;
  title: string;
  company: string;
  url: string;
  location: string;
  description: string;
  commitment?: string;
  workMode?: WorkMode;
  salary?: string;
  /** True when the source itself labels the job entry level. */
  entryLevel?: boolean;
  /** The last day, YYYY-MM-DD, when the source has a field for it. */
  deadline?: string | null;
  postedAt: string | null;
};

/** What the description calls the person it wants. */
export type Level = "Senior" | "Experienced" | "Some experience" | "Junior";

/** The sentences in the description that prove each fact. */
export type Evidence = Partial<
  Record<
    | "years" | "preferredYears" | "freshers" | "level" | "gradYears" | "branches"
    | "cgpa" | "country" | "backlogs" | "college" | "degree" | "finished" | "joining",
    string
  >
>;

/** What the text says. null or an empty list always means "not stated". */
export type Facts = {
  roles: Role[];
  employment: Employment;
  workMode: WorkMode | null;
  cities: string[];
  graduateProgram: boolean;
  /** Years the description requires. Never guessed from the title. */
  minYears: number | null;
  maxYears: number | null;
  /** Years the description would like, but does not require. */
  preferredYears: number | null;
  /** The description says freshers, students or people without experience can apply. */
  openToFreshers: boolean;
  /** The title or the source calls the job entry level. A hint, not proof. */
  entryLabel: boolean;
  level: Level | null;
  skills: string[];
  preferredSkills: string[];
  gradYears: number[];
  branches: string[];
  openToRelatedBranches: boolean;
  /** The listed branches are the only ones allowed. */
  branchesOnly: boolean;
  minCgpa: number | null;
  noBacklogs: boolean;
  /** The posting asks for a degree from a top-tier college. */
  topCollegesOnly: boolean;
  /** The posting asks for a master's degree or a PhD, and no first degree is enough. */
  higherDegree: boolean;
  /** The posting wants a degree that is already finished. */
  finishedDegree: boolean;
  /** The country a remote job is kept for, when that leaves India out. */
  onlyIn: string | null;
  joinsNow: boolean;
  evidence: Evidence;
  salary: string | null;
  deadline: string | null;
};

export type Profile = {
  name: string;
  gradYear: number | null;
  branch: string;
  cgpa: number | null;
  activeBacklogs: number | null;
  years: number;
  /** Jobs asking for up to this many years are shown as a stretch, not ruled out. */
  stretchYears: number;
  skills: string[];
  roles: Role[];
  cities: string[];
  openToRemote: boolean;
  /** Alerts are sent only for new jobs that score at least this much. */
  alertScore: number;
  resume: string;
  /** What your projects achieved, one sentence per line. Messages to HR quote these. */
  results: string;
};

export const EMPTY_PROFILE: Profile = {
  name: "",
  gradYear: null,
  branch: "",
  cgpa: null,
  activeBacklogs: null,
  years: 0,
  stretchYears: 2,
  skills: [],
  roles: [],
  cities: [],
  openToRemote: true,
  alertScore: 70,
  resume: "",
  results: "",
};
