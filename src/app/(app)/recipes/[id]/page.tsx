import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { RecipeDetail } from "@/components/recipes/recipe-detail";
import { getViewer } from "@/lib/viewer";
import { RecipeError, dietConflict, getFoodPreferences, getRecipe } from "@/lib/recipes";

export const metadata: Metadata = { title: "מתכון" };

export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") redirect("/recipes");
  const { id } = await params;
  let r!: Awaited<ReturnType<typeof getRecipe>>;
  let prefs!: Awaited<ReturnType<typeof getFoodPreferences>>;
  try {
    [r, prefs] = await Promise.all([getRecipe(viewer.household.id, id), getFoodPreferences(viewer.household.id)]);
  } catch (err) {
    if (err instanceof RecipeError) notFound();
    throw err;
  }
    return (
      <AppShell title={r.title} showSearch={false}>
        <RecipeDetail r={r} conflict={dietConflict(r, prefs)} />
      </AppShell>
    );
}
