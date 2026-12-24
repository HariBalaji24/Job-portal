import assert from "node:assert/strict";
import { test } from "node:test";
import { classify, htmlToText, statedYears } from "./classify.ts";
import type { RawJob } from "./types.ts";

const raw = (over: Partial<RawJob>): RawJob => ({
  id: "x",
  title: "Software Engineer",
  company: "Acme",
  url: "https://example.com",
  location: "Bangalore, India",
  description: "",
  postedAt: "2026-12-20T00:00:00Z",
  ...over,
});

test("reads stated years", () => {
  assert.equal(statedYears("0-2 years of experience in Java"), 0);
  assert.equal(statedYears("1 to 3 yrs experience"), 1);
  assert.equal(statedYears("3+ years of hands-on work"), 3);
  assert.equal(statedYears("5+ years experience, with 1 year experience in Go"), 5);
  assert.equal(statedYears("Our team has 15 years of experience"), null);
  assert.equal(statedYears("A 4 year degree"), null);
});

test("keeps 0 to 3 years and drops the rest", () => {
  assert.equal(classify(raw({ description: "2+ years of experience" }))?.minYears, 2);
  assert.equal(classify(raw({ description: "4+ years of experience" })), null);
  assert.equal(classify(raw({ title: "Senior Software Engineer", description: "2+ years of experience" })), null);
  assert.equal(classify(raw({ title: "Software Engineer II", description: "2+ years of experience" })), null);
});

test("drops jobs with no stated years unless the title says entry level", () => {
  assert.equal(classify(raw({})), null);
  const grad = classify(raw({ title: "Graduate Software Engineer" }));
  assert.equal(grad?.minYears, 0);
  assert.equal(grad?.yearsStated, false);
});

test("internships count as zero years; 'internal' is not an internship", () => {
  assert.equal(classify(raw({ title: "Data Science Intern" }))?.internship, true);
  assert.equal(classify(raw({ title: "Internal Tools Engineer" })), null);
});

test("India only, with city names normalised", () => {
  assert.equal(classify(raw({ title: "Intern", location: "Indiana, USA" })), null);
  assert.equal(classify(raw({ title: "Intern", location: "London" })), null);
  assert.deepEqual(classify(raw({ title: "Intern", location: "Gurugram; Bangalore" }))?.cities, ["Bengaluru", "Delhi NCR"]);
  assert.equal(classify(raw({ title: "Intern", location: "Remote, India" }))?.remote, true);
});

test("manager titles pass only when low years are stated", () => {
  assert.ok(classify(raw({ title: "Account Manager", description: "1-3 years of experience" })));
  assert.equal(classify(raw({ title: "Account Manager" })), null);
  assert.equal(classify(raw({ title: "Engineering Manager", description: "2 years of experience" })), null);
});

test("finds skills without confusing Java and JavaScript", () => {
  assert.deepEqual(classify(raw({ title: "Intern", description: "JavaScript, React and SQL" }))?.skills, ["JavaScript", "React", "SQL"]);
});

test("decodes double-escaped HTML", () => {
  assert.equal(htmlToText("&lt;p&gt;0&amp;ndash;2 years&lt;/p&gt;"), "0–2 years");
});
