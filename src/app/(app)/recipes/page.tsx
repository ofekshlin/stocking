import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { RecipesScreen } from "@/components/screens/recipes-screen";
import { LiveRecipesScreen } from "@/components/recipes/live-recipes-screen";
import { getViewer } from "@/lib/viewer";
import { COMMON_ALLERGENS, getFoodPreferences, listMealPlan, listRecipes, rankSuggestions, weekDays, weekStart } from "@/lib/recipes";
import { dayKey } from "@/lib/dates";

export const metadata: Metadata = { title: "מתכונים ותפריט" };

export default async function RecipesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="מתכונים ותפריט שבועי" subtitle="הצעות חכמות ממה שיש בבית, עם עדיפות למוצרים שעומדים לפוג" hideTitleOnPhone searchPlaceholder="חיפוש מתכון, מצרך או הדבקת קישור מטיקטוק/אינסטגרם...">
        <RecipesScreen />
      </AppShell>
    );
  }
  const sp = await searchParams;
  const hid = viewer.household.id;
  const today = dayKey(new Date());
  const requested = typeof sp.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : today;
  const start = weekStart(requested);
  const [recipes, prefs, entries] = await Promise.all([listRecipes(hid), getFoodPreferences(hid), listMealPlan(hid, start)]);
  return (
    <AppShell title="מתכונים ותפריט שבועי" subtitle={viewer.household.name + " · הצעות ממה שיש בבית, עם עדיפות למוצרים שעומדים לפוג"} searchPlaceholder="חיפוש מתכון או מצרך...">
      <LiveRecipesScreen
        recipes={recipes}
        suggestions={rankSuggestions(recipes, prefs)}
        prefs={prefs}
        allergens={COMMON_ALLERGENS}
        weekStart={start}
        days={weekDays(start)}
        today={today}
        entries={entries.map((e) => ({ id: e.id, date: e.date, meal: e.meal, recipeId: e.recipeId, title: e.title, servings: e.servings }))}
      />
    </AppShell>
  );
}
