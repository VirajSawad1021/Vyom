import type { Metadata } from "next";
import Link from "next/link";
import { Mark } from "@/office/icons";

export const metadata: Metadata = { title: "Page not found" };

/** Shown for any address that doesn't exist. Next.js answers with status 404. */
export default function NotFound() {
  return (
    <div className="sky-top flex min-h-dvh flex-col px-5 md:px-10">
      <header className="mx-auto flex h-16 w-full max-w-[1320px] items-center"><Link href="/" className="flex items-center gap-2 text-[21px] font-semibold tracking-[-0.018em]"><Mark size={25} />Vyom</Link></header>
      <main className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col justify-center pb-28 pt-10">
        <h1 className="max-w-[14ch] t-hero">There&rsquo;s nothing here but sky</h1>
        <p className="mt-6 max-w-[44ch] t-lead">This address doesn&rsquo;t lead to a page. It may be mistyped, or the page may have moved.</p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/shop" className="btn btn-go big">Open Vyom</Link>
          <Link href="/" className="btn big">Go to the home page</Link>
        </div>
      </main>
    </div>
  );
}
