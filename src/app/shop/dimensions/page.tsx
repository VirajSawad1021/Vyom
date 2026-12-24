import type { Metadata } from "next";
import { Dimensions } from "@/office/Dimensions";

export const metadata: Metadata = { title: "Dimensions" };

export default function Page() {
  return <Dimensions />;
}
