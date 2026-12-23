import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { RecipesScreen } from "@/components/screens/recipes-screen";

export const metadata: Metadata = { title: "מתכונים ותפריט" };

export default function RecipesPage() {
  return (
    <AppShell title="מתכונים ותפריט שבועי" subtitle="הצעות חכמות ממה שיש בבית, עם עדיפות למוצרים שעומדים לפוג" hideTitleOnPhone searchPlaceholder="חיפוש מתכון, מצרך או הדבקת קישור מטיקטוק/אינסטגרם...">
      <RecipesScreen />
    </AppShell>
  );
}
