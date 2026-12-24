"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { callTool, useOrigin } from "@/office/Connect";
import { Icon } from "@/office/icons";
import { cx } from "@/office/ui";

const CALLS = [
  { ask: "What stands out at the salon?", tool: "find_insights", args: { shop: "salon" } },
  { ask: "When does the café lose orders?", tool: "split_data", args: { shop: "cafe", measure: "Cancelled or sent back", by: "Sold through", and: "Time of day" } },
  { ask: "How much can the clothes shop spend?", tool: "safe_to_spend", args: {} },
];
type Got = { line: string; ms: number };

/** Three questions sent to the page's own MCP server, the way any outside AI would send them. */
export function Connect() {
  const root = useRef<HTMLDivElement>(null), [got, setGot] = useState<(Got | null)[]>([]), url = `${useOrigin()}/api/mcp`, started = useRef(false);
  const play = async () => {
    setGot([null]);
    for (let i = 0; i < CALLS.length; i++) {
      const [r] = await Promise.all([callTool(CALLS[i].tool, CALLS[i].args).catch(() => ({ line: "The server did not answer.", ms: 0 })), new Promise((ok) => setTimeout(ok, 900))]);
      setGot((o) => [...o.slice(0, i), r, ...(i < CALLS.length - 1 ? [null] : [])]);
      await new Promise((ok) => setTimeout(ok, 500));
    }
  };
  const latest = useRef(play);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !started.current) { started.current = true; io.disconnect(); void latest.current(); } }, { threshold: 0.4 });
    io.observe(root.current!);
    return () => io.disconnect();
  }, []);
  return (
    <section id="connect" className="mx-auto grid max-w-[1320px] items-center gap-x-16 gap-y-12 px-5 py-28 md:px-10 md:py-40 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <div>
        <h2 data-split className="max-w-[12ch] t-title">Or let your own AI ask</h2>
        <p className="mt-5 max-w-[38ch] t-lead">Vyom is an MCP server. Add it to Claude, or any AI that speaks MCP, and it gets seven tools for exploring a business&rsquo;s data. It answers with worked-out figures instead of a guess.</p>
        <p className="mt-7 max-w-full break-all rounded-[14px] bg-raise px-5 py-4 font-mono text-[14px] leading-[22px]">claude mcp add --transport http vyom {url}</p>
        <Link href="/shop/connect" className="mt-6 inline-flex items-center gap-1.5 text-[17px] font-semibold hover:underline">See all seven tools<Icon name="arrow" size={18} /></Link>
      </div>
      <div ref={root} data-tilt className="min-h-[540px] rounded-[28px] bg-night p-6 text-white md:p-9">
        <ol className="space-y-7" aria-live="polite">{CALLS.slice(0, got.length).map((c, i) => (
          <li key={c.tool} className="enter">
            <p className="text-[18px] font-semibold leading-[24px]">{c.ask}</p>
            <p className="mt-2.5 flex min-w-0 items-center gap-2.5 font-mono text-[14px] text-white/70"><span className={cx("grid h-5 w-5 shrink-0 place-items-center rounded-full", got[i] ? "bg-lit text-white" : "border-2 border-white/25 border-t-white motion-safe:animate-spin")}>{got[i] && <Icon name="check" size={12} />}</span><span className="truncate">{c.tool}({Object.keys(c.args).length ? JSON.stringify(c.args) : ""})</span>{got[i] && <span className="num ml-auto shrink-0 font-sans">{got[i]!.ms} ms</span>}</p>
            {got[i] && <p className="enter mt-2.5 rounded-[12px] bg-night-2 px-4 py-3 text-[16px] leading-[23px]">{got[i]!.line}</p>}
          </li>
        ))}</ol>
        {got.length === CALLS.length && got.at(-1) && <button type="button" onClick={() => void play()} className="enter mt-7 text-[15px] font-semibold underline underline-offset-4">Ask the server again</button>}
      </div>
    </section>
  );
}
