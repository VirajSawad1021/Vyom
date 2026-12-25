import type { Store } from "./engine";
import type { Role } from "./records";

/** What a signed-in business has saved. */
export type FileInfo = { id: string; name: string; rows: number; added: number };
/** What a business is called until its owner names it. */
export const UNNAMED = "My shop";
export type Home = { user: { id: string; email: string; shop: string; /** Who they are on the team. Only the owner has files, a plan and a key. */ role: Role; name: string; /** Signs in with Google only, so there is no password. */ google?: boolean }; files: FileInfo[]; plan: Store | null; key: string | null };
