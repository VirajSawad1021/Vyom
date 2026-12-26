/** How wide the owner likes the left menu, and whether it is folded to icons. Kept in a cookie, so the first picture is already right. */
export const MENU = "vyom_menu", LEAST = 208, MOST = 400, USUAL = 248;
export type Wide = { width: number; fold: boolean };
export const wideOf = (s?: string): Wide => { const [, n, f] = /^(\d{1,4})(f?)$/.exec(s ?? "") ?? []; return { width: n ? Math.min(MOST, Math.max(LEAST, Number(n))) : USUAL, fold: f === "f" }; };
export const wideText = (w: Wide) => `${Math.round(w.width)}${w.fold ? "f" : ""}`;
/** Pulled to here: too narrow for words means folded, and folding keeps the width it had. */
export const pulled = (x: number, was: Wide): Wide => (x < 150 ? { ...was, fold: true } : { width: Math.min(MOST, Math.max(LEAST, Math.round(x))), fold: false });
