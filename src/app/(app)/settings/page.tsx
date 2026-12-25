import type { Metadata } from "next";
import Link from "next/link";
import { AlertSwitch } from "@/components/AlertSwitch";
import { ProfileForm } from "@/components/ProfileForm";
import { ALL_CITIES, BRANCH_NAMES } from "@/lib/extract";
import { getAlertSetup, getProfile } from "@/lib/queries";
import { ALL_SKILLS } from "@/lib/skills";
import { ROLES } from "@/lib/types";

export const metadata: Metadata = { title: "Profile" };

export default async function Settings() {
  const [me, alerts] = await Promise.all([getProfile(), getAlertSetup()]);
  return (
    <>
      <h1 className="title">Profile</h1>
      <section className="mt-6 rounded-md bg-paper p-4">
        <h2 className="heading">Alerts</h2>
        <p className="mt-1 max-w-prose text-mute">
          New jobs that match, and dates that are close. Never between 10 at night and 8 in the morning.
        </p>
        <AlertSwitch {...alerts} />
      </section>
      <p className="mt-8 max-w-prose text-mute">
        Eligibility and match scores come from what you enter here. It is stored only in your own database.{" "}
        <Link href="/resume" className="link">
          See your resume and save it as a PDF
        </Link>
      </p>
      <ProfileForm me={me} branches={BRANCH_NAMES} skills={ALL_SKILLS} roles={ROLES} cities={ALL_CITIES} />
    </>
  );
}
