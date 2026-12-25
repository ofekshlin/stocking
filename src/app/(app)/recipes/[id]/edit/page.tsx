import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { RecipeForm } from "@/components/recipes/recipe-form";
import { getViewer } from "@/lib/viewer";
import { listProducts, listUnits } from "@/lib/catalog";
import { COMMON_ALLERGENS, RecipeError, getRecipe } from "@/lib/recipes";

export const metadata: Metadata = { title: "עריכת מתכון" };

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") redirect("/recipes");
  const { id } = await params;
  const hid = viewer.household.id;
  let r!: Awaited<ReturnType<typeof getRecipe>>;
  let prods!: Awaited<ReturnType<typeof listProducts>>;
  let units!: Awaited<ReturnType<typeof listUnits>>;
  try {
    [r, prods, units] = await Promise.all([getRecipe(hid, id), listProducts(hid), listUnits(hid)]);
  } catch (err) {
    if (err instanceof RecipeError) notFound();
    throw err;
  }
    return (
      <AppShell title={"עריכה: " + r.title} showSearch={false}>
        <RecipeForm
          draft={{
            id: r.id,
            title: r.title,
            description: r.description,
            instructions: r.instructions,
            servings: r.servings,
            prepMinutes: r.prepMinutes,
            imageUrl: r.imageUrl,
            sourceUrl: r.sourceUrl,
            tags: r.tags,
            emoji: r.emoji,
            kashrut: r.kashrut,
            vegetarian: r.vegetarian,
            vegan: r.vegan,
            allergens: r.allergens,
            ingredients: r.ingredients.map((i) => ({ name: i.name, productId: i.productId, quantity: i.quantity, unitId: i.unitId, optional: i.optional })),
          }}
          products={prods.map((p) => ({ id: p.product.id, name: p.product.name }))}
          units={units.map((u) => ({ id: u.id, name: u.name }))}
          allergens={COMMON_ALLERGENS}
        />
      </AppShell>
    );
}
