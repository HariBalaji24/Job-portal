import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1 className="title">That page does not exist</h1>
      <p className="mt-3">
        <Link href="/jobs" className="link">
          Go to the job list
        </Link>
      </p>
    </>
  );
}
