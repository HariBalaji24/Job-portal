import type { Category, Job } from "./types.ts";

// Invented listings, shown with a notice when no job board can be reached.
type Row = [string, string, string[], boolean, number, Category, string[], number];
const ROWS: Row[] = [
  ["Frontend Developer Intern", "Sample Studio A", ["Bengaluru"], true, 0, "Software", ["React", "JavaScript", "HTML and CSS"], 3],
  ["Graduate Software Engineer", "Sample Tech B", ["Hyderabad"], false, 0, "Software", ["Java", "SQL", "Git"], 9],
  ["Data Analyst Trainee", "Sample Labs C", ["Chennai"], false, 0, "Data and AI", ["SQL", "Excel", "Power BI"], 20],
  ["Machine Learning Intern", "Sample Labs C", ["Bengaluru"], true, 0, "Data and AI", ["Python", "Machine learning"], 30],
  ["Backend Engineer", "Sample Pay D", ["Bengaluru", "Pune"], false, 2, "Software", ["Node.js", "MongoDB", "Docker"], 44],
  ["Product Design Intern", "Sample Studio A", ["Mumbai"], true, 0, "Design", ["Figma"], 52],
  ["Associate Product Analyst", "Sample Shop E", ["Delhi NCR"], false, 1, "Product", ["SQL", "Excel"], 70],
  ["Content Marketing Intern", "Sample Media F", [], true, 0, "Marketing and sales", ["SEO"], 95],
  ["Junior DevOps Engineer", "Sample Cloud G", ["Pune"], false, 1, "Software", ["AWS", "Docker", "Linux"], 120],
  ["Business Operations Associate", "Sample Shop E", ["Mumbai"], false, 1, "Business", ["Excel"], 150],
  ["Full Stack Developer", "Sample Tech B", ["Chennai", "Coimbatore"], false, 3, "Software", ["React", "Node.js", "SQL"], 200],
  ["UI Designer", "Sample Media F", ["Delhi NCR"], false, 2, "Design", ["Figma", "HTML and CSS"], 290],
  ["Finance Trainee", "Sample Pay D", ["Mumbai"], false, 0, "Business", ["Excel"], 390],
  ["Junior Data Engineer", "Sample Cloud G", ["Hyderabad"], false, 2, "Data and AI", ["Python", "SQL", "AWS"], 500],
  ["Sales Development Associate", "Sample Tech B", ["Bengaluru"], false, 0, "Marketing and sales", [], 620],
];

export function sampleJobs(now: number): Job[] {
  return ROWS.map(([title, company, cities, internship, minYears, category, skills, hoursAgo], i) => ({
    id: `sample-${i}`,
    title,
    company,
    url: null,
    cities,
    remote: cities.length === 0,
    internship,
    minYears,
    yearsStated: !internship,
    category,
    skills,
    postedAt: new Date(now - hoursAgo * 36e5).toISOString(),
  }));
}
