import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { RecipeForm } from "@/components/recipes/recipe-form";
import { getViewer } from "@/lib/viewer";
import { listProducts, listUnits } from "@/lib/catalog";
import { COMMON_ALLERGENS } from "@/lib/recipes";

export const metadata: Metadata = { title: "מתכון חדש" };

export default async function NewRecipePage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") redirect("/login");
  const [prods, units] = await Promise.all([listProducts(viewer.household.id), listUnits(viewer.household.id)]);
  return (
    <AppShell title="מתכון חדש" showSearch={false}>
      <RecipeForm draft={{}} products={prods.map((p) => ({ id: p.product.id, name: p.product.name }))} units={units.map((u) => ({ id: u.id, name: u.name }))} allergens={COMMON_ALLERGENS} />
    </AppShell>
  );
}
