// Serializable view models passed from server pages to client screens.
import { defaultStepForUnit } from "./catalog-defaults";
import type { BatchView, InventoryItem, MovementView } from "./stock";

export interface LocationOption {
  id: string;
  name: string;
  emoji: string | null;
  isFreezer: boolean;
}

export interface LiveItem extends Omit<InventoryItem, "nextExpiry"> {
  nextExpiry: string | null;
  step: number;
}

export interface LiveBatch extends Omit<BatchView, "bestBefore" | "openedAt" | "frozenAt" | "thawedAt" | "purchasedAt" | "effectiveDate"> {
  bestBefore: string | null;
  openedAt: string | null;
  frozenAt: string | null;
  thawedAt: string | null;
  purchasedAt: string | null;
  effectiveDate: string | null;
}

export interface LiveMovement extends Omit<MovementView, "undoneAt" | "createdAt"> {
  undoneAt: string | null;
  createdAt: string;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export function toLiveItem(i: InventoryItem): LiveItem {
  return { ...i, nextExpiry: iso(i.nextExpiry), step: defaultStepForUnit(i.unitName) };
}

export function toLiveBatch(b: BatchView): LiveBatch {
  return {
    ...b,
    bestBefore: iso(b.bestBefore),
    openedAt: iso(b.openedAt),
    frozenAt: iso(b.frozenAt),
    thawedAt: iso(b.thawedAt),
    purchasedAt: iso(b.purchasedAt),
    effectiveDate: iso(b.effectiveDate),
  };
}

export function toLiveMovement(m: MovementView): LiveMovement {
  return { ...m, undoneAt: iso(m.undoneAt), createdAt: m.createdAt.toISOString() };
}
