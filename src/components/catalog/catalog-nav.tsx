import Link from "next/link";

const TABS = [
  { href: "/catalog", label: "מוצרים" },
  { href: "/catalog/locations", label: "מיקומים" },
  { href: "/catalog/categories", label: "קטגוריות" },
  { href: "/catalog/units", label: "יחידות והמרות" },
  { href: "/catalog/parents", label: "מוצרי אב" },
  { href: "/catalog/stores", label: "חנויות ומחירים" },
  { href: "/catalog/quick-add", label: "הוספה מהירה" },
];

export function CatalogNav({ active }: { active: string }) {
  return (
    <nav className="pills-row" aria-label="קטלוג">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className={"pill" + (t.href === active ? " active" : "")} aria-current={t.href === active ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
