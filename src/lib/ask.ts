import type { Check } from "./match.ts";
import type { Profile } from "./types.ts";

type Asked = { title: string; companyName: string; salary: string | null; employment: string };

/** What the posting leaves open for you, as questions. The most important one comes first. */
export function openQuestions(job: Asked, me: Profile, checks: Check[], unstated: string[]): string[] {
  const open = (label: string) => checks.some((c) => c.label === label && c.verdict !== "Eligible");
  return [
    open("Experience") && me.years < 1 && "Can a fresher without work experience apply?",
    (open("Graduation year") || unstated.includes("graduation year")) && me.gradYear && `Can ${me.gradYear} graduates apply?`,
    (open("Branch") || unstated.includes("branch")) && me.branch && `Is the ${me.branch} branch accepted?`,
    open("Finished degree") && `Can I apply before I finish my degree in ${me.gradYear}?`,
    open("College") && "Is it open to students of every college?",
    open("Joining") && me.gradYear && (job.employment === "Internship" ? "When would I have to join, and can I do it during my final year?" : `Can I join after I graduate in ${me.gradYear}?`),
  ].filter((q) => typeof q === "string");
}

/** A message to the company that asks only what its posting leaves open for you. */
export function questionFor(job: Asked, me: Profile, checks: Check[], unstated: string[]): string {
  const questions = [...openQuestions(job, me, checks, unstated), ...(job.salary ? [] : ["What is the pay?"])];
  return [`Hello, I would like to apply for ${job.title} at ${job.companyName}. Before I do:`, ...questions.map((q, i) => `${i + 1}. ${q}`), "Thank you."].join("\n");
}
