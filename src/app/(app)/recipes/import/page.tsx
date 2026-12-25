import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { RecipeImport } from "@/components/recipes/recipe-import";
import { getViewer } from "@/lib/viewer";
import { listProducts, listUnits } from "@/lib/catalog";
import { COMMON_ALLERGENS } from "@/lib/recipes";

export const metadata: Metadata = { title: "ייבוא מתכון" };

export default async function ImportRecipePage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") redirect("/login");
  const [prods, units] = await Promise.all([listProducts(viewer.household.id), listUnits(viewer.household.id)]);
  return (
    <AppShell title="ייבוא מתכון" subtitle="מקישור, מטקסט מודבק או מצילום" showSearch={false}>
      <RecipeImport products={prods.map((p) => ({ id: p.product.id, name: p.product.name }))} units={units.map((u) => ({ id: u.id, name: u.name }))} allergens={COMMON_ALLERGENS} />
    </AppShell>
  );
}
