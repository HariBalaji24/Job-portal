import { pdfResponse } from "@/lib/pdf";
import { getJob, getProfile } from "@/lib/queries";
import { tailor } from "@/lib/tailor";

/** The resume you saved for this job, or the usual one in the best order for it. */
export async function GET(_request: Request, { params }: RouteContext<"/jobs/[id]/resume/pdf">) {
  const [job, me] = await Promise.all([params.then((p) => getJob(Number(p.id))), getProfile()]);
  const resume = job && (job.application?.resume ?? tailor(me.resume, job));
  if (!resume?.trim()) return new Response("There is no resume for this job.", { status: 404 });
  return pdfResponse(resume, `${me.name} Resume ${job!.companyName}`.trim());
}
