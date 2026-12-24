import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ResumeEditor } from "@/components/ResumeEditor";
import { getJob, getProfile } from "@/lib/queries";
import { tailor } from "@/lib/tailor";

export const metadata: Metadata = { title: "Tailor your resume" };

export default async function ResumePage({ params }: PageProps<"/jobs/[id]/resume">) {
  const [job, me] = await Promise.all([params.then((p) => getJob(Number(p.id))), getProfile()]);
  if (!job) notFound();
  return (
    <>
      <div className="print:hidden">
        <Link href={`/jobs/${job.id}`} className="link">
          Back to the job
        </Link>
        <h1 className="title mt-3">Your resume for {job.companyName}</h1>
        <p className="mt-2 max-w-prose text-mute">
          For {job.title}. Your most relevant skills, projects and points are moved to the top. No words are added or removed.
        </p>
      </div>
      {me.resume.trim() ? (
        <ResumeEditor
          job={{ id: job.id, title: job.title, companyName: job.companyName, description: job.description, skills: job.skills, preferredSkills: job.preferredSkills }}
          base={me.resume}
          suggested={tailor(me.resume, job)}
          saved={job.application?.resume ?? null}
          mySkills={me.skills}
        />
      ) : (
        <p className="mt-6">
          Add your resume in{" "}
          <Link href="/settings" className="link">
            Profile
          </Link>{" "}
          first. Then it can be tailored to any job.
        </p>
      )}
    </>
  );
}
