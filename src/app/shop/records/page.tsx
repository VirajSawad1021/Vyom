import type { Metadata } from "next";
import { Records } from "@/office/Records";

export const metadata: Metadata = { title: "Records" };

export default function Page() {
  return <Records />;
}
