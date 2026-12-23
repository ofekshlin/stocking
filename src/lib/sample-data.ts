// Realistic Hebrew sample data used by the screens until the database-backed
// features (milestones 4+) are implemented. Mirrors the approved mockups.

export type ChipTone = "ok" | "warn" | "danger" | "info" | "neutral" | "primary" | "accent";

export interface SampleChip {
  text: string;
  tone: ChipTone;
}

export type LocationId = "fridge" | "freezer" | "pantry" | "kitchen" | "storage";

export interface SampleLocation {
  id: LocationId;
  name: string;
  emoji: string;
  count: number;
}

export const SAMPLE_HOUSEHOLD = {
  name: "הבית של אופק",
  members: 2,
  joinCode: "HOME-4829",
};

export const SAMPLE_USER = { name: "אופק שלינגר", initial: "א", role: "מנהל בית" };

export const SAMPLE_LOCATIONS: SampleLocation[] = [
  { id: "fridge", name: "מקרר", emoji: "❄️", count: 18 },
  { id: "freezer", name: "מקפיא", emoji: "🧊", count: 8 },
  { id: "pantry", name: "מזווה", emoji: "🥫", count: 11 },
  { id: "kitchen", name: "מטבח", emoji: "🍳", count: 5 },
  { id: "storage", name: "מחסן", emoji: "📦", count: 4 },
];

export const SAMPLE_TOTAL_ITEMS = 42;

export interface SampleProduct {
  id: string;
  emoji: string;
  name: string;
  location: LocationId;
  meta: string;
  quantity: number;
  unit: string;
  step: number;
  chips: SampleChip[];
  expiringSoon?: boolean;
  lowStock?: boolean;
  opened?: boolean;
}

export const SAMPLE_PRODUCTS: SampleProduct[] = [
  {
    id: "milk-3",
    emoji: "🥛",
    name: "חלב תנובה 3%",
    location: "fridge",
    meta: "מקרר · מוצרי חלב",
    quantity: 2,
    unit: "קרטונים",
    step: 1,
    chips: [{ text: "פג בעוד יומיים", tone: "danger" }, { text: "פתוח", tone: "info" }],
    expiringSoon: true,
    opened: true,
  },
  {
    id: "eggs-l",
    emoji: "🥚",
    name: "ביצים L (תבנית 12)",
    location: "fridge",
    meta: "מקרר · ביצים",
    quantity: 4,
    unit: "יח׳",
    step: 1,
    chips: [{ text: "מלאי נמוך (מינ׳ 6)", tone: "warn" }],
    lowStock: true,
  },
  {
    id: "yellow-cheese",
    emoji: "🧀",
    name: "גבינה צהובה עמק",
    location: "fridge",
    meta: "מקרר · מוצרי חלב",
    quantity: 200,
    unit: "גר׳",
    step: 50,
    chips: [{ text: "פתוח · 5 ימים", tone: "info" }, { text: "תקין", tone: "ok" }],
    opened: true,
  },
  {
    id: "cherry-tomatoes",
    emoji: "🍅",
    name: "עגבניות שרי תמר",
    location: "fridge",
    meta: "מקרר · ירקות",
    quantity: 1,
    unit: "סלסלה",
    step: 1,
    chips: [{ text: "בעוד 3 ימים", tone: "warn" }],
    expiringSoon: true,
  },
  {
    id: "olive-oil",
    emoji: "🫒",
    name: "שמן זית יד מרדכי",
    location: "pantry",
    meta: "מזווה · שמנים",
    quantity: 750,
    unit: "מ״ל",
    step: 50,
    chips: [{ text: "פתוח", tone: "info" }, { text: "תקין · 6 חוד׳", tone: "ok" }],
    opened: true,
  },
  {
    id: "penne",
    emoji: "🍝",
    name: "פסטה פנה ברילה",
    location: "pantry",
    meta: "מזווה · פסטות",
    quantity: 3,
    unit: "חבילות",
    step: 1,
    chips: [{ text: "תקין · 11.2027", tone: "ok" }],
  },
  {
    id: "sweet-cream",
    emoji: "🥛",
    name: "שמנת מתוקה 38%",
    location: "fridge",
    meta: "מקרר · מוצרי חלב",
    quantity: 1,
    unit: "מיכל",
    step: 1,
    chips: [{ text: "פג בעוד 3 ימים", tone: "warn" }],
    expiringSoon: true,
  },
  {
    id: "frozen-peas",
    emoji: "🫛",
    name: "אפונה קפואה סנפרוסט",
    location: "freezer",
    meta: "מקפיא · ירקות קפואים",
    quantity: 1,
    unit: "שקית",
    step: 1,
    chips: [{ text: "תקין · 08.2027", tone: "ok" }],
  },
  {
    id: "salmon",
    emoji: "🐟",
    name: "פילה סלמון קפוא",
    location: "freezer",
    meta: "מקפיא · דגים",
    quantity: 2,
    unit: "מנות",
    step: 1,
    chips: [{ text: "תקין · 04.2027", tone: "ok" }],
  },
  {
    id: "rice",
    emoji: "🍚",
    name: "אורז בסמטי",
    location: "pantry",
    meta: "מזווה · דגנים",
    quantity: 1,
    unit: "ק״ג",
    step: 0.5,
    chips: [{ text: "תקין", tone: "ok" }],
  },
  {
    id: "salt",
    emoji: "🧂",
    name: "מלח ים",
    location: "kitchen",
    meta: "מטבח · תבלינים",
    quantity: 1,
    unit: "קופסה",
    step: 1,
    chips: [{ text: "תקין", tone: "ok" }],
  },
  {
    id: "coffee",
    emoji: "☕",
    name: "פולי קפה",
    location: "kitchen",
    meta: "מטבח · שתייה חמה",
    quantity: 1,
    unit: "שקית",
    step: 1,
    chips: [{ text: "מלאי נמוך (מינ׳ 2)", tone: "warn" }],
    lowStock: true,
  },
  {
    id: "paper-towels",
    emoji: "🧻",
    name: "נייר סופג",
    location: "storage",
    meta: "מחסן · ניקיון",
    quantity: 6,
    unit: "גלילים",
    step: 1,
    chips: [{ text: "תקין", tone: "ok" }],
  },
  {
    id: "dish-soap",
    emoji: "🧴",
    name: "נוזל כלים",
    location: "storage",
    meta: "מחסן · ניקיון",
    quantity: 1,
    unit: "בקבוק",
    step: 1,
    chips: [{ text: "פתוח", tone: "info" }],
    opened: true,
  },
];

