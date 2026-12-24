import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, isValidToken } from "./session.ts";

export async function requireUser() {
  if (!isValidToken((await cookies()).get(COOKIE)?.value)) redirect("/login");
}
