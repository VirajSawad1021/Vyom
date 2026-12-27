import Link from "next/link";
import { Apart } from "@/home/Apart";
import { Ask } from "@/home/Ask";
import { Connect } from "@/home/Connect";
import { Cube } from "@/home/Cube";
import { Landing } from "@/home/Landing";
import { Reveal } from "@/home/Reveal";
import { River } from "@/home/River";
import { Tunnel } from "@/home/Tunnel";
import { Works } from "@/home/Works";
import { BACKEND } from "@/lib/edition";
import { Mark } from "@/office/icons";

const QUESTIONS = [
  ["Does Vyom place orders for me?", "No. It writes the list and explains it. You check it and order from your supplier yourself."],
  ["What does it need from me?", "An Excel or CSV file with one row for each sale and a heading on each column. Most tills, billing apps and spreadsheets can export one. To plan cash and restocking as well, it needs your cash, your next bill and a stock count."],
  ["What if I don't have a till?", "If customers pay you by QR or wallet, open the statement as Excel or CSV. Vyom counts the payments you received, by day and time, but it can't know which items they were for. To see items, say or type what you sold, the way you would tell someone: \"5 tea at 20, 2 momo at 150\". Or take a photo of a bill. Vyom turns either into lines, and you check them before they count. It needs an account, so the sales are kept."],
  ["Which businesses does it work for?", "Any small or medium business whose sales can be put in a table: a café, a grocery, a salon, a clothes shop. The cash and restocking plan is built for businesses that hold stock."],
  ["Where does my file go?", BACKEND ? "Without an account, the file stays in your browser and is gone when you close the page. For a file of fourteen weeks or more, its daily totals, without names or dates, go to Vyom's forecaster, which doesn't keep them. If you create an account, your files and cash plan are saved in Vyom's database, and no other business can open them. Your own AI can, if you give it your key. You can delete a file, or everything, at any time." : "Nowhere. It is read inside your browser and is gone when you close or refresh the page."],
  ["Does it use AI?", BACKEND ? "In a few places. With fourteen weeks of sales or more, a model trained on your own past can forecast your next week, if it beats a simple average. AI also reads bill photos, handles speech, and rewords questions Vyom can't follow. And you can connect Claude or another AI, which asks Vyom for the figures. Everything else is worked out by calculation, and the agent in the app follows written rules, so the answers are the same every time." : "You can connect Claude or another AI, which asks Vyom for the figures. Everything else is worked out by calculation, and the agent in the app follows written rules, so the answers are the same every time."],
  ["Can it tell when a courier will pay?", "No, and it doesn't pretend to. A payout counts only after you say it arrived. You can test a date to see what would change."],
  ["Is this ready to use?", BACKEND ? "This is an early version that runs on one computer. You can create an account, add your own files and keep a cash plan. The four sample businesses are made up, and refreshing the page starts them again." : "This is an early version that runs on one computer. You can try the four sample businesses, which are made up, or open your own file. Nothing is saved, and refreshing the page starts again."],
];

export default function Page() {
  return (
    <>
      <header data-header className="page-head on-dark fixed inset-x-0 top-0 z-40 pb-4">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center px-5 md:px-10">
          <Link href="/" className="flex items-center gap-2 text-[21px] font-semibold tracking-[-0.018em]"><Mark size={25} />Vyom</Link>
          <nav aria-label="Page" className="ml-10 hidden gap-7 text-[15px] opacity-75 md:flex">{[["#shops", "Any business"], ["#how", "How it works"], ["#ask", "Agent"], ["#cash", "Cash"], ["#connect", "Connect your AI"], ["#questions", "Questions"]].map(([h, n]) => <a key={h} href={h} className="hover:underline">{n}</a>)}</nav>
          <Link href="/shop" className="page-head-button ml-auto flex h-10 items-center rounded-full px-5 text-[15px] font-semibold transition-[transform,background-color,color] active:scale-[0.98]">Open Vyom</Link>
        </div>
      </header>
      <Reveal />
      <main>
        <Landing />
        <River />
        <Cube />
        <Works />
        <Ask />
        <Apart />
        <Connect />
        <section id="questions" className="mx-auto grid max-w-[1320px] gap-10 px-5 py-28 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:px-10 md:py-40">
          <h2 data-split className="self-start t-title">Questions</h2>
          <div data-rows>{QUESTIONS.map(([q, a]) => <details key={q} className="group border-b border-ink/12 first:border-t"><summary className="flex list-none items-center justify-between gap-6 py-5 t-item [&::-webkit-details-marker]:hidden">{q}<span aria-hidden className="text-[26px] font-normal leading-none text-faint transition-transform duration-300 group-open:rotate-45">+</span></summary><p className="max-w-[54ch] pb-6 text-[17px] leading-[1.5] text-dim">{a}</p></details>)}</div>
        </section>
        <Tunnel />
      </main>
      <footer className="mx-auto flex max-w-[1320px] flex-col gap-2 px-5 py-8 text-[14px] text-dim md:flex-row md:justify-between md:px-10"><p>Vyom is an early preview. The four sample businesses are made up.</p><p>Vyom never places an order for you. <Link href="/privacy" className="font-semibold text-ink underline underline-offset-4">Privacy</Link></p></footer>
    </>
  );
}
