import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { CatalogNav } from "@/components/catalog/catalog-nav";
import { ManageForm, OpButton } from "@/components/catalog/manage-forms";
import { getViewer } from "@/lib/viewer";
import { listParentProducts } from "@/lib/catalog";
import { getInventory } from "@/lib/stock";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "מוצרי אב" };

function DemoCatalogNotice() {
  return (
    <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
      <div className="fw7">הקטלוג נשמר במסד הנתונים של הבית</div>
      <div className="fs13 sec">במצב הדגמה מוצגים נתוני דוגמה בלבד. כדי לנהל מיקומים, מוצרים, יחידות וחנויות צריך להתחבר ולבחור בית.</div>
      <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
    </div>
  );
}

export default async function ParentsPage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return <AppShell title="מוצרי אב" showSearch={false}><DemoCatalogNotice /></AppShell>;
  }
  const hid = viewer.household.id;
  const [parents, inventory] = await Promise.all([listParentProducts(hid), getInventory(hid)]);
  return (
    <AppShell title="מוצרי אב" subtitle="למשל ״חלב״ מעל כמה סוגים של חלב" showSearch={false}>
      <CatalogNav active="/catalog/parents" />
      <div className="card col" style={{ gap: 8 }}>
        {parents.length ? parents.map((pp) => {
          const children = inventory.filter((i) => i.parentId === pp.id);
          return (
            <div key={pp.id} className="list-row col" style={{ alignItems: "stretch", gap: 6 }}>
              <div className="row-between">
                <div className="fs13 fw7">{pp.name}</div>
                <span className="row-center" style={{ gap: 6 }}>
                  <span className="chip primary">סה״כ {formatNumber(children.reduce((a, c) => a + c.quantity, 0))}</span>
                  <OpButton op="parent.delete" id={pp.id} confirm={"למחוק את מוצר האב " + pp.name + "? המוצרים עצמם לא יימחקו."}>מחיקה</OpButton>
                </span>
              </div>
              {children.length ? children.map((c) => (
                <Link key={c.id} href={"/products/" + c.id} className="row-between fs12 sec" style={{ paddingInlineStart: 8 }}>
                  <span>{c.emoji} {c.name}</span><span>{formatNumber(c.quantity)} {c.unitPlural ?? c.unitName ?? ""}</span>
                </Link>
              )) : <div className="fs11 muted">אין עדיין מוצרים משויכים. שייכו מוצר למוצר אב בעריכת המוצר.</div>}
            </div>
          );
        }) : <div className="fs12 muted">אין עדיין מוצרי אב.</div>}
      </div>
      <div className="card col" style={{ gap: 10 }}>
        <div className="card-title"><span>מוצר אב חדש</span></div>
        <ManageForm>
          <input type="hidden" name="op" value="parent.create" />
          <input className="input" name="name" placeholder="למשל: חלב" aria-label="שם מוצר האב" required style={{ flex: 1, minWidth: 140 }} />
          <button type="submit" className="btn btn-primary btn-sm">הוספה</button>
        </ManageForm>
      </div>
    </AppShell>
  );
}
