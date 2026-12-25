/** Counts what a paid service was used for, so nobody can run up a bill. Kept in memory: a restart starts it again. */
export function limit(most: number, ms: number) {
  const used = new Map<string, { n: number; ends: number }>();
  return (who: string, n = 1): boolean => {
    const now = Date.now(), u = used.get(who);
    if (used.size > 5000) for (const [k, v] of used) if (v.ends < now) used.delete(k);
    if (!u || u.ends < now) { if (n > most) return false; used.set(who, { n, ends: now + ms }); return true; }
    if (u.n + n > most) return false;
    u.n += n;
    return true;
  };
}
