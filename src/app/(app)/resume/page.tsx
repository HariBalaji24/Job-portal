import type { Metadata } from "next";
import Link from "next/link";
import { Preview } from "@/components/ResumeEditor";
import { SaveResume } from "@/components/SavedResume";
import { applyFilters, parseFilters } from "@/lib/filters";
import { getJobs, getProfile } from "@/lib/queries";
import { coverage, needsOwnResume, versionOf } from "@/lib/tailor";

export async function generateMetadata(): Promise<Metadata> {
  // The browser uses the title as the file name.
  return { title: { absolute: `${(await getProfile()).name} Resume`.trim() } };
}

export default async function Resume() {
  const me = await getProfile();
  const { shown } = applyFilters(await getJobs(me), parseFilters({}), me.gradYear);
  const own = shown.filter((job) => needsOwnResume(me.resume, job)).length;
  const asked = new Map<string, number>();
  for (const job of shown) for (const s of coverage(me.resume, job, me.skills).addable) asked.set(s, (asked.get(s) ?? 0) + 1);
  const toAdd = [...asked].toSorted((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <>
      <div className="max-w-prose print:hidden">
        <h1 className="title">Your resume</h1>
        {me.resume.trim() ? (
          <>
            <p className="mt-2 text-mute">
              Save this once and send it to every job. It suits {shown.length - own} of the {shown.length} open jobs that fit you.
              {own > 0 && ` The other ${own} say so on their page.`}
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
