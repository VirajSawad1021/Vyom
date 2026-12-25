import type { Store } from "../lib/engine.ts";
import { judges, Not, RECORDS, RECORDS_NAME, salesCsv, type Act, type Book, type Entry, type Event, type Person, type Role, type Sale, type State } from "../lib/records.ts";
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
  nameShop: (name: unknown) => Promise<void>;
  leave: (password: unknown) => Promise<void>;
  /** The business's own sales, line by line. */
  book: (a: { state?: State | "todo"; before?: number }) => Promise<Book>;
  add: (sales: Sale[], photo?: string | null) => Promise<Entry[]>;
  /** The sale this photo was already added as, if any. */
  billSeen: (photo: string) => Promise<number | null>;
  billPhoto: (bill: string) => Promise<string>;
  act: (a: Act) => Promise<Entry[]>;
  history: (a: { entry?: string; before?: number }) => Promise<{ events: Event[]; more: boolean }>;
  people: () => Promise<Person[]>;
  /** Makes a code for one person to join with. */
  askIn: (name: string, role: Role) => Promise<string>;
  dropPerson: (id: string) => Promise<void>;
};
/** The approved sales, offered next to the saved files. */
export const recordsFile = (f: { rows: number; added: number } | null): FileInfo[] => (f ? [{ id: RECORDS, name: RECORDS_NAME, ...f }] : []);
const byDate = (l: FileInfo[]) => l.sort((a, b) => b.added - a.added);
/** Staff only add sales. Managers also see what the approved ones show. The rest is the owner's. */
export function gate(m: Mine, role: Role): Mine {
  if (role === "owner") return m;
  const no = async (): Promise<never> => { throw new Not("Only the owner can do that.", 403); };
  return { ...m, nameShop: no, addFile: no, rename: no, remove: no, restore: no, savePlan: no, makeKey: no, dropKey: no, people: no, askIn: no, dropPerson: no, file: (id) => (id === RECORDS && judges(role) ? m.file(id) : no()) };
}
/** What an AI holding a shop's key may read. */
export type ByKey = { shop: string; files: FileInfo[]; plan: Store | null; csv: (id: string) => Promise<string> };

const localRecords = (u: { owner: string }): FileInfo & { csv: string } => { const f = recordsFile(db().book.file(u.owner))[0]; if (!f) throw new Not("There are not enough approved sales yet.", 404); return { ...f, csv: salesCsv(db().book.sales(u.owner)) }; };
export const localMine = (u: User): Mine => gate({
  home: async () => { const h = db().home(u); return { ...h, files: byDate([...h.files, ...(judges(u.role) ? recordsFile(db().book.file(u.owner)) : [])]) }; }, addFile: async (a) => db().addFile(u.id, a), file: async (id) => (id === RECORDS ? localRecords(u) : db().file(u.id, id)), rename: async (id, name) => db().rename(u.id, id, name),
  remove: async (id) => db().remove(u.id, id), restore: async (id) => db().restore(u.id, id), savePlan: async (p) => db().savePlan(u.id, p),
  makeKey: async () => db().makeKey(u.id), dropKey: async () => { db().dropKey(u.id); }, nameShop: async (name) => db().nameShop(u.id, name), leave: (password) => db().leave(u, password),
  book: async (a) => db().book.list(u, a), add: async (l, photo) => db().book.add(u, l, photo), billSeen: async (p) => db().book.seenBill(u, p), billPhoto: async (id) => db().book.photo(u, id), act: async (a) => db().book.act(u, a.on, a.what, a), history: async (a) => db().book.history(u, a),
  people: async () => db().book.people(u), askIn: async (name, role) => db().book.ask(u, name, role), dropPerson: async (id) => db().book.drop(u, id),
}, u.role);
export function localKey(key: string): ByKey | null {
  const u = db().whoseKey(key);
  return u && { shop: u.shop, files: byDate([...db().files(u.id), ...recordsFile(db().book.file(u.id))]), plan: db().plan(u.id), csv: async (id) => (id === RECORDS ? localRecords(u) : db().file(u.id, id)).csv };
}
