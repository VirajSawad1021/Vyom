import { nepali } from "@/lib/nepali";
import { spoken } from "@/lib/spoken";
import { Refusal } from "@/server/db";
import { body, open } from "@/server/http";
import { limit } from "@/server/limit";

// Alice, one of ElevenLabs' ready-made voices. ELEVENLABS_VOICE in .env.local picks another.
const VOICE = "Xb7hH8MSUJpSbSDYk0k2", MOST = 600, ok = limit(20_000, 86_400_000);
// The quick English voice has no Nepali. Of the four that do, this one said every large number right and answered soonest.
/** Reads an answer aloud with ElevenLabs. When it can't, the browser's own voice is used instead. */
export const POST = open(async (r) => {
  const key = process.env.ELEVENLABS_API_KEY, text = spoken(String((await body(r)).text ?? "")).slice(0, MOST);
  if (!text) throw new Refusal("There is nothing to say.");
  if (!key || !ok("everyone", text.length)) throw new Refusal("The voice is off.", 503);
  const got = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${process.env.ELEVENLABS_VOICE || VOICE}/stream?output_format=mp3_44100_64`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(12_000), headers: { "xi-api-key": key, "content-type": "application/json" }, body: JSON.stringify({ text, ...(nepali(text) ? { model_id: "eleven_v4_turbo", language_code: "ne" } : { model_id: "eleven_flash_v2_5" }) }) }).catch((e: Error) => e);
  if (got instanceof Error || !got.ok) { console.error(`Reading aloud: ${got instanceof Error ? got.message : `${got.status} ${(await got.text()).slice(0, 200)}`}`); throw new Refusal("The voice is off.", 503); }
  return new Response(got.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
});
