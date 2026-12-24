import Link from "next/link";
import { Cube } from "@/home/Cube";
import { Landing } from "@/home/Landing";
import { Reveal } from "@/home/Reveal";
import { Works } from "@/home/Works";
import { Mark } from "@/office/icons";

export default function Page() {
  return (
    <>
      <header data-header className="page-head on-dark fixed inset-x-0 top-0 z-40 pb-4">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center px-5 md:px-10">
          <Link href="/" className="flex items-center gap-2 text-[21px] font-semibold tracking-[-0.018em]"><Mark size={25} />Vyom</Link>
          <nav aria-label="Page" className="ml-10 hidden gap-7 text-[15px] opacity-75 md:flex">{[["#shops", "Any business"], ["#how", "How it works"]].map(([h, n]) => <a key={h} href={h} className="hover:underline">{n}</a>)}</nav>
          <Link href="/shop" className="page-head-button ml-auto flex h-10 items-center rounded-full px-5 text-[15px] font-semibold transition-[transform,background-color,color] active:scale-[0.98]">Open Vyom</Link>
        </div>
      </header>
      <Reveal />
      <main>
        <Landing />
        <Cube />
        <Works />
      </main>
      <footer className="mx-auto flex max-w-[1320px] flex-col gap-2 px-5 py-8 text-[14px] text-dim md:flex-row md:justify-between md:px-10"><p>Vyom is an early preview. The four sample businesses are made up.</p><p>Vyom never places an order for you.</p></footer>
    </>
  );
}
