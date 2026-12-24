import type { Metadata } from "next";
import { Cash } from "@/office/Cash";

export const metadata: Metadata = { title: "Cash" };

export default function Page() {
  return <Cash />;
}
