"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireLiveViewer } from "@/lib/viewer";
import {
  CatalogError,
  createCategory,
  createConversion,
  createLocation,
  createParentProduct,
  createProduct,
  createStore,
  createUnit,
  deleteCategory,
  deleteConversion,
  deleteLocation,
  deleteParentProduct,
  deleteProduct,
  deleteStore,
  deleteUnit,
  getProduct,
  listUnits,
  moveLocation,
  quickAddProducts,
  recordPrice,
  updateLocation,
  updateProduct,
  convertQuantity,
  listConversions,
  type ProductInput,
} from "@/lib/catalog";
import {
  StockError,
  consumeStock,
  countStock,
  moveBatch,
  openBatch,
  purchaseStock,
  setFrozen,
  undoMovement,
  updateBatch,
} from "@/lib/stock";
import { parseDateInput } from "@/lib/dates";

export interface StockActionResult {
  ok: boolean;
  message: string;
  movementId?: string | null;
  productId?: string;
}

function errorMessage(err: unknown): string {
  if (err instanceof StockError || err instanceof CatalogError) return err.message;
  console.error("[stocking] action failed", err);
  return "משהו השתבש, נסו שוב";
}

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}
function opt(fd: FormData, key: string): string | null {
  const v = str(fd, key);
  return v ? v : null;
}
function num(fd: FormData, key: string): number | null {
  const v = str(fd, key).replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function refresh() {
  revalidatePath("/", "layout");
}

// ---------- Stock actions ----------

/** Converts an entered quantity in another unit into the product's stock unit. */
async function toStockUnit(householdId: string, productId: string, quantity: number, unitId: string | null): Promise<number> {
  if (!unitId) return quantity;
  const p = await getProduct(householdId, productId);
  if (!p?.product.unitId || p.product.unitId === unitId) return quantity;
  const conv = await listConversions(householdId);
  const converted = convertQuantity(conv, quantity, unitId, p.product.unitId, productId);
  if (converted === null) {
    const us = await listUnits(householdId);
    throw new StockError("אין המרה מוגדרת בין " + (us.find((u) => u.id === unitId)?.name ?? "היחידה") + " לבין " + (p.unitName ?? "יחידת המלאי"));
  }
  return converted;
}

export async function purchaseAction(fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  try {
    const productId = str(fd, "productId");
    const quantity = await toStockUnit(v.household.id, productId, num(fd, "quantity") ?? 1, opt(fd, "unitId"));
    const locationId = fd.has("locationId") ? opt(fd, "locationId") : undefined;
    const { movement } = await purchaseStock(v.household.id, {
      productId,
      quantity,
      locationId,
      bestBefore: parseDateInput(opt(fd, "bestBefore")),
      price: num(fd, "price"),
      storeId: fd.has("storeId") ? opt(fd, "storeId") : undefined,
      note: opt(fd, "note"),
      userId: v.userId,
    });
    refresh();
    return { ok: true, message: "נוספה קנייה", movementId: movement.id };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export async function consumeAction(fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  try {
    const productId = str(fd, "productId");
    const all = str(fd, "all") === "1";
    const raw = num(fd, "quantity") ?? 1;
    const quantity = all ? undefined : await toStockUnit(v.household.id, productId, raw, opt(fd, "unitId"));
    const { movement, removed } = await consumeStock(v.household.id, {
      productId,
      quantity,
      all,
      batchId: opt(fd, "batchId"),
      discard: str(fd, "discard") === "1",
      userId: v.userId,
    });
    refresh();
    return { ok: true, message: (str(fd, "discard") === "1" ? "נזרק: " : all ? "סומן כנגמר: " : "נרשם שימוש: ") + removed, movementId: movement.id };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export async function openBatchAction(fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  try {
    const { movement } = await openBatch(v.household.id, str(fd, "batchId"), { userId: v.userId });
    refresh();
    return { ok: true, message: "החבילה סומנה כפתוחה", movementId: movement.id };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export async function moveBatchAction(fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  try {
    const { movement } = await moveBatch(v.household.id, {
      batchId: str(fd, "batchId"),
      toLocationId: str(fd, "toLocationId"),
      quantity: num(fd, "quantity"),
      userId: v.userId,
    });
    refresh();
    return { ok: true, message: "החבילה הועברה", movementId: movement.id };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export async function freezeAction(fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  const frozen = str(fd, "frozen") === "1";
  try {
    const { movement } = await setFrozen(v.household.id, {
      batchId: str(fd, "batchId"),
      frozen,
      toLocationId: opt(fd, "toLocationId"),
      userId: v.userId,
    });
    refresh();
    return { ok: true, message: frozen ? "החבילה הוקפאה" : "החבילה הופשרה", movementId: movement.id };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export async function updateBatchAction(fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  try {
    const input: { bestBefore?: Date | null; quantity?: number; userId?: string | null } = { userId: v.userId };
    if (fd.has("bestBefore")) input.bestBefore = parseDateInput(opt(fd, "bestBefore"));
    if (fd.has("quantity")) input.quantity = num(fd, "quantity") ?? 0;
    const movement = await updateBatch(v.household.id, str(fd, "batchId"), input);
    refresh();
    return { ok: true, message: "החבילה עודכנה", movementId: movement?.id ?? null };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export async function countAction(fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  try {
    const counted = num(fd, "counted");
    if (counted === null) throw new StockError("הזינו כמות שנספרה");
    const { movement, diff } = await countStock(v.household.id, {
      productId: str(fd, "productId"),
      counted,
      locationId: opt(fd, "locationId"),
      userId: v.userId,
    });
    refresh();
    return {
      ok: true,
      message: diff === 0 ? "הכמות תואמת, לא נדרש עדכון" : "המלאי עודכן לפי הספירה (" + (diff > 0 ? "+" : "") + diff + ")",
      movementId: movement?.id ?? null,
    };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export async function undoAction(fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  try {
    await undoMovement(v.household.id, str(fd, "movementId"), v.userId);
    refresh();
    return { ok: true, message: "הפעולה בוטלה" };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

// ---------- Catalog: products ----------

function productInputFromForm(fd: FormData): ProductInput {
  const expiryKind = str(fd, "expiryKind") === "expires" ? "expires" : "best_before";
  return {
    name: str(fd, "name"),
    emoji: opt(fd, "emoji"),
    imageUrl: opt(fd, "imageUrl"),
    categoryId: opt(fd, "categoryId"),
    defaultLocationId: opt(fd, "defaultLocationId"),
    unitId: opt(fd, "unitId"),
    parentProductId: opt(fd, "parentProductId"),
    minQuantity: num(fd, "minQuantity"),
    defaultShelfLifeDays: num(fd, "defaultShelfLifeDays"),
    daysAfterOpening: num(fd, "daysAfterOpening"),
    openLocationId: opt(fd, "openLocationId"),
    expiryKind,
    defaultStoreId: opt(fd, "defaultStoreId"),
    doNotFreeze: fd.get("doNotFreeze") === "on",
    daysAfterFreezing: num(fd, "daysAfterFreezing"),
    daysAfterThawing: num(fd, "daysAfterThawing"),
    notes: opt(fd, "notes"),
    barcode: fd.has("barcode") ? str(fd, "barcode") : undefined,
  };
}

export async function saveProductAction(_prev: StockActionResult | null, fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  const id = opt(fd, "id");
  let productId = id ?? "";
  try {
    const input = productInputFromForm(fd);
    if (id) {
      await updateProduct(v.household.id, id, input);
    } else {
      const p = await createProduct(v.household.id, input);
      productId = p.id;
      const initial = num(fd, "initialQuantity");
      if (initial && initial > 0) {
        await purchaseStock(v.household.id, {
          productId: p.id,
          quantity: initial,
          bestBefore: parseDateInput(opt(fd, "initialBestBefore")),
          userId: v.userId,
          note: "מלאי פתיחה",
        });
      }
    }
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
  refresh();
  redirect("/products/" + productId);
}

export async function deleteProductAction(fd: FormData): Promise<void> {
  const v = await requireLiveViewer();
  await deleteProduct(v.household.id, str(fd, "id"));
  refresh();
  redirect("/catalog");
}

export async function quickAddAction(_prev: StockActionResult | null, fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  try {
    const names = fd.getAll("item").map(String);
    const n = await quickAddProducts(v.household.id, names);
    refresh();
    return { ok: true, message: n ? "נוספו " + n + " מוצרים לקטלוג" : "לא נוספו מוצרים חדשים (ייתכן שכבר קיימים)" };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export async function addPriceAction(fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  try {
    const price = num(fd, "price");
    if (price === null) throw new CatalogError("הזינו מחיר");
    await recordPrice(v.household.id, { productId: str(fd, "productId"), storeId: opt(fd, "storeId"), price, quantity: num(fd, "quantity") ?? 1 });
    refresh();
    return { ok: true, message: "המחיר נשמר" };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

// ---------- Catalog: locations, categories, units, conversions, parents, stores ----------

export async function catalogManageAction(_prev: StockActionResult | null, fd: FormData): Promise<StockActionResult> {
  const v = await requireLiveViewer();
  const h = v.household.id;
  const op = str(fd, "op");
  const id = str(fd, "id");
  try {
    switch (op) {
      case "location.create":
        await createLocation(h, { name: str(fd, "name"), emoji: opt(fd, "emoji"), isFreezer: fd.get("isFreezer") === "on" });
        break;
      case "location.update":
        await updateLocation(h, id, { name: str(fd, "name"), emoji: opt(fd, "emoji"), isFreezer: fd.get("isFreezer") === "on" });
        break;
      case "location.delete":
        await deleteLocation(h, id);
        break;
      case "location.up":
        await moveLocation(h, id, "up");
        break;
      case "location.down":
        await moveLocation(h, id, "down");
        break;
      case "category.create":
        await createCategory(h, { name: str(fd, "name"), storeDepartment: opt(fd, "storeDepartment"), defaultShelfLifeDays: num(fd, "defaultShelfLifeDays") });
        break;
      case "category.delete":
        await deleteCategory(h, id);
        break;
      case "unit.create":
        await createUnit(h, { name: str(fd, "name"), pluralName: opt(fd, "pluralName") });
        break;
      case "unit.delete":
        await deleteUnit(h, id);
        break;
      case "conversion.create":
        await createConversion(h, { fromUnitId: str(fd, "fromUnitId"), toUnitId: str(fd, "toUnitId"), factor: num(fd, "factor") ?? 0, productId: opt(fd, "productId") });
        break;
      case "conversion.delete":
        await deleteConversion(h, id);
        break;
      case "parent.create":
        await createParentProduct(h, str(fd, "name"));
        break;
      case "parent.delete":
        await deleteParentProduct(h, id);
        break;
      case "store.create":
        await createStore(h, str(fd, "name"));
        break;
      case "store.delete":
        await deleteStore(h, id);
        break;
      default:
        throw new CatalogError("פעולה לא מוכרת");
    }
    refresh();
    return { ok: true, message: "נשמר" };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}
