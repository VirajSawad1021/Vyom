/** An answer the way it is said: "Rs. 3,500" becomes "3500 rupees". */
export const spoken = (s: string) => s.replace(/Rs\.\s?([\d,]+(?:\.\d+)?)/g, (_, n: string) => { const v = n.replace(/,+$/, ""), tail = n.slice(v.length); return `${v.replace(/,/g, "")} rupee${v === "1" ? "" : "s"}${tail}`; }).replace(/−(?=\d)/g, "minus ").replace(/\s+/g, " ").trim();
