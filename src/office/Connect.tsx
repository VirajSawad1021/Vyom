"use client";

import { useState, useSyncExternalStore } from "react";
import { BACKEND } from "@/lib/edition";
import { DATA_TOOLS } from "@/lib/explore";
import { TOOLS } from "@/lib/tools";
import { Icon } from "./icons";
import { call, useShop } from "./store";
import { Btn, cx } from "./ui";

const ALL: { name: string; title: string; about: string; example: Record<string, unknown> }[] = [...DATA_TOOLS, ...TOOLS];
export const useOrigin = () => useSyncExternalStore(() => () => {}, () => location.origin, () => "");
type Reply = { line: string; json: string; ms: number };

/** Sends the same message an outside AI would send, to the same address. */
export async function callTool(name: string, args: Record<string, unknown>, key?: string): Promise<Reply> {
  const start = performance.now();
  const r = await fetch("/api/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
  const body = await r.json(), text: string = body.result?.content?.[0]?.text ?? body.error?.message ?? "No answer.", at = text.indexOf("\n\n");
  let json = "";
  try { json = JSON.stringify(JSON.parse(text.slice(at + 2)), null, 2); } catch { /* A refusal has no data, only a reason. */ }
  return { line: at < 0 ? text : text.slice(0, at), json, ms: Math.round(performance.now() - start) };
}

function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return <div className="flex items-center gap-3 rounded-[16px] bg-night py-3 pl-5 pr-3 text-white"><code className="min-w-0 flex-1 break-all py-1 font-mono text-[15px] leading-[23px]">{text}</code><button type="button" aria-label={label} onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1600); })} className="h-10 shrink-0 rounded-full bg-white px-4.5 text-[15px] font-semibold text-ink">{done ? "Copied" : "Copy"}</button></div>;
}

