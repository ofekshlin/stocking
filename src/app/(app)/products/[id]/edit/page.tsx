import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ProductForm, type ProductFormValues } from "@/components/catalog/product-form";
import { DeleteProductButton } from "@/components/catalog/delete-product-button";
import { getViewer } from "@/lib/viewer";
import { getProduct, listCategories, listLocations, listParentProducts, listStores, listUnits } from "@/lib/catalog";

export const metadata: Metadata = { title: "עריכת מוצר" };

async function loadOptions(hid: string) {
  const [categories, locations, units, parents, stores] = await Promise.all([
    listCategories(hid),
    listLocations(hid),
    listUnits(hid),
    listParentProducts(hid),
    listStores(hid),
  ]);
  return {
    categories: categories.map((c) => ({ id: c.id, name: c.name })),
    locations: locations.map((l) => ({ id: l.id, name: l.name, emoji: l.emoji })),
    units: units.map((u) => ({ id: u.id, name: u.name })),
    parents: parents.map((p) => ({ id: p.id, name: p.name })),
    stores: stores.map((s) => ({ id: s.id, name: s.name })),
  };
}

const s = (v: number | string | null | undefined) => (v === null || v === undefined ? "" : String(v));

export default async function EditProductPage({ params }: PageProps<"/products/[id]/edit">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (viewer.mode === "demo") redirect("/login");
  const details = await getProduct(viewer.household.id, id);
  if (!details) notFound();
  const p = details.product;
  const options = await loadOptions(viewer.household.id);
  const values: ProductFormValues = {
    id: p.id,
    name: p.name,
    emoji: p.emoji ?? "📦",
    imageUrl: p.imageUrl ?? "",
    categoryId: s(p.categoryId),
    defaultLocationId: s(p.defaultLocationId),
    unitId: s(p.unitId),
    parentProductId: s(p.parentProductId),
    minQuantity: s(p.minQuantity),
    defaultShelfLifeDays: s(p.defaultShelfLifeDays),
    daysAfterOpening: s(p.daysAfterOpening),
    openLocationId: s(p.openLocationId),
    expiryKind: p.expiryKind,
    defaultStoreId: s(p.defaultStoreId),
    doNotFreeze: p.doNotFreeze,
    daysAfterFreezing: s(p.daysAfterFreezing),
    daysAfterThawing: s(p.daysAfterThawing),
    notes: p.notes ?? "",
    barcode: details.barcode ?? "",
  };
  return (
    <AppShell title="עריכת מוצר" subtitle={"קטלוג ← " + p.name} showSearch={false}>
      <ProductForm values={values} {...options} />
      <div className="card row-between" style={{ marginTop: 12 }}>
        <div><div className="fs13 fw6">מחיקת המוצר</div><div className="fs11 muted">מוחק גם את המלאי, התנועות והמחירים של המוצר.</div></div>
        <DeleteProductButton id={p.id} />
      </div>
    </AppShell>
  );
}
