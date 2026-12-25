import type { Metadata } from "next";
import Link from "next/link";
import { MORE_PORTALS, searchesFor } from "@/lib/portals";
import { getProfile } from "@/lib/queries";
import { ROLES } from "@/lib/types";

export const metadata: Metadata = { title: "Other portals" };

const CHIP =
  "flex min-h-11 items-center rounded-md px-3 font-medium hover:bg-paper aria-[current=true]:bg-deep aria-[current=true]:text-on-deep";
const ROW = "flex min-h-14 flex-wrap items-center gap-x-3 py-2 text-xl font-semibold underline-offset-4 hover:underline";

export default async function Portals({ searchParams }: PageProps<"/jobs/portals">) {
  const params = await searchParams;
  const me = await getProfile();
  const roles = me.roles.length ? me.roles : ROLES;
  const role = roles.find((r) => r === params.role) ?? roles[0];
  // No city in the address means your first one. "India" means all of it.
  const city = params.city === "India" ? null : (me.cities.find((c) => c === params.city) ?? me.cities[0] ?? null);
  const href = (next: { role?: string; city?: string }) => `/jobs/portals?${new URLSearchParams({ role, city: city ?? "India", ...next })}`;

  return (
    <>
      <h1 className="title">Other portals</h1>
      <p className="mt-2 max-w-prose">
        CareerRadar cannot read jobs from these sites by itself. Search them here, then share the good ones to CareerRadar to get the eligibility check, match score and resume.
      </p>
      <nav aria-label="Role" className="mt-4 flex flex-wrap gap-1">
        {roles.map((r) => (
          <Link key={r} href={href({ role: r })} scroll={false} aria-current={r === role} className={CHIP}>
            {r}
          </Link>
        ))}
      </nav>
      <nav aria-label="City" className="mt-2 flex flex-wrap gap-1 border-t border-line pt-2">
        {[...me.cities, "India"].map((c) => (
          <Link key={c} href={href({ city: c })} scroll={false} aria-current={c === (city ?? "India")} className={CHIP}>
            {c === "India" ? "All India" : c}
          </Link>
        ))}
      </nav>
      <h2 className="heading mt-6 border-b-2 border-ink pb-2">
        {role}, {city ?? "all India"}
      </h2>
      <ul className="divide-y divide-line">
        {searchesFor(role, city).map(({ name, note, url }) => (
          <li key={url}>
            <a href={url} target="_blank" rel="noreferrer" className={ROW}>
              {name} {note && <span className="text-base font-normal text-mute">{note}</span>}
            </a>
          </li>
        ))}
      </ul>
      <h2 className="heading mt-8 border-b-2 border-ink pb-2">Bring a job back</h2>
      <ol className="mt-3 grid max-w-prose list-decimal gap-1 pl-5">
        <li>Open the job in its app or in Chrome and tap Share.</li>
        <li>Pick CareerRadar. It shows there on Android once CareerRadar is installed.</li>
        <li>Paste the job description too, because that is what the checks read.</li>
      </ol>
      <p className="mt-3 max-w-prose text-mute">
        On an iPhone, copy the link and add it in the{" "}
        <Link href="/applications" className="link">
          Tracker
        </Link>
        .
      </p>
      <h2 className="heading mt-8 border-b-2 border-ink pb-2">More portals to search yourself</h2>
      <ul className="gap-x-8 sm:columns-2">
        {MORE_PORTALS.map(([name, url]) => (
          <li key={url} className="break-inside-avoid border-b border-line">
            <a href={url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center py-2 underline-offset-4 hover:underline">
              {name}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
