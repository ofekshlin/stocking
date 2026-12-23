import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { CatalogNav } from "@/components/catalog/catalog-nav";
import { QuickAdd } from "@/components/catalog/quick-add";
import { getViewer } from "@/lib/viewer";
import { listProducts } from "@/lib/catalog";
import { QUICK_ADD_GROUPS } from "@/lib/catalog-defaults";

export const metadata: Metadata = { title: "הוספה מהירה" };

export default async function QuickAddPage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="הוספה מהירה" showSearch={false}>
        <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
          <div className="fw7">הוספה מהירה של מוצרי בסיס ותבלינים</div>
          <div className="fs13 sec">צריך להתחבר ולבחור בית כדי להוסיף מוצרים לקטלוג.</div>
          <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
        </div>
      </AppShell>
    );
  }
  const prods = await listProducts(viewer.household.id);
  return (
    <AppShell title="הוספה מהירה" subtitle="סמנו מוצרי בסיס ותבלינים והוסיפו אותם לקטלוג בלחיצה" showSearch={false}>
      <CatalogNav active="/catalog/quick-add" />
      <QuickAdd groups={QUICK_ADD_GROUPS} existing={prods.map((p) => p.product.name)} />
    </AppShell>
  );
}
