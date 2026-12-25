import type { Metadata } from "next";
import Link from "next/link";
import { EventForm, RemoveEvent } from "@/components/EventForm";
import { TrackerTabs } from "@/components/TrackerTabs";
import { addDays, agenda } from "@/lib/agenda";
import { today } from "@/lib/format";
import { getApplications, getEvents } from "@/lib/queries";

export const metadata: Metadata = { title: "Calendar" };

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const weekday = (day: string) => (new Date(day).getUTCDay() + 6) % 7;
const monthName = (month: string) =>
  new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01`));

export default async function Calendar({ searchParams }: PageProps<"/applications/calendar">) {
  const asked = String((await searchParams).month);
  const now = today();
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) ? asked : now.slice(0, 7);
  const items = agenda(await getApplications(), await getEvents()).filter((i) => i.day.startsWith(month));

  const first = `${month}-01`;
  const previous = addDays(first, -1).slice(0, 7);
  const next = addDays(first, 31).slice(0, 7);
  const days = Array.from({ length: 31 }, (_, i) => addDays(first, i)).filter((d) => d.startsWith(month));

  return (
    <>
      <h1 className="title">Tracker</h1>
      <TrackerTabs active="/applications/calendar" />
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="heading">{monthName(month)}</h2>
        <p className="flex items-center gap-4">
          {[previous, next].map((m) => (
            <Link key={m} href={`/applications/calendar?month=${m}`} className="link flex min-h-11 items-center">
              {monthName(m)}
            </Link>
          ))}
        </p>
      </div>
      <div aria-hidden="true" className="hidden grid-cols-7 text-mute md:grid">
        {WEEK.map((d) => (
          <span key={d} className="px-2 py-1">
            {d}
          </span>
        ))}
      </div>
      {items.length === 0 && <p className="border-t border-line py-4 md:hidden">No dates this month.</p>}
      <ol className="md:grid md:grid-cols-7 md:border-b md:border-line">
        {days.map((day) => {
          const list = items.filter((i) => i.day === day);
          return (
            <li
              key={day}
              style={{ "--start": weekday(day) + 1 } as React.CSSProperties}
              className={`flex gap-3 border-t border-line py-2 md:block md:min-h-24 md:px-2 md:first:col-start-(--start) ${list.length ? "" : "max-md:hidden"}`}
            >
              <span
                className={`shrink-0 max-md:w-16 ${day === now ? "font-bold md:inline-flex md:size-7 md:items-center md:justify-center md:rounded-full md:bg-deep md:text-on-deep" : "text-mute"}`}
              >
                <span className="md:hidden">{WEEK[weekday(day)]} </span>
                {Number(day.slice(8))}
                {day === now && <span className="sr-only"> (today)</span>}
              </span>
              <ul className="grid min-w-0 gap-1.5">
                {list.map((i) => (
                  <li key={i.key} className={`leading-snug break-words md:text-[0.9375rem] ${day < now ? "text-mute" : ""}`}>
                    {!i.href ? (
                      i.text
                    ) : i.href.startsWith("/") ? (
                      <Link href={i.href} className="underline underline-offset-4">
                        {i.text}
                      </Link>
                    ) : (
                      <a href={i.href} target="_blank" rel="noopener" className="underline underline-offset-4">
                        {i.text}
                      </a>
                    )}
                    {i.kind === "event" && (
                      <span className="block">
                        <RemoveEvent id={Number(i.key.slice(1))} title={i.text} />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
      <section className="mt-10">
        <h2 className="heading border-b-2 border-ink pb-2">Add a date</h2>
        <p className="mt-3 max-w-prose text-mute">
          Next steps, last dates and follow-ups for jobs you track appear here by themselves. Add anything else, such as a hiring test.
        </p>
        <EventForm key={month} day={month === now.slice(0, 7) ? now : first} />
      </section>
    </>
  );
}
