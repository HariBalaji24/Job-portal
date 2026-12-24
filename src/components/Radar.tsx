"use client";

import type { MouseEvent } from "react";
import { hoursBetween } from "@/lib/format";
import { CATEGORIES, type Category, type Job } from "@/lib/types";

const R = 200;
// Distance from the centre is time since posting.
const RINGS = [
  { hours: 24, r: 62, label: "1 day" },
  { hours: 24 * 7, r: 116, label: "1 week" },
  { hours: 24 * 30, r: 162, label: "1 month" },
  { hours: 24 * 90, r: R, label: "3 months" },
];
const SECTOR = 360 / CATEGORIES.length;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 2 ** 32;
}

function point(angle: number, r: number) {
  const a = ((angle - 90) * Math.PI) / 180;
  // Rounded so server and browser render identical markup.
  return { x: +(Math.cos(a) * r).toFixed(1), y: +(Math.sin(a) * r).toFixed(1) };
}

function place(job: Job, fetchedAt: string) {
  const hours = hoursBetween(job.postedAt, fetchedAt);
  let inner = { hours: 0, r: 18 };
  let r = R - 6;
  for (const ring of RINGS) {
    if (hours <= ring.hours) {
      r = inner.r + ((hours - inner.hours) / (ring.hours - inner.hours)) * (ring.r - inner.r);
      break;
    }
    inner = ring;
  }
  const sector = CATEGORIES.indexOf(job.category);
  return point(sector * SECTOR + 6 + hash(job.id) * (SECTOR - 12), Math.min(r, R - 6));
}

type Props = {
  jobs: Job[];
  fetchedAt: string;
  selectedId: string | null;
  category: Category | "";
  onSelect: (job: Job) => void;
  onCategory: (category: Category | "") => void;
};

export function Radar({ jobs, fetchedAt, selectedId, category, onSelect, onCategory }: Props) {
  // Marks can overlap, so a tap picks the nearest one instead of the topmost.
  // Handled while capturing, so a tap on a mark does not also pick a field.
  function pickNearest(e: MouseEvent<SVGSVGElement>) {
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const tap = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    let nearest: Job | null = null;
    let best = 14;
    for (const job of jobs) {
      const { x, y } = place(job, fetchedAt);
      const distance = Math.hypot(x - tap.x, y - tap.y);
      if (distance < best) [nearest, best] = [job, distance];
    }
    if (nearest) {
      e.stopPropagation();
      onSelect(nearest);
    }
  }

  return (
    // The job list next to the radar is the keyboard and screen reader route.
    <svg viewBox="-250 -232 500 464" className="block w-full select-none" aria-hidden="true" onClickCapture={pickNearest}>
      <circle r={R} className="fill-deep" />
      {CATEGORIES.map((c, i) => {
        const a = point(i * SECTOR, R);
        const b = point((i + 1) * SECTOR, R);
        return (
          <path
            key={c}
            d={`M0 0L${a.x} ${a.y}A${R} ${R} 0 0 1 ${b.x} ${b.y}Z`}
            className={`cursor-pointer stroke-white/20 ${c === category ? "fill-white/15" : "fill-transparent hover:fill-white/5"}`}
            onClick={() => onCategory(c === category ? "" : c)}
          />
        );
      })}
      {RINGS.map((ring) => (
        <g key={ring.label} className="pointer-events-none">
          <circle r={ring.r} className="fill-none stroke-white/30" />
          <text y={-ring.r + 13} textAnchor="middle" className="fill-white/80 text-[11px]">
            {ring.label}
          </text>
        </g>
      ))}
      <path
        d={`M0 0L${point(-40, R).x} ${point(-40, R).y}A${R} ${R} 0 0 1 0 ${-R}Z`}
        className="sweep pointer-events-none fill-ice/50"
      />
      {CATEGORIES.map((c, i) => {
        const mid = (i + 0.5) * SECTOR;
        const flip = mid > 90 && mid < 270;
        const [from, to] = flip ? [mid + SECTOR / 2, mid - SECTOR / 2] : [mid - SECTOR / 2, mid + SECTOR / 2];
        const r = flip ? R + 20 : R + 9;
        const a = point(from, r);
        const b = point(to, r);
        return (
          <g key={c}>
            <path id={`arc-${i}`} d={`M${a.x} ${a.y}A${r} ${r} 0 0 ${flip ? 0 : 1} ${b.x} ${b.y}`} fill="none" />
            <text
              className={`cursor-pointer fill-ink text-[15px] ${c === category ? "font-bold" : "font-medium"}`}
              onClick={() => onCategory(c === category ? "" : c)}
            >
              <textPath href={`#arc-${i}`} startOffset="50%" textAnchor="middle">
                {c}
              </textPath>
            </text>
          </g>
        );
      })}
      {jobs.map((job) => {
        const { x, y } = place(job, fetchedAt);
        const selected = job.id === selectedId;
        return (
          <g key={job.id} className="cursor-pointer">
            <title>{`${job.title}, ${job.company}`}</title>
            {selected && <circle cx={x} cy={y} r={10} className="fill-none stroke-white" strokeWidth={2} />}
            {/* Shape as well as colour separates internships from jobs. */}
            {job.internship ? (
              <circle cx={x} cy={y} r={5} className="fill-mango" />
            ) : (
              <rect x={x - 4.5} y={y - 4.5} width={9} height={9} className="fill-ice" />
            )}
          </g>
        );
      })}
    </svg>
  );
}
