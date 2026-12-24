"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTracked } from "@/lib/store";

export function SiteHeader() {
  const path = usePathname();
  const [tracked] = useTracked();
  const count = Object.keys(tracked).length;
  const link = (href: string, label: string) => (
    <Link
      href={href}
      aria-current={path === href ? "page" : undefined}
      className="px-3 py-2 font-medium underline-offset-8 hover:underline aria-[current=page]:underline aria-[current=page]:decoration-mango aria-[current=page]:decoration-4"
    >
      {label}
    </Link>
  );
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
      <Link href="/" className="text-xl font-bold [font-stretch:85%]">
        Fresher Radar
      </Link>
      <nav className="flex">
        {link("/", "Radar")}
        {link("/my-jobs", count ? `My jobs (${count})` : "My jobs")}
      </nav>
    </header>
  );
}
