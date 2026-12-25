import Link from "next/link";

// Every value is printed beside its bar, so no axis or tooltip is needed.

export function Bars({ rows }: { rows: { label: string; value: number; note?: string; href?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="mt-3 grid gap-1">
      {rows.map((r) => (
        <li key={r.label} className="grid min-h-9 grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
          <span className="leading-tight">
            {r.href ? (
              <Link href={r.href} className="underline-offset-4 hover:underline">
                {r.label}
              </Link>
            ) : (
              r.label
            )}
            {r.note && <span className="block text-sm text-mute">{r.note}</span>}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 rounded-r-sm bg-deep" style={{ width: `${(r.value / max) * 85}%` }} aria-hidden="true" />
            <span className="tabular-nums">{r.value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Columns({ rows }: { rows: { label: string; value: number; name: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className="mt-4 flex">
      {rows.map((r) => (
        <li key={r.name} title={`${r.name}: ${r.value}`} className="flex min-w-0 flex-1 flex-col items-center text-sm">
          <span className="flex h-32 w-full flex-col items-center justify-end border-b border-ink px-0.5">
            <span className="tabular-nums">{r.value || ""}</span>
            <span className="w-full max-w-6 rounded-t-sm bg-deep" style={{ height: `${(r.value / max) * 80}%` }} />
          </span>
          <span className="mt-1 text-center leading-tight text-mute">
            <span className="sr-only">{r.name}: {r.value}</span>
            <span aria-hidden="true">{r.label}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
