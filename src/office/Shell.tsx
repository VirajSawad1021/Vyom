"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SHOPS } from "@/lib/shops";
import { BACKEND } from "@/lib/edition";
import type { FileInfo } from "@/lib/home";
import { Chat } from "./Answer";
import { SignIn } from "./SignIn";
import { Icon, Mark, type IconName } from "./icons";
import { useShop } from "./store";
import { cx, Sheet } from "./ui";

const PLACES = [["/shop", "Insights"], ["/shop/dimensions", "Dimensions"], ["/shop/cash", "Cash"], ["/shop/connect", "Connect AI"]] as const;

/** A button with a small panel under it. Escape, or a press anywhere else, closes it. */
function Menu({ label, face, right, children }: { label: string; face: React.ReactNode; right?: boolean; children: (close: () => void) => React.ReactNode }) {
  const [on, setOn] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!on) return;
    const away = (e: PointerEvent) => { if (!ref.current!.contains(e.target as Node)) setOn(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOn(false); ref.current!.querySelector("button")!.focus(); } };
    addEventListener("pointerdown", away); addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", key); };
  }, [on]);
  return <div ref={ref} className="relative min-w-0"><button type="button" aria-label={label} aria-expanded={on} onClick={() => setOn(!on)} className="flex max-w-full items-center">{face}</button>{on && <div className={cx("enter absolute top-[calc(100%+8px)] z-50 w-[min(320px,calc(100vw-32px))] rounded-[14px] bg-white p-2 shadow-[0_0_0_1px_rgb(11_23_56/.07),0_24px_60px_-12px_rgb(11_23_56/.35)]", right ? "right-0" : "left-0 max-sm:-left-11")}>{children(() => setOn(false))}</div>}</div>;
}
const Row = ({ icon, on, children, ...rest }: { icon?: IconName; on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className={cx("flex min-h-11 w-full items-center gap-3 rounded-[9px] px-3 text-left text-[15px] font-medium hover:bg-wash", on && "bg-sky/70 hover:bg-sky")} {...rest}>{icon && <Icon name={icon} size={18} className="shrink-0 text-dim" />}<span className="min-w-0 flex-1 truncate">{children}</span>{on && <Icon name="check" size={17} className="shrink-0 text-go" />}</button>;

/** Which shop is open: the owner's own files first, then the made-up ones. */
function Switcher({ pick }: { pick: () => void }) {
  const { home, space, data, busy, openSample, openFile, openOwn, remove, rename } = useShop(), path = usePathname(), [naming, setNaming] = useState<FileInfo | null>(null);
  const loose = !home && !space.sample && data, title = space.sample ? SHOPS.find((s) => s.id === space.sample)!.name : (path === "/shop/cash" || path === "/shop/connect") && home ? home.user.shop : data?.name ?? (busy ? "Opening" : home?.user.shop ?? "Your business");
  return (
    <>
      <Menu label={`${title}. Change what is open`} face={<span className="flex h-10 min-w-0 items-center gap-2 rounded-full pl-3 pr-2.5 text-[16px] font-semibold hover:bg-ink/6"><span className="truncate">{title}</span>{space.sample && <span className="shrink-0 font-medium text-warn">Sample</span>}<Icon name="fold" size={16} className="shrink-0 text-dim" /></span>}>{(close) => <>
        <p className="px-3 pb-1 pt-1.5 text-[14px] text-dim">Your files</p>
        <div className="max-h-[38vh] overflow-y-auto">
          {home?.files.map((f) => <div key={f.id} className="group flex items-center"><Row icon="list" on={!space.sample && space.file === f.id} onClick={() => { close(); void openFile(f.id); }}>{f.name}</Row><button type="button" aria-label={`Rename ${f.name}`} title="Rename" onClick={() => { close(); setNaming(f); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] text-dim hover:bg-wash"><Icon name="pen" size={16} /></button><button type="button" aria-label={`Delete ${f.name}`} title="Delete" onClick={() => { close(); void remove(f); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] text-dim hover:bg-bad-soft hover:text-bad"><Icon name="bin" size={16} /></button></div>)}
          {loose && <Row icon="list" on onClick={close}>{data.name}</Row>}
        </div>
        <Row icon="plus" onClick={() => { close(); pick(); }}>Add a sales file</Row>
        {space.sample && !home?.files.length && <Row icon="cash" onClick={() => { close(); openOwn(); }}>Start my own plan</Row>}
        <p className="mt-1.5 border-t border-line px-3 pb-1 pt-3 text-[14px] text-dim">Made-up samples</p>
        {SHOPS.map((s) => <Row key={s.id} on={space.sample === s.id} onClick={() => { close(); openSample(s.id); }}>{s.name} <span className="font-normal text-dim">{s.kind}</span></Row>)}
      </>}</Menu>
      {naming && <Sheet title="Rename file" go="Save" close={() => setNaming(null)} start={{ name: naming.name }} asks={[{ id: "name", name: "Name", need: true, wide: true }]} save={(v) => void rename(naming, v.name.trim())} />}
    </>
  );
}

function Account() {
  const { home, signOut, leave, setSigning } = useShop(), [going, setGoing] = useState(false);
  if (!home) return BACKEND && <button type="button" onClick={() => setSigning("back")} className="h-10 shrink-0 rounded-full bg-ink px-4.5 text-[15px] font-semibold text-white transition-transform active:scale-[0.98]">Sign in</button>;
  return (
    <>
      <Menu right label="Your account" face={<span className="grid h-10 w-10 place-items-center rounded-full bg-go text-[16px] font-semibold text-white">{home.user.shop[0].toUpperCase()}</span>}>{(close) => <>
        <div className="px-3 pb-2.5 pt-1.5"><p className="truncate text-[16px] font-semibold">{home.user.shop}</p><p className="truncate text-[14px] text-dim">{home.user.email}</p></div>
        <Row icon="out" onClick={() => { close(); void signOut(); }}>Sign out</Row>
        <Row icon="bin" onClick={() => { close(); setGoing(true); }}>Delete account</Row>
      </>}</Menu>
      {going && <Sheet title="Delete your account" go="Delete everything" close={() => setGoing(false)} start={{ password: "" }} note={`This deletes ${home.user.shop}, its ${home.files.length} saved ${home.files.length === 1 ? "file" : "files"}, its cash plan and its AI key. It can't be undone.`} asks={[{ id: "password", name: "Your password", type: "password", need: true, wide: true }]} save={(v) => leave(v.password)} />}
    </>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { addFile, says, dismiss, signing, side } = useShop(), path = usePathname(), file = useRef<HTMLInputElement>(null), [over, setOver] = useState(false), pick = () => file.current!.click();
  return (
    <div className="office sky-top flex h-dvh flex-col overflow-hidden text-ink" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); void addFile(e.dataTransfer.files[0]); }}>
      <input ref={file} id="sales-file" type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" tabIndex={-1} aria-label="Your sales file" onChange={(e) => { void addFile(e.target.files?.[0]); e.target.value = ""; }} />
      <header className="relative z-40 grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 pt-3 md:h-[72px] md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:px-7 md:pt-0">
        <div className="flex min-w-0 items-center gap-1"><Link href="/" aria-label="Vyom home page" className="shrink-0 p-1.5"><Mark size={26} /></Link><Switcher pick={pick} /></div>
        <nav aria-label="Main" className="row-start-2 mt-2.5 flex rounded-full bg-ink/6 p-1 max-md:col-span-2 md:row-start-auto md:mt-0">{PLACES.map(([to, name]) => <Link key={to} href={to} aria-current={path === to ? "page" : undefined} className={cx("grid h-9 flex-1 place-items-center whitespace-nowrap rounded-full px-2 text-[14px] md:px-5 md:text-[15px] font-semibold transition-colors", path === to ? "bg-white shadow-[0_1px_3px_rgb(11_23_56/.16)]" : "text-dim hover:text-ink")}>{name}</Link>)}</nav>
        <div className="col-start-2 row-start-1 flex justify-end md:col-start-3"><Account /></div>
      </header>
      <div className={cx("flex min-h-0 flex-1", !side && "flex-col")}><main key={path} className="@container relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden">{children}</main>{path !== "/shop/connect" && <Chat />}</div>
      {signing && <SignIn />}
      {over && <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-[20px] border-2 border-dashed border-lit bg-sky/85 text-[24px] font-semibold text-go-2">Drop your sales file here</div>}
      <div aria-live="polite" className={cx("fixed left-1/2 z-50 w-[min(480px,calc(100vw-24px))] -translate-x-1/2", path === "/shop/connect" ? "bottom-6" : side ? "bottom-6" : "bottom-[100px]")}>{says && <div key={says.id} className={cx("enter flex min-h-12 items-center gap-3 rounded-[12px] px-4 py-2.5 text-[15px] font-medium leading-[20px] text-white shadow-[0_12px_32px_rgb(11_23_56/.3)]", says.bad ? "bg-bad" : "bg-night")}>{!says.bad && <Icon name="check" size={18} className="shrink-0 text-[#8fb0ff]" />}<span className="flex-1">{says.text}</span>{says.undo && <button type="button" onClick={says.undo} className="font-semibold underline underline-offset-3">Undo</button>}<button type="button" aria-label="Dismiss" onClick={dismiss} className="opacity-70 hover:opacity-100"><Icon name="x" size={16} /></button></div>}</div>
    </div>
  );
}
