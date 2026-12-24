const CLOTH: Record<string, string> = { JKT: "jacket", JNS: "jeans", TEE: "tee" };

/** A close-up of the cloth. A product Vyom has no picture of gets its first letter. */
export function Thumb({ sku, size = 40 }: { sku: string; size?: number }) {
  const look = { width: size, height: size, borderRadius: Math.max(4, size / 7) };
  // eslint-disable-next-line @next/next/no-img-element -- a 6 KB picture that is already the right size
  return CLOTH[sku] ? <img src={`/film/${CLOTH[sku]}.jpg`} alt="" width={size} height={size} className="shrink-0 object-cover" style={look} /> : <span aria-hidden className="grid shrink-0 place-items-center bg-sky font-semibold text-go-2" style={look}>{sku[0]}</span>;
}
