import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ProductForm, type ProductFormValues } from "@/components/catalog/product-form";
import { getViewer } from "@/lib/viewer";
import { listCategories, listLocations, listParentProducts, listStores, listUnits } from "@/lib/catalog";

export const metadata: Metadata = { title: "מוצר חדש" };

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

export default async function NewProductPage({ searchParams }: PageProps<"/products/new">) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") redirect("/login");
  const sp = await searchParams;
  const options = await loadOptions(viewer.household.id);
  const name = typeof sp.name === "string" ? sp.name : "";
  const barcode = typeof sp.barcode === "string" ? sp.barcode : "";
  const values: ProductFormValues = {
    name,
    emoji: "📦",
    imageUrl: "",
    categoryId: "",
    defaultLocationId: options.locations[0]?.id ?? "",
    unitId: options.units.find((u) => u.name === "יחידה")?.id ?? "",
    parentProductId: "",
    minQuantity: "",
    defaultShelfLifeDays: "",
    daysAfterOpening: "",
    openLocationId: "",
    expiryKind: "best_before",
    defaultStoreId: "",
    doNotFreeze: false,
    daysAfterFreezing: "",
    daysAfterThawing: "",
    notes: "",
    barcode,
  };
  return (
    <AppShell title="מוצר חדש" subtitle="קטלוג ← מוצר חדש" showSearch={false}>
      <ProductForm values={values} {...options} />
    </AppShell>
  );
}
