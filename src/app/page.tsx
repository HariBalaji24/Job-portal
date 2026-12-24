import { RadarFeed } from "@/components/RadarFeed";
import { getFeed } from "@/lib/sources";

// Rescan the job boards at most every 30 minutes.
export const revalidate = 1800;

export default async function Home() {
  return <RadarFeed feed={await getFeed()} />;
}
