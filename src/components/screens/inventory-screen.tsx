"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Minus, Package, Plus, Sparkles, TriangleAlert } from "lucide-react";
import {
  SAMPLE_LOCATIONS,
  SAMPLE_PRODUCTS,
  SAMPLE_TOTAL_ITEMS,
  formatQuantity,
  type LocationId,
  type SampleProduct,
} from "@/lib/sample-data";
import { useDemoStore } from "@/components/demo-store";
import { useSearch } from "@/components/app-shell";

type Filter = "all" | LocationId;

export function ProductCard({ product, compactOnPhone = true }: { product: SampleProduct; compactOnPhone?: boolean }) {
  const { quantities, adjustQuantity, markUsed } = useDemoStore();
  const qty = quantities[product.id] ?? product.quantity;
  const router = useRouter();
  const href = product.id === "milk-3" ? "/products/milk-3" : "/products/" + product.id;
  return (
    <article
      className={"prod-card clickable" + (compactOnPhone ? " compact-phone" : "")}
      onClick={() => router.push(href)}
      onKeyDown={(e) => {
        if (e.key === "Enter") router.push(href);
      }}
      tabIndex={0}
      aria-label={product.name}
    >
      <div className="prod-top">
        <div className="prod-thumb" aria-hidden>{product.emoji}</div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="prod-name">
            <Link href={href} onClick={(e) => e.stopPropagation()}>{product.name}</Link>
          </div>
          <div className="prod-meta">{product.meta}</div>
        </div>
      </div>
      <div className="prod-chips">
        {product.chips.map((c) => (
          <span key={c.text} className={"chip " + c.tone}>{c.text}</span>
        ))}
      </div>
      <div className="prod-foot">
        <div className="qty-stepper" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="qty-btn" aria-label={"הפחתת " + product.name} onClick={() => adjustQuantity(product.id, -product.step)}>
            <Minus size={13} strokeWidth={1.85} aria-hidden />
          </button>
          <span>{formatQuantity(qty, product.unit)}</span>
          <button type="button" className="qty-btn" aria-label={"הוספת " + product.name} onClick={() => adjustQuantity(product.id, product.step)}>
            <Plus size={13} strokeWidth={1.85} aria-hidden />
          </button>
        </div>
        <button
          type="button"
          className="btn btn-soft btn-sm"
          disabled={qty <= 0}
          onClick={(e) => {
            e.stopPropagation();
            markUsed(product.id);
          }}
        >
          השתמשתי
        </button>
      </div>
    </article>
  );
}

