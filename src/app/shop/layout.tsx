import { Suspense } from "react";
import { connection } from "next/server";
import { Shell } from "@/office/Shell";
import { Provider } from "@/office/store";

export default async function Layout({ children }: { children: React.ReactNode }) {
  // Today is worked out for each visit, not when the app was built.
  await connection();
  return <Suspense><Provider start={null} today={new Date().toLocaleDateString("en-CA")}><Shell>{children}</Shell></Provider></Suspense>;
}
