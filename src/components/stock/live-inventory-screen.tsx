"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, ClipboardList, History, Minus, Package, Plus, Sparkles, Tags, TriangleAlert } from "lucide-react";
import { useDemoStore } from "@/components/demo-store";
import { useSearch } from "@/components/app-shell";
import { consumeAction, purchaseAction } from "@/app/stock-actions";
import { expiryLabel } from "@/lib/dates";
import { formatQty } from "@/lib/format";
import type { LiveItem, LocationOption } from "@/lib/inventory-view";
import { useStockAction } from "./use-stock-action";

type Filter = { kind: "all" } | { kind: "location"; id: string } | { kind: "category"; id: string } | { kind: "attention" };

export function ProductThumb({ emoji, imageUrl, size }: { emoji: string | null; imageUrl?: string | null; size?: number }) {
  const style = size ? { width: size, height: size, fontSize: Math.round(size * 0.55), borderRadius: Math.round(size * 0.3) } : undefined;
  if (imageUrl) {
    return (
      <div className="prod-thumb" style={{ ...style, overflow: "hidden", padding: 0 }} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </div>
    );
  }
  return <div className="prod-thumb" style={style} aria-hidden>{emoji || "📦"}</div>;
}

export function itemChips(item: LiveItem): { text: string; tone: string }[] {
  const chips: { text: string; tone: string }[] = [];
  if (item.quantity <= 0) chips.push({ text: "אזל מהמלאי", tone: "neutral" });
  if (item.expired) chips.push({ text: expiryLabel(item.daysLeft ?? 0, item.nextExpiryKind), tone: "danger" });
  else if (item.expiringSoon && item.daysLeft !== null) chips.push({ text: expiryLabel(item.daysLeft, item.nextExpiryKind), tone: item.daysLeft <= 2 ? "danger" : "warn" });
  if (item.lowStock) chips.push({ text: "מלאי נמוך (מינ׳ " + item.minQuantity + ")", tone: "warn" });
  if (item.openedCount) chips.push({ text: item.openedCount === 1 ? "פתוח" : item.openedCount + " פתוחים", tone: "info" });
  if (item.frozenQuantity > 0) chips.push({ text: "קפוא", tone: "info" });
  if (!chips.length && item.quantity > 0) chips.push({ text: item.daysLeft !== null ? expiryLabel(item.daysLeft, item.nextExpiryKind) : "תקין", tone: "ok" });
  return chips;
}

function LiveProductCard({ item }: { item: LiveItem }) {
  const { run, pending } = useStockAction();
  const router = useRouter();
  const href = "/products/" + item.id;
  const meta = [item.locationNames.join(", ") || null, item.categoryName].filter(Boolean).join(" · ") || "ללא מיקום";
  return (
    <article
      className="prod-card clickable compact-phone"
      onClick={() => router.push(href)}
      onKeyDown={(e) => {
        if (e.key === "Enter") router.push(href);
      }}
      tabIndex={0}
      aria-label={item.name}
    >
      <div className="prod-top">
        <ProductThumb emoji={item.emoji} imageUrl={item.imageUrl} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="prod-name">
            <Link href={href} onClick={(e) => e.stopPropagation()}>{item.name}</Link>
          </div>
          <div className="prod-meta">{meta}</div>
        </div>
      </div>
      <div className="prod-chips">
        {itemChips(item).map((c) => (
          <span key={c.text} className={"chip " + c.tone}>{c.text}</span>
        ))}
      </div>
      <div className="prod-foot">
        <div className="qty-stepper" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="qty-btn" disabled={pending || item.quantity <= 0} aria-label={"הפחתת " + item.name} onClick={() => run(consumeAction, { productId: item.id, quantity: item.step })}>
            <Minus size={13} strokeWidth={1.85} aria-hidden />
          </button>
          <span>{formatQty(item.quantity, item.unitName, item.unitPlural)}</span>
          <button type="button" className="qty-btn" disabled={pending} aria-label={"הוספת " + item.name} onClick={() => run(purchaseAction, { productId: item.id, quantity: item.step })}>
            <Plus size={13} strokeWidth={1.85} aria-hidden />
          </button>
        </div>
        <button
          type="button"
          className="btn btn-soft btn-sm"
          disabled={pending || item.quantity <= 0}
          onClick={(e) => {
            e.stopPropagation();
            run(consumeAction, { productId: item.id, quantity: item.step });
          }}
        >
          השתמשתי
        </button>
      </div>
    </article>
  );
}

