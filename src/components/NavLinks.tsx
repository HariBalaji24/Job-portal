"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import "./install";

const LINKS = [
  ["/", "Today", "M12 12 18 6M12 3a9 9 0 1 0 9 9M12 7.5A4.5 4.5 0 1 0 16.5 12"],
  ["/jobs", "Jobs", "M4 8h16v11H4zM9 8V5h6v3M4 13h16"],
  ["/applications", "Tracker", "M5 12.5 10 17.5 19 7"],
  ["/sources", "Sources", "M4 6h16M4 12h16M4 18h10"],
  ["/settings", "Profile", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 3.6-6 8-6s8 2 8 6"],
] as const;

/** A sidebar on a laptop and a bottom bar on a phone. */
export function NavLinks() {
  const path = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 flex justify-around border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:static lg:mt-6 lg:w-full lg:flex-col lg:gap-1 lg:border-0 lg:bg-transparent"
    >
      {LINKS.map(([href, label, icon]) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className="flex min-h-14 flex-1 flex-col items-center justify-center rounded-md px-1 text-[0.9375rem] text-mute hover:text-ink aria-[current=page]:font-semibold aria-[current=page]:text-ink lg:min-h-11 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-base lg:aria-[current=page]:bg-paper"
          >
            <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth={active ? 2.5 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={icon} />
            </svg>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
