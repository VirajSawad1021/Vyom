import type { Metadata } from "next";
import { Connect } from "@/office/Connect";

export const metadata: Metadata = { title: "Connect your AI" };

export default function Page() {
  return <Connect />;
}