export function LiveInventoryScreen({ items, locations }: { items: LiveItem[]; locations: LocationOption[] }) {
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [groupBy, setGroupBy] = useState<"location" | "category">("location");
  const { query } = useSearch();
  const { showToast } = useDemoStore();

  const inStock = items.filter((i) => i.quantity > 0);
  const expiring = inStock.filter((i) => i.expiringSoon || i.expired);
  const low = items.filter((i) => i.lowStock);
  const opened = inStock.filter((i) => i.openedCount > 0);

  const categories = (() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const i of inStock) {
      const id = i.categoryId ?? "none";
      const cur = map.get(id) ?? { id, name: i.categoryName ?? "ללא קטגוריה", count: 0 };
      cur.count += 1;
      map.set(id, cur);
    }
    return [...map.values()];
  })();

  const visible = useMemo(() => {
    const q = query.trim();
    return items.filter((i) => {
      if (q && !(i.name.includes(q) || (i.categoryName ?? "").includes(q) || (i.parentName ?? "").includes(q) || i.locationNames.some((l) => l.includes(q)))) return false;
      if (filter.kind === "location") return i.locationIds.includes(filter.id);
      if (filter.kind === "category") return (i.categoryId ?? "none") === filter.id;
      if (filter.kind === "attention") return i.quantity > 0 && (i.expiringSoon || i.expired || i.lowStock);
      return true;
    });
  }, [items, filter, query]);

  const kpis = [
    { value: inStock.length, label: "פריטים במלאי", Icon: Package, bg: "var(--primary-soft)", fg: "var(--primary-ink)" },
    { value: expiring.length, label: "עומד לפוג", Icon: Clock, bg: "var(--danger-soft)", fg: "var(--danger)" },
    { value: low.length, label: "מלאי נמוך", Icon: TriangleAlert, bg: "var(--warn-soft)", fg: "var(--warn)" },
    { value: opened.length, label: "מוצרים פתוחים", Icon: Sparkles, bg: "var(--info-soft)", fg: "var(--info)" },
  ];

  const attention = [...expiring.filter((i) => i.expired), ...expiring.filter((i) => !i.expired), ...low.filter((i) => !expiring.includes(i))].slice(0, 6);

  return (
    <>
      <div className="kpi-grid">
        {kpis.map(({ value, label, Icon, bg, fg }) => (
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

      <div className="row-between" style={{ gap: 8, flexWrap: "wrap" }}>
        <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
          <Link href="/products/new" className="btn btn-primary btn-sm"><Plus size={14} strokeWidth={1.85} aria-hidden /> מוצר חדש</Link>
          <Link href="/catalog" className="btn btn-secondary btn-sm"><Tags size={14} strokeWidth={1.85} aria-hidden /> קטלוג</Link>
          <Link href="/stock/count" className="btn btn-secondary btn-sm"><ClipboardList size={14} strokeWidth={1.85} aria-hidden /> ספירת מלאי</Link>
          <Link href="/stock/log" className="btn btn-secondary btn-sm"><History size={14} strokeWidth={1.85} aria-hidden /> יומן תנועות</Link>
        </div>
        <div className="seg" role="group" aria-label="קיבוץ סינון">
          <button type="button" className={"seg-item" + (groupBy === "location" ? " active" : "")} onClick={() => { setGroupBy("location"); setFilter({ kind: "all" }); }}>לפי מיקום</button>
          <button type="button" className={"seg-item" + (groupBy === "category" ? " active" : "")} onClick={() => { setGroupBy("category"); setFilter({ kind: "all" }); }}>לפי קטגוריה</button>
        </div>
      </div>

      <div className="pills-row" role="tablist" aria-label={groupBy === "location" ? "סינון לפי מיקום" : "סינון לפי קטגוריה"}>
        <button type="button" role="tab" aria-selected={filter.kind === "all"} className={"pill" + (filter.kind === "all" ? " active" : "")} onClick={() => setFilter({ kind: "all" })}>
          הכל ({inStock.length})
        </button>
        {groupBy === "location"
          ? locations.map((l) => (
              <button
                key={l.id}
                type="button"
                role="tab"
                aria-selected={filter.kind === "location" && filter.id === l.id}
                className={"pill" + (filter.kind === "location" && filter.id === l.id ? " active" : "")}
                onClick={() => setFilter({ kind: "location", id: l.id })}
              >
                {l.emoji} {l.name} ({inStock.filter((i) => i.locationIds.includes(l.id)).length})
              </button>
            ))
          : categories.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={filter.kind === "category" && filter.id === c.id}
                className={"pill" + (filter.kind === "category" && filter.id === c.id ? " active" : "")}
                onClick={() => setFilter({ kind: "category", id: c.id })}
              >
                {c.name} ({c.count})
              </button>
            ))}
        {expiring.length + low.length > 0 ? (
          <button type="button" role="tab" aria-selected={filter.kind === "attention"} className={"pill" + (filter.kind === "attention" ? " active" : "")} onClick={() => setFilter({ kind: "attention" })}>
            ⚠️ דורש תשומת לב ({new Set([...expiring, ...low]).size})
          </button>
        ) : null}
      </div>

      {expiring.length ? (
        <div className="alert-banner only-rail">
          <div className="row-center">
            <span style={{ color: "var(--accent-ink)" }}><Clock size={18} strokeWidth={1.85} aria-hidden /></span>
            <div>
              <div className="fs13 fw7">{expiring.length} מוצרים עומדים לפוג בקרוב</div>
              <div className="fs11 sec">{expiring.slice(0, 3).map((i) => i.name + (i.daysLeft !== null ? " (" + (i.daysLeft < 0 ? "פג" : i.daysLeft + " ימים") + ")" : "")).join(", ")}</div>
            </div>
          </div>
          <Link href="/recipes" className="btn btn-sm" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" }}>הצע מתכון</Link>
        </div>
      ) : null}

      <div className="wide-split main">
        <div className="col" style={{ gap: 12 }}>
          {visible.length ? (
            <div className="prod-grid desktop-3">
              {visible.map((p) => <LiveProductCard key={p.id} item={p} />)}
            </div>
          ) : items.length ? (
            <div className="card" style={{ textAlign: "center", color: "var(--text-secondary)" }}>לא נמצאו מוצרים מתאימים</div>
          ) : (
            <div className="card col" style={{ gap: 10, alignItems: "center", textAlign: "center", padding: 24 }}>
              <div style={{ fontSize: 36 }} aria-hidden>🧺</div>
              <div className="fw7">הקטלוג של הבית עדיין ריק</div>
              <div className="fs12 sec">הוסיפו מוצרי בסיס ותבלינים בלחיצה, או צרו מוצר חדש.</div>
              <div className="row-center" style={{ gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                <Link href="/catalog/quick-add" className="btn btn-primary btn-sm">הוספה מהירה של מוצרי בסיס</Link>
                <Link href="/products/new" className="btn btn-secondary btn-sm">מוצר חדש</Link>
              </div>
            </div>
          )}
        </div>

        <aside className="col only-sidebar" style={{ gap: 12 }}>
          <div className="card col" style={{ gap: 10 }}>
            <div className="card-title"><span>תשומת לב השבוע</span><span className={"chip " + (attention.length ? "danger" : "ok")}>{attention.length} התראות</span></div>
            {attention.length ? attention.map((i) => (
              <div className="list-row" key={i.id} style={{ padding: "9px 11px" }}>
                <span style={{ fontSize: 19 }} aria-hidden>{i.emoji || "📦"}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="fs13 fw6"><Link href={"/products/" + i.id}>{i.name}</Link></div>
                  <div className="fs11 muted">
                    {i.expired || i.expiringSoon ? (i.openedCount ? "פתוח · " : "") + expiryLabel(i.daysLeft ?? 0, i.nextExpiryKind) : "נותרו " + formatQty(i.quantity, i.unitName, i.unitPlural) + " (מתחת למינימום " + i.minQuantity + ")"}
                  </div>
                </div>
                {i.lowStock && !(i.expired || i.expiringSoon) ? (
                  <Link href="/shopping" className="chip primary">+ לקניות</Link>
                ) : (
                  <button type="button" className="chip ok" onClick={() => showToast("אפשר לעדכן את התפוגה בדף המוצר")}>לבדיקה</button>
                )}
              </div>
            )) : <div className="fs12 muted">אין התראות כרגע 🎉</div>}
          </div>
          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>קיצורי דרך</span></div>
            <Link href="/catalog/quick-add" className="list-row" style={{ padding: "9px 11px" }}><span aria-hidden>⚡</span><div style={{ flex: 1 }}><div className="fs13 fw6">הוספה מהירה</div><div className="fs11 muted">מוצרי בסיס ותבלינים</div></div></Link>
            <Link href="/catalog/locations" className="list-row" style={{ padding: "9px 11px" }}><span aria-hidden>🗄️</span><div style={{ flex: 1 }}><div className="fs13 fw6">מיקומים ואזורי אחסון</div><div className="fs11 muted">{locations.length} מיקומים</div></div></Link>
            <Link href="/stock/count" className="list-row" style={{ padding: "9px 11px" }}><span aria-hidden>📋</span><div style={{ flex: 1 }}><div className="fs13 fw6">ספירת מלאי</div><div className="fs11 muted">עדכון כמויות לפי מה שיש בפועל</div></div></Link>
          </div>
        </aside>
      </div>
    </>
  );
}
