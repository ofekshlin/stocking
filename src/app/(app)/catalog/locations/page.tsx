import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { CatalogNav } from "@/components/catalog/catalog-nav";
import { ManageForm, OpButton } from "@/components/catalog/manage-forms";
import { getViewer } from "@/lib/viewer";
import { listLocations } from "@/lib/catalog";
import { getInventory } from "@/lib/stock";

export const metadata: Metadata = { title: "מיקומים ואזורי אחסון" };

function DemoCatalogNotice() {
  return (
    <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
      <div className="fw7">הקטלוג נשמר במסד הנתונים של הבית</div>
      <div className="fs13 sec">במצב הדגמה מוצגים נתוני דוגמה בלבד. כדי לנהל מיקומים, מוצרים, יחידות וחנויות צריך להתחבר ולבחור בית.</div>
      <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
    </div>
  );
}

export default async function LocationsPage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="מיקומים ואזורי אחסון" showSearch={false}>
        <DemoCatalogNotice />
      </AppShell>
    );
  }
  const hid = viewer.household.id;
  const [locations, inventory] = await Promise.all([listLocations(hid), getInventory(hid)]);
  return (
    <AppShell title="מיקומים ואזורי אחסון" subtitle="מקרר, מקפיא, מזווה, מטבח, מחסן ומיקומים משלכם" showSearch={false}>
      <CatalogNav active="/catalog/locations" />
      <div className="card col" style={{ gap: 8 }}>
        {locations.map((l, i) => (
          <details key={l.id} className="manage-item">
            <summary className="list-row" style={{ padding: "9px 11px" }}>
              <span style={{ fontSize: 20 }} aria-hidden>{l.emoji}</span>
              <div style={{ flex: 1 }}>
                <div className="fs13 fw6">{l.name} {l.isFreezer ? <span className="chip info">מקפיא</span> : null}</div>
                <div className="fs11 muted">{inventory.filter((p) => p.quantity > 0 && p.locationIds.includes(l.id)).length} מוצרים במלאי</div>
              </div>
              <span className="row-center" style={{ gap: 4 }}>
                {i > 0 ? <OpButton op="location.up" id={l.id} label="הזזה למעלה">↑</OpButton> : null}
                {i < locations.length - 1 ? <OpButton op="location.down" id={l.id} label="הזזה למטה">↓</OpButton> : null}
                <span className="chip neutral">עריכה</span>
              </span>
            </summary>
            <div className="col" style={{ gap: 8, padding: "8px 4px" }}>
              <ManageForm resetOnSuccess={false}>
                <input type="hidden" name="op" value="location.update" />
                <input type="hidden" name="id" value={l.id} />
                <input className="input" name="emoji" defaultValue={l.emoji ?? ""} aria-label="אייקון" style={{ width: 64 }} maxLength={4} />
                <input className="input" name="name" defaultValue={l.name} aria-label="שם המיקום" style={{ flex: 1, minWidth: 120 }} required maxLength={40} />
                <label className="row-center fs12" style={{ gap: 5 }}><input type="checkbox" name="isFreezer" defaultChecked={l.isFreezer} /> מקפיא</label>
                <button type="submit" className="btn btn-primary btn-sm">שמירה</button>
              </ManageForm>
              <OpButton op="location.delete" id={l.id} className="btn btn-danger-soft btn-sm" confirm={"למחוק את המיקום " + l.name + "?"}>מחיקת המיקום</OpButton>
            </div>
          </details>
        ))}
      </div>
      <div className="card col" style={{ gap: 10 }}>
        <div className="card-title"><span>מיקום חדש</span></div>
        <ManageForm>
          <input type="hidden" name="op" value="location.create" />
          <input className="input" name="emoji" placeholder="📍" aria-label="אייקון" style={{ width: 64 }} maxLength={4} />
          <input className="input" name="name" placeholder="למשל: ארון תבלינים" aria-label="שם המיקום" style={{ flex: 1, minWidth: 140 }} required maxLength={40} />
          <label className="row-center fs12" style={{ gap: 5 }}><input type="checkbox" name="isFreezer" /> מקפיא</label>
          <button type="submit" className="btn btn-primary btn-sm">הוספה</button>
        </ManageForm>
      </div>
      <Link href="/inventory" className="fs12" style={{ color: "var(--primary-ink)" }}>חזרה למלאי ←</Link>
    </AppShell>
  );
}
