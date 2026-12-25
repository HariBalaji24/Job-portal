import type { Metadata } from "next";
import Link from "next/link";
import { Preview } from "@/components/ResumeEditor";
import { SaveResume } from "@/components/SavedResume";
import { applyFilters, parseFilters } from "@/lib/filters";
import { getJobs, getProfile } from "@/lib/queries";
import { coverage, needsOwnResume, suitability, versionOf, type Suitability } from "@/lib/tailor";

export async function generateMetadata(): Promise<Metadata> {
  // The browser uses the title as the file name.
  return { title: { absolute: `${(await getProfile()).name} Resume`.trim() } };
}

export default async function Resume() {
  const me = await getProfile();
  const shown = applyFilters(await getJobs(me), parseFilters({}), me.gradYear).shown.filter((job) => job.verdict !== "Not eligible");
  const own = shown.filter((job) => needsOwnResume(me.resume, job)).length;
  const levels: Record<Suitability["level"], number> = { Strong: 0, Fair: 0, Weak: 0, "Cannot tell": 0 };
  for (const job of shown) levels[suitability(me.resume, job).level]++;
  const asked = new Map<string, number>();
  for (const job of shown) for (const s of coverage(me.resume, job, me.skills).addable) asked.set(s, (asked.get(s) ?? 0) + 1);
  const toAdd = [...asked].toSorted((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <>
      <div className="max-w-prose print:hidden">
        <h1 className="title">Your resume</h1>
        {me.resume.trim() ? (
          <>
            <h2 className="mt-4 font-medium">How well it covers the {shown.length} open jobs you may apply to</h2>
            <dl className="mt-1 grid max-w-md grid-cols-[1fr_auto] gap-x-4">
              {[
                ["Strong: names 6 of 10 needed skills or more", levels.Strong],
                ["Fair: names about half", levels.Fair],
                ["Weak: names 3 of 10 or fewer", levels.Weak],
                ["Cannot tell: the posting names under 3 skills", levels["Cannot tell"]],
              ].map(([label, n]) => (
                <div key={label} className="contents">
                  <dt>{label}</dt>
                  <dd className="text-right font-medium tabular-nums">{n}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-mute">
              {own === 0 ? "No job needs your projects in another order, so one file does for all." : `For ${own} of them another project should come first. Those jobs offer their own version. The rest can use this file.`}
            </p>
            {toAdd.length > 0 && (
              <p className="mt-3">
                <span className="font-medium">Your profile has these skills but your resume does not name them:</span>{" "}
                {toAdd.map(([skill, n]) => `${skill} (${n} ${n === 1 ? "job" : "jobs"})`).join(", ")}. Add the ones you can show.
              </p>
            )}
            <SaveResume version={versionOf(me.resume)} />
            <p className="mt-2">
              <Link href="/settings" className="link">
                Edit it in Profile
              </Link>
            </p>
          </>
        ) : (
          <p className="mt-3">
            Add your resume in{" "}
            <Link href="/settings" className="link">
              Profile
            </Link>{" "}
            first.
          </p>
        )}
      </div>
      {me.resume.trim() && (
        <section aria-label="Preview" className="mt-6 max-w-3xl overflow-hidden rounded-md border border-line print:mt-0 print:max-w-none print:rounded-none print:border-0">
          <Preview markdown={me.resume} />
        </section>
      )}
    </>
  );
}
