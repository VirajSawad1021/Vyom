import type { Store } from "./engine";

/** What a signed-in business has saved. */
export type FileInfo = { id: string; name: string; rows: number; added: number };
export type Home = { user: { email: string; shop: string }; files: FileInfo[]; plan: Store | null; key: string | null };
