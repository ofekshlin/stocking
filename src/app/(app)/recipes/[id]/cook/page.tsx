import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { CookMode } from "@/components/recipes/cook-mode";
import { getViewer } from "@/lib/viewer";
import { getRecipe, RecipeError } from "@/lib/recipes";

export const metadata: Metadata = { title: "מצב מטבח" };

export default async function CookPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") redirect("/recipes");
  const { id } = await params;
  const sp = await searchParams;
  let r: Awaited<ReturnType<typeof getRecipe>>;
  try {
    r = await getRecipe(viewer.household.id, id);
  } catch (err) {
    if (err instanceof RecipeError) notFound();
    throw err;
  }
    const servings = typeof sp.servings === "string" && Number(sp.servings) > 0 ? Number(sp.servings) : r.servings;
    const factor = servings && r.servings ? servings / r.servings : 1;
    return (
      <AppShell title={"מצב מטבח · " + r.title} showSearch={false}>
        <CookMode
          recipeId={r.id}
          title={r.title}
          steps={r.steps}
          servings={servings}
          ingredients={r.ingredients.map((i) => [i.quantity ? String(Math.round(i.quantity * factor * 100) / 100) : "", i.unitName ?? "", i.name].filter(Boolean).join(" "))}
        />
      </AppShell>
    );
}
