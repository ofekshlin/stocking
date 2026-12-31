"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { FileUp, Link as LinkIcon, Receipt } from "lucide-react";
import { linkReceiptAction, uploadReceiptAction, type ReceiptActionResult } from "@/app/receipt-actions";
import { useDemoStore } from "@/components/demo-store";
import { FileField } from "@/components/ui/file-field";
import { formatIsraeliInput } from "@/lib/dates";
import { clearPendingShareAction, chooseShareHouseholdAction } from "@/app/share-actions";

const handledListeners = new Set<() => void>();
function subscribeHandled(cb: () => void) {
  handledListeners.add(cb);
  return () => {
    handledListeners.delete(cb);
  };
}
function readHandled(): string {
  try {
    return sessionStorage.getItem("stocking.shareHandled") ?? "";
  } catch {
    return "";
  }
}

export type SharedState = { urls: string[]; id: string; expired?: false } | { urls?: undefined; id?: undefined; expired: true };

export interface ReceiptSummary {
  id: string;
  source: string;
  storeName: string | null;
  purchasedOn: string | null;
  status: string;
  extraction: string;
  createdAt: string;
  itemCount: number;
}

const SOURCE_LABEL: Record<string, string> = { upload: "קובץ / צילום", link: "קישור", text: "טקסט" };

function ResultNote({ state }: { state: ReceiptActionResult | null }) {
  if (!state) return null;
  return (
    <div className="alert-banner" role="status">
      <div className="fs12" style={{ color: state.ok ? "var(--primary-ink)" : "var(--danger)" }}>
        {state.needsAiProvider ? <span className="chip warn" style={{ marginInlineEnd: 6 }}>קריאת AI ממתינה לספק</span> : null}
        {state.message}
      </div>
    </div>
  );
}

