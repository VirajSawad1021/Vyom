import type { Metadata } from "next";
import { Today } from "@/office/Today";

export const metadata: Metadata = { title: "Today" };

export default function Page() {
  return <Today />;
}
