import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ProductScreen } from "@/components/screens/product-screen";
import { LiveProductScreen } from "@/components/stock/live-product-screen";
import { SAMPLE_PRODUCTS } from "@/lib/sample-data";
import { getViewer } from "@/lib/viewer";
import { getPriceSummaries, getProduct, listLocations, listProductPrices, listStores, listUnits } from "@/lib/catalog";
import { getInventory, listBatches, listMovements } from "@/lib/stock";
import { toLiveBatch, toLiveItem, toLiveMovement } from "@/lib/inventory-view";
import { customValuesFor } from "@/lib/home-management";
import { CustomFieldsEditor } from "@/components/custom-fields-editor";

export const metadata: Metadata = { title: "פרטי מוצר" };

export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    const product = SAMPLE_PRODUCTS.find((p) => p.id === id);
    return (
      <AppShell title="פרטי מוצר" subtitle={"מלאי ← " + (product ? product.meta.split(" · ")[1] + " ← " + product.name : "מוצר")} showSearch={false}>
        <ProductScreen id={id} />
      </AppShell>
    );
  }
  const hid = viewer.household.id;
  const details = await getProduct(hid, id);
  if (!details) notFound();
  const [inventory, batches, movements, locations, units, stores, prices, summaries, customFields] = await Promise.all([
    getInventory(hid),
    listBatches(hid, id),
    listMovements(hid, { productId: id, limit: 50 }),
    listLocations(hid),
    listUnits(hid),
    listStores(hid),
    listProductPrices(hid, id),
    getPriceSummaries(hid, [id]),
    customValuesFor(hid, "product", id),
  ]);
  const item = inventory.find((i) => i.id === id);
  if (!item) notFound();
  const p = details.product;
  const siblings = p.parentProductId
    ? inventory.filter((i) => i.parentId === p.parentProductId).map((i) => ({ id: i.id, name: i.name, quantity: i.quantity }))
    : [];
  const summary = summaries.get(id);
  return (
    <AppShell title="פרטי מוצר" subtitle={"מלאי ← " + (details.locationName ?? "ללא מיקום") + " ← " + p.name} showSearch={false}>
      <LiveProductScreen
        product={{
          id: p.id,
          name: p.name,
          emoji: p.emoji,
          imageUrl: p.imageUrl,
          categoryName: details.categoryName,
          locationName: details.locationName,
          parentId: p.parentProductId,
          parentName: details.parentName,
          unitId: p.unitId,
          unitName: details.unitName,
          unitPlural: details.unitPlural,
          minQuantity: p.minQuantity,
          daysAfterOpening: p.daysAfterOpening,
          defaultShelfLifeDays: p.defaultShelfLifeDays,
          expiryKind: p.expiryKind,
          doNotFreeze: p.doNotFreeze,
          daysAfterFreezing: p.daysAfterFreezing,
          daysAfterThawing: p.daysAfterThawing,
          defaultStoreName: details.storeName,
          notes: p.notes,
          barcode: details.barcode,
        }}
        item={toLiveItem(item)}
        batches={batches.map(toLiveBatch)}
        movements={movements.map(toLiveMovement)}
        locations={locations.map((l) => ({ id: l.id, name: l.name, emoji: l.emoji, isFreezer: l.isFreezer }))}
        units={units.map((u) => ({ id: u.id, name: u.name }))}
        stores={stores.map((s) => ({ id: s.id, name: s.name }))}
        prices={prices.map((r) => ({ id: r.id, price: r.price, quantity: r.quantity, purchasedAt: r.purchasedAt.toISOString(), storeName: r.storeName }))}
        priceSummary={{ lastPrice: summary?.lastPrice ?? null, lastStoreName: summary?.lastStoreName ?? null, averagePrice: summary?.averagePrice ?? null }}
        siblings={siblings}
      />
      {customFields.length ? (
        <div style={{ marginTop: 12 }}>
          <CustomFieldsEditor entityId={id} fields={customFields} />
        </div>
      ) : null}
    </AppShell>
  );
}
