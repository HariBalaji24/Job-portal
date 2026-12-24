import type { Metadata } from "next";
import { ProfileForm } from "@/components/ProfileForm";
import { ALL_CITIES } from "@/lib/extract";
import { getProfile } from "@/lib/queries";
import { ALL_SKILLS } from "@/lib/skills";
import { ROLES } from "@/lib/types";

export const metadata: Metadata = { title: "Profile" };

export default async function Settings() {
  return (
    <>
      <h1 className="title">Profile</h1>
      <p className="mt-3 max-w-prose text-mute">
        Eligibility and match scores come from what you enter here. It is stored only in your own database.
      </p>
      <ProfileForm me={await getProfile()} skills={ALL_SKILLS} roles={ROLES} cities={ALL_CITIES} />
    </>
  );
}
