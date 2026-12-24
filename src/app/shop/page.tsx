import type { Metadata } from "next";
import { Insights } from "@/office/Insights";

export const metadata: Metadata = { title: "Insights" };

export default function Page() {
  return <Insights />;
}
