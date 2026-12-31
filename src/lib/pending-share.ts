import { cookies } from "next/headers";
import { PENDING_SHARE_COOKIE, openPendingShare } from "./share-cookie";
import type { StoredPendingShare } from "./share-cookie";

/** Reads the pending shared receipt link from the request cookies (server only). */
export async function readPendingShare(): Promise<StoredPendingShare | null> {
  const jar = await cookies();
  return openPendingShare(jar.get(PENDING_SHARE_COOKIE)?.value);
}

export async function hasPendingShare(): Promise<boolean> {
  return (await readPendingShare()) !== null;
}
