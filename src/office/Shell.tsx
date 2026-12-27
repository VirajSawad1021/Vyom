"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { SHOPS } from "@/lib/shops";
import { BACKEND } from "@/lib/edition";
import type { FileInfo } from "@/lib/home";
import { UNNAMED } from "@/lib/home";
import { judges, RECORDS, type Book, type Role } from "@/lib/records";
import { Chat } from "./Answer";
import { Call } from "./Call";
import { Payments } from "./Payments";
import { Records } from "./Records";
import { SignIn } from "./SignIn";
import { Icon, Mark, type IconName } from "./icons";
import { call, useShop } from "./store";
import { LEAST, MENU, MOST, pulled, USUAL, wideText, type Wide } from "@/lib/menu";
import { Chats } from "./Chats";
import { Grip } from "./Grip";
import { cx, Sheet } from "./ui";

/** Looking at the sales, then looking after the money, then the outside. */
const GROUPS: (readonly [to: string, name: string, icon: IconName])[][] = [[["/shop", "Today", "home"], ["/shop/insights", "Insights", "chart"], ["/shop/dimensions", "Dimensions", "cube"], ["/shop/ask", "Ask", "spark"]], [["/shop/cash", "Cash", "cash"], ["/shop/records", "Records", "list"]], [["/shop/connect", "Connect AI", "plug"]]], PLACES = GROUPS.flat();
/** What each person can open. Staff only add sales, and a manager also sees what they show. */
const OPEN: Record<Role, readonly string[]> = { owner: PLACES.map(([to]) => to), manager: ["/shop", "/shop/insights", "/shop/dimensions", "/shop/ask", "/shop/records"], staff: ["/shop/records"] };

