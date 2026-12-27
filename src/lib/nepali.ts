/** Whether something is written in Nepali. */
export const nepali = (s: string) => /[\u0900-\u097f]/.test(s);

const FIGURE = /[−-]?Rs\.\s?\d+(?:,\d+)*(?:\.\d+)?|[−+]?\d+(?:,\d+)*(?:\.\d+)?%?/g;
/** Takes the figures out of an answer before it is translated, so the translator never sees them and can't change them. */
export function hide(say: string): { text: string; kept: string[] } {
  const kept: string[] = [];
  return { text: say.replace(FIGURE, (n) => `{${kept.push(n)}}`), kept };
}
/** Puts the figures back. Null when one is missing, is there twice, or the translator added one of its own. */
export function unhide(text: string, kept: string[]): string | null {
  const seen = [...text.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  if (seen.length !== kept.length || seen.some((n, i) => n !== i + 1) || /[\d०-९]/.test(text.replace(/\{\d+\}/g, "")) || !nepali(text)) return null;
  return text.replace(/\{(\d+)\}/g, (_, n: string) => kept[Number(n) - 1].replace(/Rs\.\s?/, "रु. "));
}
