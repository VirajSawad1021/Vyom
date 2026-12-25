import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Keeps a Supabase session fresh before a page or an answer is made, since a page can't write cookies itself. */
export async function proxy(request: NextRequest) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_PUBLISHABLE_KEY;
  let answer = NextResponse.next({ request });
  if (!url || !key || !request.cookies.getAll().some((c) => c.name.startsWith("vyom_cloud"))) return answer;
  const secure = (request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol).startsWith("https");
  const client = createServerClient(url, key, { cookieOptions: { name: "vyom_cloud", httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 30 * 86_400 }, cookies: {
    getAll: () => request.cookies.getAll(),
    setAll(all, extra) {
      for (const { name, value } of all) request.cookies.set(name, value);
      answer = NextResponse.next({ request });
      for (const { name, value, options } of all) answer.cookies.set(name, value, options);
      for (const [k, v] of Object.entries(extra ?? {})) answer.headers.set(k, v);
    },
  } });
  await client.auth.getClaims();
  return answer;
}
export const config = { matcher: ["/shop/:path*", "/api/((?!mcp).*)"] };
