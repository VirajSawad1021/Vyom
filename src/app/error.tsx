"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Mark } from "@/office/icons";

// A full load on purpose: moving to /shop inside the app does nothing when /shop is the page that failed.
// eslint-disable-next-line @next/next/no-location-assign-relative-destination
const restart = () => location.assign("/shop");

/** Shown in place of a page that failed while it was open. */
export default function Broken({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="sky-top flex min-h-dvh flex-col px-5 md:px-10">
      <header className="mx-auto flex h-16 w-full max-w-[1320px] items-center"><Link href="/" className="flex items-center gap-2 text-[21px] font-semibold tracking-[-0.018em]"><Mark size={25} />Vyom</Link></header>
      <main role="alert" className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col justify-center pb-28 pt-10">
        <h1 className="max-w-[14ch] t-hero">This page stopped working</h1>
        <p className="mt-6 max-w-[44ch] t-lead">Try again, or open Vyom from the start.</p>
        <div className="mt-9 flex flex-wrap gap-3">
          <button type="button" className="btn btn-go big" onClick={() => retry()}>Try again</button>
          <button type="button" className="btn big" onClick={restart}>Open Vyom</button>
        </div>
      </main>
    </div>
  );
}
