import type { Metadata } from "next";
import { Workspace } from "@/office/Workspace";

export const metadata: Metadata = { title: "Ask" };

export default function Page() {
  return <Workspace />;
}
