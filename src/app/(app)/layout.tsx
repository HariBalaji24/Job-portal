import Link from "next/link";
import { logout } from "@/app/actions";
import { NavLinks } from "@/components/NavLinks";
import { OfflinePage } from "@/components/OfflinePage";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)]">
      <header className="flex items-center justify-between px-4 py-3 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:items-start lg:py-6 print:hidden">
        <Link href="/" className="heading">
          CareerRadar
        </Link>
        <NavLinks />
        <form action={logout} className="lg:mt-auto">
          <button className="min-h-11 cursor-pointer text-mute hover:underline">Sign out</button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 pt-2 pb-28 lg:px-8 lg:pt-6 lg:pb-16 print:p-0">{children}</main>
      <OfflinePage />
    </div>
  );
}
