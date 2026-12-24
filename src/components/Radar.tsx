"use client";

import Link from "next/link";
import { useState, type MouseEvent } from "react";
import type { Role } from "@/lib/types";

export type Blip = {
  id: number;
  title: string;
  companyName: string;
  place: string;
  level: string;
  score: number;
  role: Role;
  internship: boolean;
};

const SECTORS: { name: string; roles: Role[] }[] = [
  { name: "Web and mobile", roles: ["Full stack", "Frontend", "Backend", "Mobile"] },
  { name: "Software", roles: ["Software engineering"] },
  { name: "AI and ML", roles: ["AI and ML"] },
  { name: "Data", roles: ["Data"] },
  { name: "Cloud and security", roles: ["DevOps and cloud", "Security"] },
  { name: "Testing and support", roles: ["QA and testing", "Tech support"] },
];
const ANGLE = 360 / SECTORS.length;
const R = 200;
const GAP = 11;

/** Closer to the centre is a better match. The rim is the lowest score shown. */
const radius = (score: number, rim: number) => 20 + ((100 - score) / (100 - rim)) * (R - 32);

function point(angle: number, r: number) {
  const a = ((angle - 90) * Math.PI) / 180;
  // Rounded so the server and the browser produce identical markup.
  return { x: +(Math.cos(a) * r).toFixed(1), y: +(Math.sin(a) * r).toFixed(1) };
}

/** Places each mark at its score, turning it within its sector until it is clear of the others. */
function layout(blips: Blip[]) {
  const rim = Math.min(90, ...blips.map((b) => Math.floor(b.score / 10) * 10));
  const placed: { blip: Blip; x: number; y: number }[] = [];
  for (const blip of blips) {
    const sector = SECTORS.findIndex((s) => s.roles.includes(blip.role));
    let best = { x: 0, y: 0, room: -1 };
    // Golden ratio steps try the whole sector evenly.
    for (let i = 0; i < 40 && best.room < GAP; i++) {
      const spread = ((blip.id + i) * 0.618034) % 1;
      const at = point(sector * ANGLE + 4 + spread * (ANGLE - 8), radius(blip.score, rim));
      const room = Math.min(...placed.map((p) => Math.hypot(p.x - at.x, p.y - at.y)), Infinity);
      if (room > best.room) best = { ...at, room };
    }
    placed.push({ blip, x: best.x, y: best.y });
  }
  return { rim, placed };
}

export function Radar({ blips }: { blips: Blip[] }) {
  const [selected, setSelected] = useState<Blip | null>(blips[0] ?? null);
  const { rim, placed } = layout(blips);
  const step = rim >= 70 ? 10 : 20;
  const rings = [90, 90 - step, 90 - 2 * step, 90 - 3 * step].filter((score) => score > rim);

  // Marks are small, so a tap picks the nearest one.
  function pickNearest(e: MouseEvent<SVGSVGElement>) {
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const tap = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    let nearest: Blip | null = null;
    let best = 22;
    for (const { blip, x, y } of placed) {
      const distance = Math.hypot(x - tap.x, y - tap.y);
      if (distance < best) [nearest, best] = [blip, distance];
    }
    if (nearest) setSelected(nearest);
  }

  return (
    <div>
      {/* The ranked list beside the radar is the keyboard and screen reader route. */}
      <svg viewBox="-232 -232 464 464" className="block w-full cursor-pointer select-none" aria-hidden="true" onClick={pickNearest}>
        <circle r={R} className="fill-disc" />
        {SECTORS.map((s, i) => {
          const edge = point(i * ANGLE, R);
          return <path key={s.name} d={`M0 0L${edge.x} ${edge.y}`} className="stroke-white/25" />;
        })}
        {rings.map((score) => (
          <g key={score}>
            <circle r={radius(score, rim)} className="fill-none stroke-white/25" />
            <text y={-radius(score, rim) + 13} textAnchor="middle" className="fill-white/80 text-[11px]">
              {score}
            </text>
          </g>
        ))}
        <path d={`M0 0L${point(-40, R).x} ${point(-40, R).y}A${R} ${R} 0 0 1 0 ${-R}Z`} className="sweep fill-[#8fd3ff]/50" />
        {SECTORS.map((s, i) => {
          const mid = (i + 0.5) * ANGLE;
          const flip = mid > 90 && mid < 270;
          const [from, to] = flip ? [mid + ANGLE / 2, mid - ANGLE / 2] : [mid - ANGLE / 2, mid + ANGLE / 2];
          const r = flip ? R + 20 : R + 9;
          const a = point(from, r);
          const b = point(to, r);
          return (
            <g key={s.name}>
              <path id={`arc-${i}`} d={`M${a.x} ${a.y}A${r} ${r} 0 0 ${flip ? 0 : 1} ${b.x} ${b.y}`} fill="none" />
              <text className="fill-ink text-[15px] font-medium">
                <textPath href={`#arc-${i}`} startOffset="50%" textAnchor="middle">
                  {s.name}
                </textPath>
              </text>
            </g>
          );
        })}
        {placed.map(({ blip, x, y }) => {
          return (
            <g key={blip.id} data-blip={blip.id}>
              {blip.id === selected?.id && <circle cx={x} cy={y} r={10} className="fill-none stroke-white" strokeWidth={2} />}
              {/* Shape as well as colour separates internships from jobs. */}
              {blip.internship ? (
                <circle cx={x} cy={y} r={5} fill="#ffbf2b" />
              ) : (
                <rect x={x - 4.5} y={y - 4.5} width={9} height={9} fill="#8fd3ff" />
              )}
            </g>
          );
        })}
      </svg>
      <p className="flex justify-center gap-6 text-mute">
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-full bg-mango ring-1 ring-ink" /> Internship
        </span>
        <span className="flex items-center gap-2">
          <span className="size-3 bg-ice ring-1 ring-ink" /> Job
        </span>
      </p>
      {selected && (
        <Link href={`/jobs/${selected.id}`} aria-live="polite" className="mt-3 flex items-center gap-4 rounded-md bg-paper px-4 py-3 hover:underline">
          <span className="heading">{selected.score}</span>
          <span className="min-w-0">
            <span className="block leading-tight font-semibold">{selected.title}</span>
            <span className="text-mute">
              {selected.companyName}, {selected.place}. {selected.level}
            </span>
          </span>
        </Link>
      )}
    </div>
  );
}
