import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { CatalogNav } from "@/components/catalog/catalog-nav";
import { ManageForm, OpButton } from "@/components/catalog/manage-forms";
import { getViewer } from "@/lib/viewer";
import { getPriceSummaries, listProducts, listStores } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";

export const metadata: Metadata = { title: "חנויות ומחירים" };

function DemoCatalogNotice() {
  return (
    <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
      <div className="fw7">הקטלוג נשמר במסד הנתונים של הבית</div>
      <div className="fs13 sec">במצב הדגמה מוצגים נתוני דוגמה בלבד. כדי לנהל מיקומים, מוצרים, יחידות וחנויות צריך להתחבר ולבחור בית.</div>
      <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
    </div>
  );
}

export default async function StoresPage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return <AppShell title="חנויות ומחירים" showSearch={false}><DemoCatalogNotice /></AppShell>;
  }
  const hid = viewer.household.id;
  const [stores, prods, prices] = await Promise.all([listStores(hid), listProducts(hid), getPriceSummaries(hid)]);
  const priced = prods.filter((p) => prices.has(p.product.id));
  return (
    <AppShell title="חנויות ומחירים" subtitle="חנויות, חנות ברירת מחדל, מחיר אחרון ומחיר ממוצע" showSearch={false}>
      <CatalogNav active="/catalog/stores" />
      <div className="wide-split">
        <div className="card col" style={{ gap: 6 }}>
          <div className="card-title"><span>חנויות ({stores.length})</span></div>
          {stores.map((s) => (
            <div key={s.id} className="list-row" style={{ padding: "8px 11px" }}>
              <div style={{ flex: 1 }} className="fs13 fw6">🏪 {s.name}</div>
              <span className="fs11 muted">{prods.filter((p) => p.product.defaultStoreId === s.id).length} מוצרים כברירת מחדל</span>
              <OpButton op="store.delete" id={s.id} confirm={"למחוק את החנות " + s.name + "?"}>מחיקה</OpButton>
            </div>
          ))}
          <ManageForm>
            <input type="hidden" name="op" value="store.create" />
            <input className="input" name="name" placeholder="שם החנות" aria-label="שם החנות" required style={{ flex: 1, minWidth: 140 }} />
            <button type="submit" className="btn btn-primary btn-sm">הוספה</button>
          </ManageForm>
        </div>
        <div className="card col" style={{ gap: 6 }}>
          <div className="card-title"><span>מחירים לפי מוצר</span></div>
          {priced.length ? priced.map((p) => {
            const s = prices.get(p.product.id)!;
            return (
              <Link key={p.product.id} href={"/products/" + p.product.id} className="list-row" style={{ padding: "8px 11px" }}>
                <div style={{ flex: 1 }}>
                  <div className="fs13 fw6">{p.product.emoji} {p.product.name}</div>
                  <div className="fs11 muted">{s.lastStoreName ?? "ללא חנות"} · {s.count} רשומות</div>
                </div>
                <span className="chip neutral">אחרון {formatPrice(s.lastPrice)}</span>
                <span className="chip primary">ממוצע {formatPrice(s.averagePrice)}</span>
              </Link>
            );
          }) : <div className="fs12 muted">עוד לא נרשמו מחירים. אפשר לרשום מחיר בדף המוצר או בעת קנייה.</div>}
        </div>
      </div>
    </AppShell>
  );
}
