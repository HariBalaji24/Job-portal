import Link from "next/link";

const TABS = { "/applications": "Applications", "/applications/calendar": "Calendar", "/applications/stats": "Stats" };

export function TrackerTabs({ active }: { active: keyof typeof TABS }) {
  return (
    <nav aria-label="Tracker" className="mt-4 mb-6 flex gap-1">
      {Object.entries(TABS).map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={href === active ? "page" : undefined}
          className="flex min-h-11 items-center rounded-md px-3 font-medium hover:bg-paper aria-[current=page]:bg-deep aria-[current=page]:text-on-deep"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