/** A button with a small panel under it. Escape, or a press anywhere else, closes it. */
function Menu({ label, face, right, up, children }: { label: string; face: React.ReactNode; right?: boolean; /** Opens upwards beside the menu on a wide screen. */ up?: boolean; children: (close: () => void) => React.ReactNode }) {
  const [on, setOn] = useState(false), ref = useRef<HTMLDivElement>(null), id = useId();
  // Closing from inside the panel leaves the press on the button that opened it, so the keyboard has somewhere to carry on from.
  const shut = useCallback(() => { setOn(false); document.getElementById(id)?.focus(); }, [id]);
  useEffect(() => {
    if (!on) return;
    const box = ref.current!, away = (e: PointerEvent) => { if (!box.contains(e.target as Node)) setOn(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") shut(); },
      // Tab past the last item and the panel would be left open over the page.
      left = (e: FocusEvent) => { if (e.relatedTarget && !box.contains(e.relatedTarget as Node)) setOn(false); };
    addEventListener("pointerdown", away); addEventListener("keydown", key); box.addEventListener("focusout", left);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", key); box.removeEventListener("focusout", left); };
  }, [on, shut]);
  return <div ref={ref} className="relative min-w-0"><button id={id} type="button" aria-label={label} aria-expanded={on} onClick={() => setOn(!on)} className="flex w-full max-w-full items-center">{face}</button>{on && <div className={cx("enter absolute z-50 w-[min(320px,calc(100vw-32px))] rounded-[14px] bg-white p-2 shadow-[0_0_0_1px_rgb(11_23_56/.07),0_24px_60px_-12px_rgb(11_23_56/.35)]", right ? "right-0" : "left-0 max-sm:-left-16", up ? "max-lg:top-[calc(100%+8px)] lg:bottom-[calc(100%+8px)] lg:left-0 lg:right-auto" : "top-[calc(100%+8px)]")}>{children(shut)}</div>}</div>;
}
const Row = ({ icon, on, children, ...rest }: { icon?: IconName; on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className={cx("flex min-h-11 w-full items-center gap-3 rounded-[9px] px-3 text-left text-[15px] font-medium hover:bg-wash", on && "bg-sky/70 hover:bg-sky")} {...rest}>{icon && <Icon name={icon} size={18} className="shrink-0 text-dim" />}<span className="min-w-0 flex-1 truncate">{children}</span>{on && <Icon name="check" size={17} className="shrink-0 text-go" />}</button>;

/** Which shop is open: the owner's own files first, then the made-up ones. */
function Switcher({ pick }: { pick: () => void }) {
  const { home, space, data, busy, openSample, openFile, openOwn, remove, rename } = useShop(), path = usePathname(), [naming, setNaming] = useState<FileInfo | null>(null);
  const loose = !home && !space.sample && data, title = space.sample ? SHOPS.find((s) => s.id === space.sample)!.name : (path === "/shop/cash" || path === "/shop/connect" || path === "/shop/records") && home ? home.user.shop : data?.name ?? (busy ? "Opening" : home?.user.shop ?? "Your business");
  const owner = !home || home.user.role === "owner";
  if (home?.user.role === "staff") return <span className="block truncate pl-2 text-[16px] font-semibold lg:group-data-fold/menu:hidden">{home.user.shop}</span>;
  return (
    <>
      <Menu label={`${title}. Change what is open`} face={<span className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-full pl-3 pr-2.5 text-[16px] font-semibold leading-[21px] hover:bg-ink/6 lg:rounded-[11px] lg:bg-white lg:py-2 lg:shadow-[0_0_0_1px_var(--color-line)] lg:group-data-fold/menu:justify-center lg:group-data-fold/menu:px-0"><span aria-hidden className="hidden text-[17px] lg:group-data-fold/menu:block">{title[0].toUpperCase()}</span><span className="flex min-w-0 gap-2 text-left lg:block lg:flex-1 lg:group-data-fold/menu:hidden"><span className="block truncate">{title}</span>{space.sample && <span className="shrink-0 font-medium text-warn lg:block lg:text-[13px] lg:leading-[17px]">Sample<span className="sr-only lg:not-sr-only"> business</span></span>}</span><Icon name="fold" size={16} className="shrink-0 text-dim lg:group-data-fold/menu:hidden" /></span>}>{(close) => <>
        <p className="px-3 pb-1 pt-1.5 text-[14px] text-dim">Your files</p>
        <div className="max-h-[38vh] overflow-y-auto">
          {home?.files.map((f) => <div key={f.id} className="group flex items-center"><Row icon="list" on={!space.sample && space.file === f.id} onClick={() => { close(); void openFile(f.id); }}>{f.name}</Row>{f.id !== RECORDS && <><button type="button" aria-label={`Rename ${f.name}`} title="Rename" onClick={() => { close(); setNaming(f); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] text-dim hover:bg-wash"><Icon name="pen" size={16} /></button><button type="button" aria-label={`Delete ${f.name}`} title="Delete" onClick={() => { close(); void remove(f); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] text-dim hover:bg-bad-soft hover:text-bad"><Icon name="bin" size={16} /></button></>}</div>)}
          {loose && <Row icon="list" on onClick={close}>{data.name}</Row>}
        </div>
        {owner && <Row icon="plus" onClick={() => { close(); pick(); }}>Add a sales file</Row>}
        {owner && space.sample && !home?.files.length && <Row icon="cash" onClick={() => { close(); openOwn(); }}>Start my own plan</Row>}
        <p className="mt-1.5 border-t border-line px-3 pb-1 pt-3 text-[14px] text-dim">Made-up samples</p>
        {SHOPS.map((s) => <Row key={s.id} on={space.sample === s.id} onClick={() => { close(); openSample(s.id); }}>{s.name} <span className="font-normal text-dim">{s.kind}</span></Row>)}
      </>}</Menu>
      {naming && <Sheet title="Rename file" go="Save" close={() => setNaming(null)} start={{ name: naming.name }} asks={[{ id: "name", name: "Name", need: true, wide: true }]} save={(v) => void rename(naming, v.name.trim())} />}
    </>
  );
}

function Account() {
  const { home, signOut, leave, nameShop, setSigning } = useShop(), [going, setGoing] = useState(false), [naming, setNaming] = useState(home?.user.role === "owner" && home.user.shop === UNNAMED);
  if (!home) return BACKEND && <button type="button" onClick={() => setSigning("back")} aria-label="Sign in" title="Sign in" className="h-10 shrink-0 rounded-full bg-ink px-4.5 text-[15px] font-semibold text-white transition-transform active:scale-[0.98] lg:w-full lg:group-data-fold/menu:px-0"><span className="lg:group-data-fold/menu:hidden">Sign in</span><Icon name="out" size={18} className="mx-auto hidden lg:group-data-fold/menu:block" /></button>;
  return (
    <>
      <Menu right up label="Your account" face={<span className="flex min-w-0 items-center gap-3 text-left lg:rounded-[12px] lg:p-2 lg:pr-4 lg:hover:bg-ink/5 lg:group-data-fold/menu:p-0.5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-go text-[16px] font-semibold text-white lg:h-9 lg:w-9 lg:text-[15px]">{home.user.shop[0].toUpperCase()}</span><span className="hidden min-w-0 lg:block lg:group-data-fold/menu:hidden"><b className="block truncate text-[14px] font-semibold leading-[19px]">{home.user.shop}</b><span className="block truncate text-[13px] leading-[17px] text-dim">{home.user.role === "owner" ? "Owner" : home.user.name}</span></span></span>}>{(close) => <>
        <div className="px-3 pb-2.5 pt-1.5"><p className="truncate text-[16px] font-semibold">{home.user.shop}</p><p className="truncate text-[14px] text-dim">{home.user.role === "owner" ? "" : `${home.user.name}, ${home.user.role}. `}{home.user.email}</p></div>
        {home.user.role === "owner" && <Row icon="pen" onClick={() => { close(); setNaming(true); }}>Rename business</Row>}
        <Row icon="out" onClick={() => { close(); void signOut(); }}>Sign out</Row>
        <Row icon="bin" onClick={() => { close(); setGoing(true); }}>Delete account</Row>
      </>}</Menu>
      {naming && <Sheet title={home.user.shop === UNNAMED ? "What is your business called?" : "Rename business"} go="Save" close={() => setNaming(false)} start={{ shop: home.user.shop === UNNAMED ? "" : home.user.shop }} asks={[{ id: "shop", name: "Business name", need: true, wide: true }]} save={(v) => nameShop(v.shop)} />}
      {going && <Sheet title="Delete your account" go={home.user.role === "owner" ? "Delete everything" : "Delete my sign-in"} close={() => setGoing(false)} start={{ password: "" }} note={home.user.role !== "owner" ? "This deletes your sign-in. The sales you added, and the history of what you did, stay with the business." : `This deletes ${home.user.shop}, its ${home.files.length} saved ${home.files.length === 1 ? "file" : "files"}, its sales records and their history, its team's sign-ins, its cash plan and its AI key. It can't be undone.`} asks={home.user.google ? [] : [{ id: "password", name: "Your password", type: "password", need: true, wide: true }]} save={(v) => leave(v.password)} />}
    </>
  );
}

/** Where to go. Beside the page on a wide screen, and behind the menu button on a smaller one. */
function Places({ here, may, went }: { here: string; may: readonly string[]; went?: () => void }) {
  const { waiting } = useShop();
  return <nav aria-label="Main" className="space-y-3">{GROUPS.map((g) => g.filter(([to]) => may.includes(to))).filter((g) => g.length).map((g, i) => <ul key={g[0][0]} className={cx("space-y-0.5", i > 0 && "border-t border-ink/8 pt-3")}>{g.map(([to, name, icon]) => <li key={to}><Link href={to} onClick={went} aria-current={here === to ? "page" : undefined} title={name} className={cx("relative flex h-11 items-center gap-3 rounded-[11px] px-3 text-[15px] lg:h-10 lg:group-data-fold/menu:justify-center lg:group-data-fold/menu:px-0 font-semibold transition-colors", here === to ? "bg-go text-white" : "text-[#33405e] hover:bg-ink/6 hover:text-ink")}><Icon name={icon} size={20} className="shrink-0" /><span className="truncate lg:group-data-fold/menu:sr-only">{name}</span>{to === "/shop/records" && waiting > 0 && <span className={cx("num ml-auto grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[13px] lg:group-data-fold/menu:absolute lg:group-data-fold/menu:-right-0.5 lg:group-data-fold/menu:-top-1 lg:group-data-fold/menu:h-5 lg:group-data-fold/menu:min-w-5 lg:group-data-fold/menu:px-1 lg:group-data-fold/menu:text-[12px]", here === to ? "bg-white text-go" : "bg-warn-soft text-warn")}><span className="sr-only">Waiting: </span>{waiting > 99 ? "99+" : waiting}</span>}</Link></li>)}</ul>)}</nav>;
}
/** The same places on a phone, over the page. */
function Drawer({ here, may, close }: { here: string; may: readonly string[]; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!, wide = matchMedia("(min-width: 1024px)"); if (!d.open) d.showModal(); wide.addEventListener("change", close); return () => wide.removeEventListener("change", close); }, [close]);
  return <dialog ref={ref} onClose={close} onClick={(e) => e.target === ref.current && close()} aria-label="Menu" className="office sheet-left fixed inset-y-0 left-0 h-dvh w-[min(300px,84vw)] bg-page p-3 shadow-[16px_0_48px_rgb(11_23_56/.18)]"><div className="mb-3 flex items-center justify-between pl-1.5"><Link href="/" aria-label="Vyom home page" className="flex items-center gap-2 text-[19px] font-semibold tracking-[-0.018em]"><Mark size={24} />Vyom</Link><button type="button" aria-label="Close" onClick={close} className="grid h-11 w-11 place-items-center rounded-full text-dim hover:bg-wash"><Icon name="x" size={20} /></button></div><Places here={here} may={may} went={close} />{may.includes("/shop/ask") && <Chats went={close} />}</dialog>;
}

export function Shell({ kept, children }: { kept: Wide; children: React.ReactNode }) {
  const { home, calling, paper, settle, addFile, says, dismiss, signing, side, setWaiting } = useShop(), path = usePathname(), may = OPEN[home?.user.role ?? "owner"], shut = !may.includes(path), here = shut ? "/shop/records" : path, file = useRef<HTMLInputElement>(null), [over, setOver] = useState(false), pick = () => file.current!.click(), [menu, setMenu] = useState(false), hide = () => setMenu(false), judge = !!home && judges(home.user.role), who = home?.user.id;
  // The phone menu is a dialog: when it goes, so does the focus it took, so that focus goes back on the button that opened it.
  const menuBtn = useRef<HTMLButtonElement>(null), opened = useRef(false);
  useEffect(() => { if (menu) opened.current = true; else if (opened.current) { opened.current = false; menuBtn.current?.focus(); } }, [menu]);
  // While the edge is being pulled only the menu itself is written to. The rest of the page hears about it at the end.
  const [wide, setWide] = useState(kept), bar = useRef<HTMLElement>(null), pull = useRef(kept);
  const draw = (w: Wide) => { pull.current = w; bar.current!.style.setProperty("--menu", `${w.fold ? 64 : w.width}px`); bar.current!.toggleAttribute("data-fold", w.fold); }, size = (w: Wide) => { draw(w); setWide(w); document.cookie = `${MENU}=${wideText(w)}; path=/shop; max-age=31536000; samesite=lax`; }, flip = () => size({ ...wide, fold: !wide.fold }), flipped = useRef(flip);
  useEffect(() => { flipped.current = flip; });
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b" && matchMedia("(min-width: 1024px)").matches && !document.querySelector("dialog[open]")) { e.preventDefault(); flipped.current(); } }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  // Records keeps this number itself while it is open.
  useEffect(() => { if (!judge || !who || path === "/shop/records") return; let on = true; call<Book>("GET", "records?state=todo").then((b) => { if (on) setWaiting(b.counts.todo); }, () => {}); return () => { on = false; }; }, [judge, who, path, setWaiting]);
  return (
    <div className="office sky-top flex h-dvh flex-col overflow-hidden text-ink lg:flex-row" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); void addFile(e.dataTransfer.files[0]); }}>
      <input ref={file} id="sales-file" type="file" accept=".csv,.tsv,.txt,.xlsx,.xlsm,text/csv" className="sr-only" tabIndex={-1} aria-label="Your sales file" onChange={(e) => { void addFile(e.target.files?.[0]); e.target.value = ""; }} />
      <header ref={bar} data-fold={wide.fold ? "" : undefined} style={{ "--menu": `${wide.fold ? 64 : wide.width}px` } as React.CSSProperties} className="menu-bar group/menu relative z-40 flex h-15 shrink-0 items-center gap-1 px-3 lg:h-full lg:w-(--menu) lg:flex-col lg:items-stretch lg:gap-0 lg:border-r lg:border-ink/8 lg:bg-white/55 lg:px-3 lg:pb-3 lg:pt-4">
        <button ref={menuBtn} type="button" aria-label={`Menu. You are on ${PLACES.find(([to]) => to === here)?.[1]}`} aria-haspopup="dialog" onClick={() => setMenu(true)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-ink/6 lg:hidden"><Icon name="menu" size={22} /></button>
        <div className="mb-3 hidden items-center justify-between lg:flex lg:group-data-fold/menu:flex-col lg:group-data-fold/menu:gap-2"><Link href="/" aria-label="Vyom home page" className="flex w-fit items-center gap-2 px-3 text-[20px] font-semibold tracking-[-0.018em] lg:group-data-fold/menu:px-0"><Mark size={25} /><span className="lg:group-data-fold/menu:hidden">Vyom</span></Link>
          <button type="button" onClick={flip} aria-expanded={!wide.fold} aria-label={wide.fold ? "Open the menu" : "Fold the menu"} title={`${wide.fold ? "Open the menu" : "Fold the menu"} (Ctrl B)`} className="grid h-10 w-10 place-items-center rounded-[10px] text-dim hover:bg-ink/6 hover:text-ink"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinejoin="round" aria-hidden><rect x="2.500" y="3.500" width="15" height="13" rx="2.500" /><path d="M7.500 3.500v13" /></svg></button></div>
        <div className="min-w-0 lg:mb-4"><Switcher pick={pick} /></div>
        <div className="-mx-1 hidden min-h-0 flex-1 overflow-y-auto px-1 pt-1 [scrollbar-width:thin] lg:block"><Places here={here} may={may} />{may.includes("/shop/ask") && <div className="lg:group-data-fold/menu:hidden"><Chats /></div>}</div>
        <div className="ml-auto flex shrink-0 lg:ml-0 lg:block lg:pt-2"><Account /></div>
        <Grip label="Width of the menu" value={wide.fold ? 64 : wide.width} min={64} max={MOST} className="absolute inset-y-0 -right-1.5 hidden lg:block" to={(x) => draw(pulled(x, pull.current))} done={() => size(pull.current.fold ? { ...wide, fold: true } : pull.current)} nudge={(way) => size(wide.fold ? { ...wide, fold: way < 0 } : pulled(wide.width === LEAST && way < 0 ? 0 : wide.width + way * 16, wide))} reset={() => size({ width: USUAL, fold: false })} />
      </header>
      {menu && <Drawer here={here} may={may} close={hide} />}
      <div className={cx("flex min-h-0 min-w-0 flex-1", !side && "flex-col")}><main key={path} className="@container relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden">{shut ? <Records /> : children}</main>{here !== "/shop/connect" && here !== "/shop/ask" && here !== "/shop/records" && <Chat />}</div>
      {signing && <SignIn />}
      {paper && <Payments paper={paper} settle={settle} />}
      {calling && <Call />}
      {over && <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-[20px] border-2 border-dashed border-lit bg-sky/85 text-[24px] font-semibold text-go-2">Drop your sales file here</div>}
      <div aria-live="polite" className={cx("fixed left-1/2 z-50 w-[min(480px,calc(100vw-24px))] -translate-x-1/2", path === "/shop/ask" ? "bottom-24" : "bottom-6 max-sm:bottom-24")}>{says && <div key={says.id} className={cx("enter flex min-h-12 items-center gap-3 rounded-[12px] px-4 py-2.5 text-[15px] font-medium leading-[20px] text-white shadow-[0_12px_32px_rgb(11_23_56/.3)]", says.bad ? "bg-bad" : "bg-night")}>{!says.bad && <Icon name="check" size={18} className="shrink-0 text-[#8fb0ff]" />}<span className="flex-1">{says.text}</span>{says.undo && <button type="button" onClick={says.undo} className="font-semibold underline underline-offset-3">Undo</button>}<button type="button" aria-label="Dismiss" onClick={dismiss} className="opacity-70 hover:opacity-100"><Icon name="x" size={16} /></button></div>}</div>
    </div>
  );
}
