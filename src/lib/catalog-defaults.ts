// Default catalog content seeded for every household (milestone 4).

export interface DefaultLocation {
  name: string;
  emoji: string;
  isFreezer?: boolean;
}

export const DEFAULT_LOCATIONS: DefaultLocation[] = [
  { name: "מקרר", emoji: "❄️" },
  { name: "מקפיא", emoji: "🧊", isFreezer: true },
  { name: "מזווה", emoji: "🥫" },
  { name: "מטבח", emoji: "🍳" },
  { name: "מחסן", emoji: "📦" },
];

export interface DefaultCategory {
  name: string;
  emoji: string;
  storeDepartment: string;
  defaultShelfLifeDays: number | null;
}

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: "מוצרי חלב וביצים", emoji: "🥛", storeDepartment: "מוצרי חלב וביצים", defaultShelfLifeDays: 10 },
  { name: "ירקות ופירות", emoji: "🥬", storeDepartment: "ירקות ופירות", defaultShelfLifeDays: 6 },
  { name: "לחם ומאפים", emoji: "🍞", storeDepartment: "לחם ומאפים", defaultShelfLifeDays: 4 },
  { name: "בשר, עוף ודגים", emoji: "🍗", storeDepartment: "בשר ודגים", defaultShelfLifeDays: 3 },
  { name: "קפואים", emoji: "🧊", storeDepartment: "קפואים", defaultShelfLifeDays: 180 },
  { name: "שימורים ויבשים", emoji: "🥫", storeDepartment: "שימורים", defaultShelfLifeDays: 365 },
  { name: "פסטה, אורז ודגנים", emoji: "🍝", storeDepartment: "יבשים", defaultShelfLifeDays: 365 },
  { name: "תבלינים ורטבים", emoji: "🧂", storeDepartment: "תבלינים", defaultShelfLifeDays: 540 },
  { name: "חטיפים וממתקים", emoji: "🍫", storeDepartment: "חטיפים", defaultShelfLifeDays: 120 },
  { name: "שתייה", emoji: "🥤", storeDepartment: "משקאות", defaultShelfLifeDays: 180 },
  { name: "ניקיון וחד־פעמי", emoji: "🧽", storeDepartment: "ניקיון", defaultShelfLifeDays: null },
  { name: "אחר", emoji: "📦", storeDepartment: "כללי", defaultShelfLifeDays: null },
];

export interface DefaultUnit {
  name: string;
  pluralName?: string;
}

export const DEFAULT_UNITS: DefaultUnit[] = [
  { name: "יחידה", pluralName: "יח׳" },
  { name: "חבילה", pluralName: "חבילות" },
  { name: "קרטון", pluralName: "קרטונים" },
  { name: "קופסה", pluralName: "קופסאות" },
  { name: "שקית", pluralName: "שקיות" },
  { name: "גביע", pluralName: "גביעים" },
  { name: "צנצנת", pluralName: "צנצנות" },
  { name: "בקבוק", pluralName: "בקבוקים" },
  { name: "תבנית", pluralName: "תבניות" },
  { name: "ק״ג" },
  { name: "גרם", pluralName: "גר׳" },
  { name: "ליטר" },
  { name: "מ״ל" },
];

/** Generic conversions: 1 from = factor × to. */
export const DEFAULT_CONVERSIONS: { from: string; to: string; factor: number }[] = [
  { from: "ק״ג", to: "גרם", factor: 1000 },
  { from: "ליטר", to: "מ״ל", factor: 1000 },
];

export const DEFAULT_STORES = ["שופרסל", "רמי לוי", "יוחננוף", "אושר עד", "ויקטורי"];

export interface QuickAddItem {
  name: string;
  emoji: string;
  category: string;
  location: string;
  unit: string;
  shelfLifeDays?: number;
}

export interface QuickAddGroup {
  id: string;
  title: string;
  items: QuickAddItem[];
}

