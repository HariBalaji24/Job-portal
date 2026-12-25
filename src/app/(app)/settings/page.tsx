import type { Metadata } from "next";
import Link from "next/link";
import { signOutOthers } from "@/app/actions";
import { AlertSwitch } from "@/components/AlertSwitch";
import { ProfileForm } from "@/components/ProfileForm";
import { ALL_CITIES } from "@/lib/extract";
import { ago } from "@/lib/format";
import { BRANCH_NAMES } from "@/lib/requirements";
import { getAlertSetup, getProfile, getSessions } from "@/lib/queries";
import { ALL_SKILLS } from "@/lib/skills";
import { ROLES } from "@/lib/types";

export const metadata: Metadata = { title: "Profile" };

export default async function Settings() {
  const [me, alerts, devices] = await Promise.all([getProfile(), getAlertSetup(), getSessions()]);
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
      <section className="mt-4 rounded-md bg-paper p-4">
        <h2 className="heading">On your phone</h2>
        <p className="mt-1 max-w-prose text-mute">
          Android: open the Chrome menu, then tap Add to home screen or Install app. iPhone: open this site in Safari, tap Share, then Add to Home Screen.
        </p>
      </section>
      <section className="mt-4 rounded-md bg-paper p-4">
        <h2 className="heading">Signed in</h2>
        <ul className="mt-1">
          {devices.map((d) => (
            <li key={d.id}>
              {d.device}, <span className="text-mute">{d.here ? "this device" : `since ${ago(d.createdAt)}`}</span>
            </li>
          ))}
        </ul>
        {devices.length > 1 && (
          <form action={signOutOthers} className="mt-3">
            <button className="btn">Sign out the other devices</button>
          </form>
        )}
      </section>
      <p className="mt-8 max-w-prose text-mute">
        Eligibility and match scores come from what you enter here. It is stored only in your own database.{" "}
        <Link href="/resume" className="link">
          See your resume and download it as a PDF
        </Link>
      </p>
      <ProfileForm me={me} branches={BRANCH_NAMES} skills={ALL_SKILLS} roles={ROLES} cities={ALL_CITIES} />
    </>
  );
}
