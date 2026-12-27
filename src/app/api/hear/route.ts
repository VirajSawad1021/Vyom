import { Refusal } from "@/server/db";
import { open } from "@/server/http";
import { limit } from "@/server/limit";

const MOST = 1_500_000, ok = limit(400, 86_400_000);
/** Turns a spoken question into words with ElevenLabs. The recording is passed on and never kept here. */
export const POST = open(async (r) => {
  const key = process.env.ELEVENLABS_API_KEY, type = r.headers.get("content-type") ?? "";
  if (!type.startsWith("audio/") || Number(r.headers.get("content-length") ?? 0) > MOST) throw new Refusal("That recording could not be used.");
  const sound = await r.arrayBuffer();
  if (!sound.byteLength || sound.byteLength > MOST) throw new Refusal("That recording could not be used.");
  if (!key || !ok("everyone")) throw new Refusal("Listening is off.", 503);
  const form = new FormData();
  form.set("model_id", "scribe_v2"); form.set("language_code", new URL(r.url).searchParams.get("lang") === "ne" ? "ne" : "en"); form.set("tag_audio_events", "false");
  form.set("file", new Blob([sound], { type }), type.includes("mp4") ? "question.mp4" : type.includes("ogg") ? "question.ogg" : "question.webm");
  const got = await fetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(15_000), headers: { "xi-api-key": key }, body: form }).catch((e: Error) => e);
  if (got instanceof Error || !got.ok) { console.error(`Listening: ${got instanceof Error ? got.message : `${got.status} ${(await got.text()).slice(0, 300)}`}`); throw new Refusal("Listening is off.", 503); }
  return { text: String((await got.json()).text ?? "").replace(/\s+/g, " ").trim().slice(0, 200) };
});