function Kpis() {
  const items = [
    { value: 42, label: "פריטים במלאי", Icon: Package, bg: "var(--primary-soft)", fg: "var(--primary-ink)" },
    { value: 4, label: "עומד לפוג", Icon: Clock, bg: "var(--danger-soft)", fg: "var(--danger)" },
    { value: 3, label: "מלאי נמוך", Icon: TriangleAlert, bg: "var(--warn-soft)", fg: "var(--warn)" },
    { value: 5, label: "מוצרים פתוחים", Icon: Sparkles, bg: "var(--info-soft)", fg: "var(--info)" },
  ];
  return (
    <div className="kpi-grid">
      {items.map(({ value, label, Icon, bg, fg }) => (
        <div className="kpi-card" key={label}>
          <div className="kpi-icon" style={{ background: bg, color: fg }}>
            <Icon size={18} strokeWidth={1.85} aria-hidden />
          </div>
          <div>
            <div className="kpi-val">{value}</div>
            <div className="kpi-lbl">{label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function InventoryScreen() {
  const [filter, setFilter] = useState<Filter>("all");
  const { query } = useSearch();
  const { showToast } = useDemoStore();

  const products = useMemo(() => {
    const q = query.trim();
    return SAMPLE_PRODUCTS.filter((p) => (filter === "all" || p.location === filter) && (!q || p.name.includes(q) || p.meta.includes(q)));
  }, [filter, query]);

  return (
    <>
      <Kpis />
      <div className="pills-row" role="tablist" aria-label="סינון לפי מיקום">
        <button type="button" role="tab" aria-selected={filter === "all"} className={"pill" + (filter === "all" ? " active" : "")} onClick={() => setFilter("all")}>
          הכל ({SAMPLE_TOTAL_ITEMS})
        </button>
        {SAMPLE_LOCATIONS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="tab"
            aria-selected={filter === l.id}
            className={"pill" + (filter === l.id ? " active" : "") + (l.id === "storage" ? " not-phone" : "")}
            onClick={() => setFilter(l.id)}
          >
            {l.emoji} {l.name} ({l.count})
          </button>
        ))}
      </div>

      <div className="alert-banner only-rail">
        <div className="row-center">
          <span style={{ color: "var(--accent-ink)" }}><Clock size={18} strokeWidth={1.85} aria-hidden /></span>
          <div>
            <div className="fs13 fw7">4 מוצרים עומדים לפוג השבוע</div>
            <div className="fs11 sec">חלב 3% (יומיים), שמנת מתוקה (3 ימים), עגבניות שרי</div>
          </div>
        </div>
        <Link href="/recipes" className="btn btn-sm" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" }}>הצע מתכון</Link>
      </div>

      <div className="wide-split main">
        <div className="col" style={{ gap: 12 }}>
          {products.length ? (
            <div className="prod-grid desktop-3">
              {products.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          ) : (
            <div className="card" style={{ textAlign: "center", color: "var(--text-secondary)" }}>לא נמצאו מוצרים מתאימים</div>
          )}
        </div>

        <aside className="col only-sidebar" style={{ gap: 12 }}>
          <div className="card col" style={{ gap: 10 }}>
            <div className="card-title"><span>תשומת לב השבוע</span><span className="chip danger">4 התראות</span></div>
            <div className="list-row" style={{ padding: "9px 11px" }}>
              <span style={{ fontSize: 19 }} aria-hidden>🥛</span>
              <div style={{ flex: 1 }}><div className="fs13 fw6">חלב תנובה 3%</div><div className="fs11 muted">פתוח · פג בעוד יומיים</div></div>
              <button type="button" className="chip ok" onClick={() => showToast("סומן: חלב 3% עדיין טוב")}>עדיין טוב</button>
            </div>
            <div className="list-row" style={{ padding: "9px 11px" }}>
              <span style={{ fontSize: 19 }} aria-hidden>🥚</span>
              <div style={{ flex: 1 }}><div className="fs13 fw6">ביצים L</div><div className="fs11 muted">נותרו 4 (מתחת למינימום 6)</div></div>
              <Link href="/shopping" className="chip primary">+ לקניות</Link>
            </div>
            <div className="list-row" style={{ padding: "9px 11px" }}>
              <span style={{ fontSize: 19 }} aria-hidden>🍅</span>
              <div style={{ flex: 1 }}><div className="fs13 fw6">עגבניות שרי תמר</div><div className="fs11 muted">תפוגה בעוד 3 ימים</div></div>
              <Link href="/recipes" className="chip accent">למתכון</Link>
            </div>
          </div>
          <div className="card col" style={{ gap: 8, background: "var(--primary-soft)", borderColor: "color-mix(in srgb, var(--primary) 20%, transparent)" }}>
            <div className="row-between">
              <div className="fs13 fw7 row-center" style={{ color: "var(--primary-ink)" }}><Sparkles size={15} strokeWidth={1.85} aria-hidden /> ניצול המלאי החודש</div>
              <span className="chip ok">94%</span>
            </div>
            <div className="fs12 sec">94% מהמוצרים נוצלו לפני תפוגה · רק פריט 1 נזרק</div>
            <div className="prog-track"><div className="prog-fill" style={{ width: "94%" }} /></div>
          </div>
        </aside>
      </div>
    </>
  );
}
