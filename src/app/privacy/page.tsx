import type { Metadata } from "next";
import Link from "next/link";
import { Mark } from "@/office/icons";

export const metadata: Metadata = { title: "Privacy", description: "What Vyom keeps, who else handles it, and how to delete it." };

const link = "font-semibold text-go underline underline-offset-4";
const PARTS: [string, React.ReactNode[]][] = [
  ["Without an account", [
    "You can look at the sample businesses, or open a sales file of your own. Your file stays in your browser and isn't saved to Vyom.",
    "With or without an account, if your sales cover fourteen weeks or more, the daily totals go to Vyom's forecaster, without names or dates. The forecaster doesn't keep them.",
  ]],
  ["With an account", [
    "Vyom keeps your email address, your business name, the files you upload, your cash plan, the sales you add, the bill photos saved with them, and a history of who changed what.",
    "If you sign in with Google, Google also shares your name and the address of your profile picture. Vyom uses your Google account only to sign you in. It can't see your Gmail, Drive or contacts.",
    "If you invite people to your team, you can see the email addresses they sign in with, and they can add sales to your business.",
  ]],
  ["Voice, photos and questions", [
    "When you speak, the recording goes to ElevenLabs to be turned into words, and answers read aloud are sent there as text. Vyom doesn't keep recordings. If that service is off, your browser's own speech service may be used instead.",
    "When you add a bill photo, it goes to an AI model through Hugging Face to be read. When Vyom can't follow a question by itself, the question and your column headings go there too, but not your sales. If you use Nepali, your questions and Vyom's answers go there to be translated. The figures are taken out first, but names of products and people stay in.",
    "Your chats are kept in your own browser, not in your account.",
  ]],
  ["If you connect another AI", ["You can create a key that lets an AI app you choose ask Vyom about your business. That app then receives the answers, under its own privacy terms. You can turn the key off at any time."]],
  ["Who else handles it", [
    "Supabase stores accounts and their data, in Mumbai, India. Vercel runs the website and, like most hosts, keeps short technical logs. ElevenLabs, Hugging Face and the companies that run its models handle only what is described above.",
    "Vyom doesn't sell your data, show ads or use tracking cookies. Its cookies only keep you signed in and remember how wide you like the menu.",
  ]],
  ["Deleting your data", [
    "Open your account menu in Vyom and choose Delete account. For an owner, this deletes the business, its files, sales and photos, and the sign-ins of the team. For a team member, it deletes their sign-in, while the sales they added stay with the business.",
    "To clear your chats as well, delete them in Vyom or clear this site's data in your browser.",
  ]],
  ["Questions", [<>Vyom is an early preview made by a small team. Ask us on <a className={link} href="https://github.com/VirajSawad1021/Vyom/issues">GitHub</a>. Anyone can read what is written there, so leave out anything private.</>]],
];

export default function Privacy() {
  return (
    <div className="sky-top min-h-dvh px-5 md:px-10">
      <header className="mx-auto flex h-16 w-full max-w-[1320px] items-center justify-between"><Link href="/" className="flex items-center gap-2 text-[21px] font-semibold tracking-[-0.018em]"><Mark size={25} />Vyom</Link><Link href="/shop" className="btn btn-go">Open Vyom</Link></header>
      <main className="mx-auto w-full max-w-[720px] pb-24 pt-14 md:pt-20">
        <h1 className="t-title">Your data in Vyom</h1>
        <p className="mt-5 t-lead">What Vyom keeps, who else handles it, and how to delete it. Last updated 26 December 2026.</p>
        {PARTS.map(([name, text]) => <section key={name} className="mt-12"><h2 className="t-head">{name}</h2>{text.map((t, i) => <p key={i} className="mt-4 text-[17px] leading-[27px] text-dim">{t}</p>)}</section>)}
      </main>
    </div>
  );
}