/** Three steps: get a key, add Vyom to your AI, and ask. */
export function Connect() {
  const { home, setKey, setSigning, tell } = useShop(), [fresh, setFresh] = useState(""), [at, setAt] = useState<number | null>(null), [got, setGot] = useState<Reply | null>(null), [busy, setBusy] = useState(false), url = `${useOrigin()}/api/mcp`, own = !!fresh;
  const run = async (i: number) => { if (at === i) return setAt(null); setAt(i); setBusy(true); setGot(null); const x = { ...ALL[i].example }; if (own) for (const k of ["shop", "measure", "by", "and", "payout_arrives_on"]) delete x[k]; try { setGot(await callTool(ALL[i].name, x, fresh || undefined)); } catch { setGot({ line: "The server did not answer. Try again.", json: "", ms: 0 }); } setBusy(false); };
  const make = async () => { try { const { key } = await call<{ key: string }>("POST", "key"); setFresh(key); setKey(key.slice(-4)); setAt(null); } catch (e) { tell((e as Error).message, { bad: true }); } };
  const drop = async () => { try { await call("DELETE", "key"); setFresh(""); setKey(null); setAt(null); tell("The key is off. Any AI using it can no longer read your business's data."); } catch (e) { tell((e as Error).message, { bad: true }); } };
  const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => <li className="grid gap-x-6 gap-y-3 md:grid-cols-[44px_minmax(0,1fr)]"><span className="grid h-11 w-11 place-items-center rounded-full bg-white text-[18px] font-semibold text-go shadow-[0_0_0_1.5px_#bcc7db]">{n}</span><div className="min-w-0 pt-1.5"><h2 className="text-[22px] font-semibold leading-[30px] tracking-[-0.014em]">{title}</h2><div className="mt-2 text-[16px] leading-[25px]">{children}</div></div></li>;
  return (
    <div className="mx-auto max-w-[820px] px-5 pb-20 pt-6 md:px-8 md:pt-10">
      <h1 className="text-[clamp(32px,4.2vw,56px)] font-semibold leading-[1.05] tracking-[-0.022em]">Let your own AI ask Vyom</h1>
      <p className="mt-4 max-w-[54ch] text-[18px] leading-[27px] text-dim">Claude, or any AI that speaks MCP, can look through your business&rsquo;s data and answer with worked-out figures. It can only read, and change nothing.</p>
      <ol className="mt-12 space-y-12">
        {BACKEND && Step({ n: 1, title: "Get your key", children: !home ? <><p className="max-w-[56ch] text-dim">The key lets your AI read the files and cash plan saved in your account. Without one, it can only use the four samples or a table you paste.</p><Btn go className="big mt-4" onClick={() => setSigning("new")}>Create an account to get a key</Btn></>
          : fresh ? <><p className="max-w-[56ch] text-dim">It is in the command below. Copy it now, because Vyom keeps only a scrambled version and can&rsquo;t show it again.</p><button type="button" className="mt-3 font-semibold text-bad hover:underline" onClick={() => void drop()}>Turn this key off</button></>
          : home.key ? <><p className="max-w-[56ch] text-dim">You have a key ending in <b className="font-mono font-semibold text-ink">{home.key}</b>. If you lost it, make a new one. The old one stops working.</p><div className="mt-4 flex flex-wrap items-center gap-5"><Btn className="big" onClick={() => void make()}>Make a new key</Btn><button type="button" className="font-semibold text-bad hover:underline" onClick={() => void drop()}>Turn it off</button></div></>
          : <><p className="max-w-[56ch] text-dim">The key lets your AI read the files and cash plan saved in {home.user.shop}.</p><Btn go className="big mt-4" onClick={() => void make()}>Make my key</Btn></> })}
        {Step({ n: BACKEND ? 2 : 1, title: "Add Vyom to your AI", children: <><p className="mb-3">In Claude Code, run this once:</p><Copy label="Copy the command" text={`claude mcp add --transport http vyom ${url}${fresh ? ` --header "Authorization: Bearer ${fresh}"` : ""}`} /><p className="mt-4 text-dim">In another MCP app, add a server with the address <span className="break-all font-mono text-[15px] text-ink">{url}</span>{home && <> and your key as a bearer token</>}.{/^https?:\/\/(localhost|127\.)/.test(url) && " Vyom runs on your computer, so only apps on this computer can reach it."}</p></> })}
        {Step({ n: BACKEND ? 3 : 2, title: "Ask it anything", children: <ul className="space-y-2 text-[18px] font-medium">{(home ? ["What stands out in my latest sales file?", "How much can I spend today, and on what?", "Compare this month's file with last month's."] : ["When does the café lose the most delivery orders?", "What stands out at the grocery?", "How much can Urban Threads spend today, and on what?"]).map((q) => <li key={q}>&ldquo;{q}&rdquo;</li>)}</ul> })}
      </ol>
      <section className="mt-16">
        <h2 className="text-[22px] font-semibold tracking-[-0.014em]">The seven tools it gets</h2>
        <p className="mt-1 text-[16px] text-dim">Press one to call it for real{own ? ", with your own key" : home?.key ? ", on a sample" : ""}.</p>
        <ul className="mt-3 border-b border-line">{ALL.map((t, i) => (
          <li key={t.name} className="border-t border-line">
            <button type="button" disabled={busy} aria-expanded={i === at} onClick={() => void run(i)} className="flex min-h-[72px] w-full items-center gap-4 py-3 text-left"><span className="min-w-0 flex-1"><b className="text-[17px] font-semibold">{t.title}</b><span className="mt-0.5 block text-[15px] leading-[21px] text-dim">{t.about}</span></span><Icon name="fold" size={20} className={cx("shrink-0 text-dim transition-transform", i === at && "rotate-180")} /></button>
            {i === at && !got && <p className="pb-5 text-[15px] text-dim">Asking</p>}
            {i === at && got && <div className="enter pb-6"><p className="flex gap-2.5 text-[17px] font-medium leading-[24px]"><Icon name="check" size={20} className="mt-0.5 shrink-0 text-go" />{got.line}</p><p className="num mt-1 pl-[30px] text-[15px] text-dim"><code className="font-mono text-[14px]">{t.name}</code> answered in {got.ms} ms</p>{got.json && <pre tabIndex={0} className="mt-3 max-h-[260px] overflow-auto rounded-[14px] bg-wash p-4 font-mono text-[13px] leading-[19px]">{got.json}</pre>}</div>}
          </li>
        ))}</ul>
      </section>
    </div>
  );
}