export function ReceiptsHome({
  receipts,
  initialTab,
  shared = null,
  household,
  households = [],
}: {
  receipts: ReceiptSummary[];
  initialTab: "upload" | "link";
  shared?: SharedState | null;
  household?: { id: string; name: string };
  households?: { id: string; name: string }[];
}) {
  const [tab, setTab] = useState<"upload" | "link">(initialTab);
  const router = useRouter();
  const { showToast } = useDemoStore();
  const [uploadState, uploadAction, uploading] = useActionState<ReceiptActionResult | null, FormData>(uploadReceiptAction, null);
  const [linkState, linkAction, linking] = useActionState<ReceiptActionResult | null, FormData>(linkReceiptAction, null);
  const sharedUrls = shared && !shared.expired ? shared.urls : [];
  const [sharedDismissed, setSharedDismissed] = useState(false);
  const [chosenUrl, setChosenUrl] = useState(sharedUrls[0] ?? "");
  const linkFormRef = useRef<HTMLFormElement>(null);
  const autoStarted = useRef(false);
  // Remember in this tab that the shared link was already handled, so a refresh of /receipts?shared=1
  // does not show "expired" and does not start a second import. The link itself is not stored here.
  const handledId = useSyncExternalStore(subscribeHandled, readHandled, () => "");
  const shareId = shared && !shared.expired ? shared.id : "";
  const showShared = Boolean(shared) && !sharedDismissed && !(shared?.expired && handledId !== "");

  const markHandled = () => {
    try { sessionStorage.setItem("stocking.shareHandled", shareId || "done"); } catch {}
    handledListeners.forEach((l) => l());
  };


  // A single shared link starts the existing link import once. The cookie stays until the draft is
  // created (or the share is cancelled), so it survives sign-in; the session flag prevents repeats.
  useEffect(() => {
    if (autoStarted.current || sharedUrls.length !== 1) return;
    let already = false;
    try { already = sessionStorage.getItem("stocking.shareHandled") === shareId; } catch {}
    autoStarted.current = true;
    if (already) return;
    markHandled();
    linkFormRef.current?.requestSubmit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedUrls.length]);

  useEffect(() => {
    if (linkState?.receiptId) void clearPendingShareAction();
  }, [linkState]);

  const cancelShare = () => {
    setSharedDismissed(true);
    markHandled();
    void clearPendingShareAction();
  };

  useEffect(() => {
    const s = uploadState ?? null;
    if (s?.receiptId) {
      showToast(s.message);
      router.push("/receipts/" + s.receiptId + (s.needsAiProvider ? "?ai=1" : ""));
    }
  }, [uploadState, router, showToast]);
  useEffect(() => {
    const s = linkState ?? null;
    if (s?.receiptId) {
      showToast(s.message);
      router.push("/receipts/" + s.receiptId + (s.needsAiProvider ? "?ai=1" : ""));
    }
  }, [linkState, router, showToast]);

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="seg" role="tablist" style={{ alignSelf: "flex-start" }}>
        <button type="button" role="tab" aria-selected={tab === "upload"} className={"seg-item" + (tab === "upload" ? " active" : "")} onClick={() => setTab("upload")}>צילום או קובץ</button>
        <button type="button" role="tab" aria-selected={tab === "link"} className={"seg-item" + (tab === "link" ? " active" : "")} onClick={() => setTab("link")}>קבלה מקישור</button>
      </div>

      {showShared && shared ? (
        <div className="card col" style={{ gap: 10 }} role="status" data-testid="shared-receipt">
          <div className="card-title"><span>חשבונית ששותפה לאפליקציה</span><LinkIcon size={16} strokeWidth={1.85} aria-hidden /></div>
          {shared.expired ? (
            <div className="fs12 sec">הקישור המשותף כבר לא זמין. ייתכן שעברו יותר מ־15 דקות או שהשיתוף כבר נוצל. אפשר לשתף שוב או להדביק את הקישור למטה.</div>
          ) : sharedUrls.length === 0 ? (
            <div className="fs12 sec">לא נמצא קישור במה ששותף. אפשר להדביק את הקישור לחשבונית למטה, או להדביק את טקסט הקבלה בלשונית ״צילום או קובץ״.</div>
          ) : (
            <>
              {household ? (
                <div className="fs12 sec">
                  החשבונית תיקרא עבור <b>{household.name}</b>. שום דבר לא נכנס למלאי לפני שתאשרו במסך הבדיקה.
                </div>
              ) : null}
              {households.length > 1 ? (
                <form action={chooseShareHouseholdAction} className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
                  <label className="fs12" htmlFor="share-household">בית</label>
                  <select id="share-household" name="householdId" className="input" defaultValue={household?.id} style={{ width: "auto", flex: 1, minWidth: 140 }}>
                    {households.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                  </select>
                  <button type="submit" className="btn btn-secondary btn-sm">החלפת בית</button>
                </form>
              ) : null}
              {sharedUrls.length === 1 ? (
                <div className="fs12" dir="ltr" style={{ textAlign: "start", wordBreak: "break-all" }}>{sharedUrls[0]}</div>
              ) : (
                <fieldset className="col" style={{ gap: 6, border: 0, padding: 0, margin: 0 }}>
                  <legend className="fs12 sec">נמצאו כמה קישורים. בחרו את הקישור לחשבונית:</legend>
                  {sharedUrls.map((u) => (
                    <label key={u} className="row-center fs12" style={{ gap: 6 }}>
                      <input type="radio" name="shared-url" checked={chosenUrl === u} onChange={() => setChosenUrl(u)} />
                      <span dir="ltr" style={{ wordBreak: "break-all" }}>{u}</span>
                    </label>
                  ))}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ alignSelf: "flex-start" }}
                    onClick={() => {
                      const input = linkFormRef.current?.elements.namedItem("url") as HTMLInputElement | null;
                      if (input) input.value = chosenUrl;
                      markHandled();
                      linkFormRef.current?.requestSubmit();
                    }}
                  >
                    פתיחת הקישור שנבחר
                  </button>
                </fieldset>
              )}
              {linking ? <div className="fs12 sec">פותחים את החשבונית...</div> : null}
            </>
          )}
          <button type="button" className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }} onClick={cancelShare}>ביטול השיתוף</button>
        </div>
      ) : null}

      {tab === "upload" ? (
        <form action={uploadAction} className="card col" style={{ gap: 12 }}>
          <div className="card-title"><span>סריקת חשבונית מצילום או מקובץ</span><Receipt size={16} strokeWidth={1.85} aria-hidden /></div>
          <FileField name="file" label="קובץ קבלה (PDF, JPG, PNG או טקסט)" accept="application/pdf,image/jpeg,image/png,image/webp,text/plain,text/html" />
          <label className="field">
            או הדביקו את טקסט הקבלה
            <textarea className="input" name="text" rows={5} placeholder={"לדוגמה:\n7290000066318 חלב תנובה 3% 6.90\nלחם אחיד 11.80"} />
          </label>
          <div className="fs12 sec">
            קבלות דיגיטליות (PDF עם טקסט, דף קבלה או טקסט מודבק) נקראות אוטומטית. צילומים דורשים ספק AI שעדיין לא הוגדר, ובמקרה כזה ייפתח מסך אישור להזנה ידנית. שום דבר לא נכנס למלאי לפני אישור.
          </div>
          <button type="submit" className="btn btn-primary" disabled={uploading} style={{ alignSelf: "flex-start" }}>
            <FileUp size={15} strokeWidth={1.85} aria-hidden /> {uploading ? "קוראים את הקבלה..." : "קריאת הקבלה"}
          </button>
          {uploadState && !uploadState.receiptId ? <ResultNote state={uploadState} /> : null}
        </form>
      ) : (
        <form ref={linkFormRef} action={linkAction} className="card col" style={{ gap: 12 }}>
          <div className="card-title"><span>קבלה דיגיטלית מקישור</span><LinkIcon size={16} strokeWidth={1.85} aria-hidden /></div>
          <label className="field">
            קישור לקבלה
            <input className="input" dir="ltr" type="url" name="url" placeholder="https://..." defaultValue={sharedUrls.length === 1 ? sharedUrls[0] : ""} />
          </label>
          <div className="fs12 sec">נתמכים קישורים לקבלה כ־PDF או כדף אינטרנט עם פירוט הפריטים. אם האתר חוסם גישה אוטומטית, אפשר להוריד את הקבלה ולהעלות אותה כקובץ.</div>
          <button type="submit" className="btn btn-primary" disabled={linking} style={{ alignSelf: "flex-start" }}>
            <LinkIcon size={15} strokeWidth={1.85} aria-hidden /> {linking ? "פותחים את הקבלה..." : "פתיחת הקבלה"}
          </button>
          {linkState && !linkState.receiptId ? <ResultNote state={linkState} /> : null}
        </form>
      )}

      <div className="card col" style={{ gap: 8 }}>
        <div className="card-title"><span>קבלות אחרונות</span></div>
        {receipts.length ? receipts.map((r) => (
          <Link key={r.id} href={"/receipts/" + r.id} className="list-row clickable" style={{ padding: "9px 11px" }}>
            <div className="kpi-icon" style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}><Receipt size={17} strokeWidth={1.85} aria-hidden /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="fs13 fw6">{r.storeName || "קבלה"} · {r.itemCount} פריטים</div>
              <div className="fs11 muted">{SOURCE_LABEL[r.source] ?? r.source}{r.purchasedOn ? " · " + formatIsraeliInput(r.purchasedOn) : ""} · {r.createdAt}</div>
            </div>
            <span className={"chip " + (r.status === "confirmed" ? "ok" : "warn")}>{r.status === "confirmed" ? "אושרה" : "ממתינה לאישור"}</span>
          </Link>
        )) : <div className="fs12 muted">עדיין לא הועלו קבלות.</div>}
      </div>
    </div>
  );
}
