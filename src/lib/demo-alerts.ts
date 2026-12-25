// Sample alerts shown in the notification center while signed out (demo mode).
// Shared so the sidebar notification badge shows the same count as the demo list.
export const DEMO_ALERTS = [
  { emoji: "🥛", title: "חלב תנובה 3% פג בעוד יומיים", sub: "פתוח · מקרר", chip: "תפוגה", tone: "danger" },
  { emoji: "🥛", title: "שמנת מתוקה 38% פגה בעוד 3 ימים", sub: "מקרר", chip: "תפוגה", tone: "warn" },
  { emoji: "🥚", title: "ביצים L מתחת לכמות המינימום", sub: "נותרו 4 · מינימום 6", chip: "מלאי נמוך", tone: "warn" },
  { emoji: "🔋", title: "שלט מזגן סלון · טעינה בקרוב", sub: "נטען לפני 45 יום", chip: "סוללות", tone: "accent" },
] as const;
