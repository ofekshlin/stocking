import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { CatalogNav } from "@/components/catalog/catalog-nav";
import { getViewer } from "@/lib/viewer";
import { getPriceSummaries, listProducts } from "@/lib/catalog";
import { getInventory } from "@/lib/stock";
import { formatPrice, formatQty } from "@/lib/format";

export const metadata: Metadata = { title: "קטלוג מוצרים" };

function DemoCatalogNotice() {
  return (
    <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
      <div className="fw7">הקטלוג נשמר במסד הנתונים של הבית</div>
      <div className="fs13 sec">במצב הדגמה מוצגים נתוני דוגמה בלבד. כדי לנהל מיקומים, מוצרים, יחידות וחנויות צריך להתחבר ולבחור בית.</div>
      <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
    </div>
  );
}

export default async function CatalogPage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="קטלוג מוצרים" subtitle="מוצרים, מיקומים, יחידות וחנויות" showSearch={false}>
        <DemoCatalogNotice />
      </AppShell>
    );
  }
  const hid = viewer.household.id;
  const [rows, inventory, prices] = await Promise.all([listProducts(hid), getInventory(hid), getPriceSummaries(hid)]);
  const qty = new Map(inventory.map((i) => [i.id, i]));
  return (
    <AppShell title="קטלוג מוצרים" subtitle={rows.length + " מוצרים בקטלוג של " + viewer.household.name} showSearch={false}
      headerActions={<div className="row-center" style={{ gap: 6 }}><Link href="/catalog/quick-add" className="btn btn-secondary btn-sm">הוספה מהירה</Link><Link href="/products/new" className="btn btn-primary btn-sm"><Plus size={14} strokeWidth={1.85} aria-hidden /> מוצר חדש</Link></div>}>
      <CatalogNav active="/catalog" />
      {rows.length ? (
        <div className="card col" style={{ gap: 6 }}>
          {rows.map(({ product: p, categoryName, locationName, unitName, unitPlural, parentName }) => {
            const item = qty.get(p.id);
            const price = prices.get(p.id);
            return (
              <Link key={p.id} href={"/products/" + p.id} className="list-row" style={{ padding: "9px 11px" }}>
                <div className="prod-thumb" style={{ width: 38, height: 38, fontSize: 20, overflow: "hidden" }} aria-hidden>
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (p.emoji || "📦")}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="fs13 fw6">{p.name}{parentName ? <span className="fs11 muted"> · אב: {parentName}</span> : null}</div>
                  <div className="fs11 muted">{[categoryName, locationName, price?.lastPrice != null ? "מחיר אחרון " + formatPrice(price.lastPrice) : null].filter(Boolean).join(" · ") || "—"}</div>
                </div>
                <span className={"chip " + (item && item.quantity > 0 ? "ok" : "neutral")}>{formatQty(item?.quantity ?? 0, unitName, unitPlural)}</span>
                <span className="chip neutral not-phone">עריכה</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
          <div className="fw7">אין עדיין מוצרים בקטלוג</div>
          <div className="row-center" style={{ gap: 8 }}>
            <Link href="/catalog/quick-add" className="btn btn-primary btn-sm">הוספה מהירה של מוצרי בסיס</Link>
            <Link href="/products/new" className="btn btn-secondary btn-sm">מוצר חדש</Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
