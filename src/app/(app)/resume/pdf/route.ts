import { pdfResponse } from "@/lib/pdf";
import { getProfile } from "@/lib/queries";

export async function GET() {
  const me = await getProfile();
  if (!me.resume.trim()) return new Response("Add your resume in Profile first.", { status: 404 });
  return pdfResponse(me.resume, `${me.name} Resume`.trim());
}
