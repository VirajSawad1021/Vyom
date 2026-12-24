import type { Metadata, Viewport } from "next";
import { Host_Grotesk } from "next/font/google";
import "./globals.css";

const body = Host_Grotesk({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Vyom: see your business from every side", template: "%s · Vyom" },
  description: "An AI intelligence layer for small and medium businesses: a clear view across every dimension, so owners can decide with confidence.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={body.variable}><body className="font-sans">{children}</body></html>;
}
