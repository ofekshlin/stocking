import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { CatalogNav } from "@/components/catalog/catalog-nav";
import { QuickAdd } from "@/components/catalog/quick-add";
import { getViewer } from "@/lib/viewer";
import { listProducts } from "@/lib/catalog";
import { QUICK_ADD_GROUPS } from "@/lib/catalog-defaults";

export const metadata: Metadata = { title: "הוספה מהירה" };

export default async function QuickAddPage() {
  const viewer = await getViewer();
  const prods = await listProducts(viewer.household.id);
  return (
    <AppShell title="הוספה מהירה" subtitle="סמנו מוצרי בסיס ותבלינים והוסיפו אותם לקטלוג בלחיצה" showSearch={false}>
      <CatalogNav active="/catalog/quick-add" />
      <QuickAdd groups={QUICK_ADD_GROUPS} existing={prods.map((p) => p.product.name)} />
    </AppShell>
  );
}
