import { cookies } from "next/headers";
import { Suspense } from "react";
import { MENU, wideOf } from "@/lib/menu";
import { onDay } from "@/lib/tools";
import { Shell } from "@/office/Shell";
import { Provider } from "@/office/store";
import { Refusal } from "@/server/db";
import { me } from "@/server/http";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const home = await me().then((m) => m?.home() ?? null).catch((e) => { if (e instanceof Refusal) return null; throw e; }), today = new Date().toLocaleDateString("en-CA");
  return <Suspense><Provider start={home && { ...home, plan: home.plan && onDay(home.plan, today) }} today={today}><Shell kept={wideOf((await cookies()).get(MENU)?.value)}>{children}</Shell></Provider></Suspense>;
}