const SINGULAR_UNITS: Record<string, string> = {
  "קרטונים": "קרטון",
  "חבילות": "חבילה",
  "גלילים": "גליל",
  "מנות": "מנה",
};

export function formatQuantity(quantity: number, unit: string): string {
  const n = Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(1);
  const u = quantity === 1 && SINGULAR_UNITS[unit] ? SINGULAR_UNITS[unit] : unit;
  return n + " " + u;
}

export interface SampleRecipe {
  id: string;
  emoji: string;
  cover: string;
  title: string;
  time: string;
  servings: string;
  match: string;
  matchTone: ChipTone;
  tag: string;
  missing: number;
}

export const SAMPLE_RECIPES: SampleRecipe[] = [
  { id: "shakshuka", emoji: "🍳", cover: "linear-gradient(135deg,#FEF0E4,#FDE2C8)", title: "שקשוקה עגבניות שרי ופטה", time: "20 דק׳", servings: "2 מנות", match: "100% במלאי", matchTone: "ok", tag: "מנצל עגבניות שרי (3 ימים)", missing: 0 },
  { id: "mushroom-pasta", emoji: "🍝", cover: "linear-gradient(135deg,#E5F4EE,#CBEAD9)", title: "פסטה שמנת פטריות מהירה", time: "25 דק׳", servings: "3 מנות", match: "85% במלאי", matchTone: "warn", tag: "מנצל שמנת מתוקה + פסטה", missing: 1 },
  { id: "salmon-oven", emoji: "🐟", cover: "linear-gradient(135deg,#E0F2FE,#BAE6FD)", title: "סלמון בתנור עם שמן זית ולימון", time: "30 דק׳", servings: "2 מנות", match: "80% במלאי", matchTone: "warn", tag: "צמחוני/דגים · בריא", missing: 2 },
];

export interface SampleShoppingItem {
  id: string;
  name: string;
  meta: string;
  chip: SampleChip;
  done?: boolean;
  hideOnPhone?: boolean;
}

export interface SampleShoppingDept {
  id: string;
  title: string;
  items: SampleShoppingItem[];
}

export const SAMPLE_SHOPPING: SampleShoppingDept[] = [
  {
    id: "dairy",
    title: "🥛 מוצרי חלב וביצים",
    items: [
      { id: "s-eggs", name: "ביצים L (תבנית 12)", meta: "תבנית 1 · נותרו 4 במלאי (מינ׳ 6)", chip: { text: "מלאי נמוך", tone: "warn" } },
      { id: "s-milk", name: "חלב תנובה 3%", meta: "2 קרטונים · עומד לפוג בעוד יומיים", chip: { text: "תפוגה", tone: "danger" } },
      { id: "s-cottage", name: "קוטג׳ 5%", meta: "2 גביעים · מחיר אחרון ₪6.20", chip: { text: "ידני", tone: "neutral" }, hideOnPhone: true },
    ],
  },
  {
    id: "produce",
    title: "🥬 ירקות ופירות",
    items: [
      { id: "s-tomatoes", name: "עגבניות בשלות", meta: "1 ק״ג · למתכון שקשוקה", chip: { text: "מתכון", tone: "accent" } },
      { id: "s-cucumbers", name: "מלפפונים", meta: "6 יח׳ · הוספה ידנית", chip: { text: "ידני", tone: "neutral" } },
      { id: "s-avocado", name: "אבוקדו", meta: "3 יח׳ · נאסף ע״י אופק", chip: { text: "נאסף", tone: "ok" }, done: true },
    ],
  },
];
