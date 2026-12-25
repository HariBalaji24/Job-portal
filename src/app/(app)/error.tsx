"use client";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <h1 className="title">This page could not load</h1>
      <p className="mt-3 max-w-prose">The database may be paused or out of reach. Supabase pauses free projects after a week without use, and you can wake one from its dashboard.</p>
      <button type="button" onClick={() => retry()} className="btn btn-main mt-4">
        Try again
      </button>
    </>
  );
}
