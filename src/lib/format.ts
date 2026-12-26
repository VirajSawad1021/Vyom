export const rs = (n: number) => `${n < 0 ? "−" : ""}Rs.\u00a0${Math.abs(n).toLocaleString("en-IN")}`;
export const plain = (n: number) => n.toLocaleString("en-IN");
export const short = (n: number) => `${Math.round(n / 100) / 10}k`;
const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
export const weekday = (iso: string) => part(iso, { weekday: "long" });
export const day3 = (iso: string) => part(iso, { weekday: "short" });
export const date = (iso: string) => part(iso, { day: "numeric", month: "short" });
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Column names are written for one row: "dish", "category", "sales". */
export const plural = (w: string) => (/s$/i.test(w) && !/ss$/i.test(w) ? w : /[^aeiou]y$/i.test(w) ? `${w.slice(0, -1)}ies` : /(ss|sh|ch|x|z)$/i.test(w) ? `${w}es` : `${w}s`);
