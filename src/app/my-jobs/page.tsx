import type { Metadata } from "next";
import { Tracker } from "@/components/Tracker";

export const metadata: Metadata = { title: "My jobs | Fresher Radar" };

export default function MyJobs() {
  return <Tracker />;
}
