"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { byDay, type Talk } from "@/lib/chats";
import { Icon } from "./icons";
import { useShop } from "./store";
import { cx, Sheet } from "./ui";

const act = "grid h-8 w-7 place-items-center rounded-[8px] text-dim";
/** Older conversations, under the places to go. */
export function Chats({ went }: { went?: () => void }) {
  const { talks, talk, openTalk, dropTalk, nameTalk, clear, data, space } = useShop(), path = usePathname(), router = useRouter(), [naming, setNaming] = useState<Talk | null>(null), [now] = useState(() => Date.now()), loose = !space.sample && !space.file && !!data;
  // The list lives in this browser, so the server's picture of the page leaves it out.
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false), go = () => { went?.(); if (path !== "/shop/ask") router.push("/shop/ask"); };
  return (
    <section aria-label="Chats" className="mt-3 border-t border-ink/8 pt-2">
      <div className="flex h-10 items-center pl-3"><h2 className="flex-1 text-[14px] font-semibold text-dim">Chats</h2><button type="button" onClick={() => { clear(); go(); }} aria-label="New chat" title="New chat" className="grid h-9 w-9 place-items-center rounded-[10px] text-dim hover:bg-ink/6 hover:text-ink"><Icon name="plus" size={18} /></button></div>
      {ready && !talks.length && <p className="px-3 text-[14px] leading-[19px] text-dim">What you ask is kept here.</p>}
      {byDay(talks, now).map((g) => <div key={g.when} className="mb-2"><h3 className="px-3 pb-0.5 pt-1 text-[13px] text-dim">{g.when}</h3><ul>{g.talks.map((c) => { const name = c.title ?? c.turns[0].q, on = c.id === talk && path === "/shop/ask"; return <li key={c.id} className={cx("group/chat flex items-center rounded-[10px]", on ? "bg-sky" : "hover:bg-ink/5")}>
        <button type="button" aria-current={on || undefined} title={name} onClick={() => { go(); void openTalk(c); }} className="min-h-9 min-w-0 flex-1 px-3 py-1.5 text-left"><span className="block truncate text-[14px] font-medium leading-[20px]">{name}</span>{c.name !== data?.name && <span className="block truncate text-[13px] leading-[17px] text-dim">{c.name}</span>}</button>
        {/* On a computer these take their room only when the row is pointed at or reached by keyboard. */}
        <span className="mr-1 flex shrink-0 [@media(hover:hover)]:w-0 [@media(hover:hover)]:overflow-hidden [@media(hover:hover)]:group-focus-within/chat:w-auto [@media(hover:hover)]:group-hover/chat:w-auto"><button type="button" aria-label={`Rename the chat ${name}`} title="Rename" onClick={() => setNaming(c)} className={cx(act, "hover:text-ink")}><Icon name="pen" size={15} /></button><button type="button" aria-label={`Delete the chat ${name}`} title="Delete" onClick={() => dropTalk(c)} className={cx(act, "hover:text-bad")}><Icon name="bin" size={15} /></button></span>
      </li>; })}</ul></div>)}
      {ready && (loose || talks.length > 0) && <p className="px-3 pb-2 pt-1 text-[13px] leading-[18px] text-dim">{loose ? "This file isn’t saved, so its chat is gone when you leave." : "Kept in this browser only."}</p>}
      {naming && <Sheet title="Rename chat" go="Save" close={() => setNaming(null)} start={{ name: naming.title ?? naming.turns[0].q }} asks={[{ id: "name", name: "Name", need: true, wide: true }]} save={(v) => nameTalk(naming, v.name.trim())} />}
    </section>
  );
}