/** HomeCheck-style quick add of basics and spices (SHL-100). */
export const QUICK_ADD_GROUPS: QuickAddGroup[] = [
  {
    id: "basics",
    title: "מוצרי בסיס",
    items: [
      { name: "חלב", emoji: "🥛", category: "מוצרי חלב וביצים", location: "מקרר", unit: "קרטון", shelfLifeDays: 7 },
      { name: "ביצים", emoji: "🥚", category: "מוצרי חלב וביצים", location: "מקרר", unit: "יחידה", shelfLifeDays: 21 },
      { name: "לחם", emoji: "🍞", category: "לחם ומאפים", location: "מטבח", unit: "יחידה", shelfLifeDays: 4 },
      { name: "חמאה", emoji: "🧈", category: "מוצרי חלב וביצים", location: "מקרר", unit: "חבילה", shelfLifeDays: 30 },
      { name: "גבינה לבנה", emoji: "🧀", category: "מוצרי חלב וביצים", location: "מקרר", unit: "גביע", shelfLifeDays: 10 },
      { name: "קוטג׳", emoji: "🧀", category: "מוצרי חלב וביצים", location: "מקרר", unit: "גביע", shelfLifeDays: 10 },
      { name: "יוגורט", emoji: "🥛", category: "מוצרי חלב וביצים", location: "מקרר", unit: "גביע", shelfLifeDays: 14 },
      { name: "קמח", emoji: "🌾", category: "פסטה, אורז ודגנים", location: "מזווה", unit: "ק״ג", shelfLifeDays: 365 },
      { name: "סוכר", emoji: "🍬", category: "שימורים ויבשים", location: "מזווה", unit: "ק״ג", shelfLifeDays: 730 },
      { name: "אורז", emoji: "🍚", category: "פסטה, אורז ודגנים", location: "מזווה", unit: "ק״ג", shelfLifeDays: 365 },
      { name: "פסטה", emoji: "🍝", category: "פסטה, אורז ודגנים", location: "מזווה", unit: "חבילה", shelfLifeDays: 365 },
      { name: "שמן קנולה", emoji: "🫗", category: "תבלינים ורטבים", location: "מזווה", unit: "בקבוק", shelfLifeDays: 365 },
      { name: "שמן זית", emoji: "🫒", category: "תבלינים ורטבים", location: "מזווה", unit: "בקבוק", shelfLifeDays: 365 },
      { name: "רסק עגבניות", emoji: "🍅", category: "שימורים ויבשים", location: "מזווה", unit: "קופסה", shelfLifeDays: 365 },
      { name: "טונה", emoji: "🐟", category: "שימורים ויבשים", location: "מזווה", unit: "קופסה", shelfLifeDays: 730 },
      { name: "בצל", emoji: "🧅", category: "ירקות ופירות", location: "מטבח", unit: "יחידה", shelfLifeDays: 30 },
      { name: "שום", emoji: "🧄", category: "ירקות ופירות", location: "מטבח", unit: "יחידה", shelfLifeDays: 30 },
      { name: "תפוחי אדמה", emoji: "🥔", category: "ירקות ופירות", location: "מטבח", unit: "ק״ג", shelfLifeDays: 21 },
      { name: "עגבניות", emoji: "🍅", category: "ירקות ופירות", location: "מקרר", unit: "ק״ג", shelfLifeDays: 7 },
      { name: "מלפפונים", emoji: "🥒", category: "ירקות ופירות", location: "מקרר", unit: "יחידה", shelfLifeDays: 7 },
      { name: "לימונים", emoji: "🍋", category: "ירקות ופירות", location: "מקרר", unit: "יחידה", shelfLifeDays: 14 },
      { name: "קפה", emoji: "☕", category: "שתייה", location: "מטבח", unit: "חבילה", shelfLifeDays: 180 },
      { name: "תה", emoji: "🍵", category: "שתייה", location: "מטבח", unit: "חבילה", shelfLifeDays: 365 },
      { name: "נייר טואלט", emoji: "🧻", category: "ניקיון וחד־פעמי", location: "מחסן", unit: "חבילה" },
      { name: "נייר סופג", emoji: "🧻", category: "ניקיון וחד־פעמי", location: "מחסן", unit: "חבילה" },
      { name: "סבון כלים", emoji: "🧴", category: "ניקיון וחד־פעמי", location: "מטבח", unit: "בקבוק" },
    ],
  },
  {
    id: "spices",
    title: "תבלינים",
    items: [
      { name: "מלח", emoji: "🧂", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 1095 },
      { name: "פלפל שחור", emoji: "🧂", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "פפריקה מתוקה", emoji: "🌶️", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "פפריקה חריפה", emoji: "🌶️", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "כמון", emoji: "🫙", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "כורכום", emoji: "🫙", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "קינמון", emoji: "🫙", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "אורגנו", emoji: "🌿", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "זעתר", emoji: "🌿", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "שום גבישי", emoji: "🧄", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "בצל מיובש", emoji: "🧅", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "עלי דפנה", emoji: "🍃", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "קארי", emoji: "🫙", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "בהרט", emoji: "🫙", category: "תבלינים ורטבים", location: "מטבח", unit: "קופסה", shelfLifeDays: 730 },
      { name: "אבקת אפייה", emoji: "🫙", category: "תבלינים ורטבים", location: "מזווה", unit: "קופסה", shelfLifeDays: 365 },
      { name: "תמצית וניל", emoji: "🫙", category: "תבלינים ורטבים", location: "מזווה", unit: "בקבוק", shelfLifeDays: 730 },
    ],
  },
];

/** Units that are usually counted in steps of 1 on product cards. */
export function defaultStepForUnit(unit: string | null | undefined): number {
  if (!unit) return 1;
  if (["גרם", "גר׳", "מ״ל"].includes(unit)) return 50;
  if (["ק״ג", "ליטר"].includes(unit)) return 0.5;
  return 1;
}
