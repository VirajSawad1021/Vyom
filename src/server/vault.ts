import type { Store } from "../lib/engine.ts";
import { db, type FileInfo, type Home, type User } from "./db.ts";

/** What a signed-in shop can do with its own things. The same whether they are kept in Supabase or on this computer. */
export type Mine = {
  home: () => Promise<Home>;
  addFile: (a: { name?: unknown; csv?: unknown }) => Promise<FileInfo>;
  file: (id: string) => Promise<FileInfo & { csv: string }>;
  rename: (id: string, name: unknown) => Promise<void>;
  remove: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  savePlan: (plan: unknown) => Promise<void>;
  makeKey: () => Promise<string>;
  dropKey: () => Promise<void>;
  leave: (password: unknown) => Promise<void>;
};
/** What an AI holding a shop's key may read. */
export type ByKey = { shop: string; files: FileInfo[]; plan: Store | null; csv: (id: string) => Promise<string> };

export const localMine = (u: User): Mine => ({
  home: async () => db().home(u), addFile: async (a) => db().addFile(u.id, a), file: async (id) => db().file(u.id, id), rename: async (id, name) => db().rename(u.id, id, name),
  remove: async (id) => db().remove(u.id, id), restore: async (id) => db().restore(u.id, id), savePlan: async (p) => db().savePlan(u.id, p),
  makeKey: async () => db().makeKey(u.id), dropKey: async () => { db().dropKey(u.id); }, leave: (password) => db().leave(u, password),
});
export function localKey(key: string): ByKey | null {
  const u = db().whoseKey(key);
  return u && { shop: u.shop, files: db().files(u.id), plan: db().plan(u.id), csv: async (id) => db().file(u.id, id).csv };
}
