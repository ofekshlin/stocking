"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BarChart3,
  Bell,
  ChefHat,
  ChevronDown,
  House,
  Mic,
  Package,
  Plus,
  ScanLine,
  Search,
  Settings,
  ShoppingCart,
  WifiOff,
} from "lucide-react";
import { useViewer } from "@/components/viewer-context";
import { useDemoStore } from "@/components/demo-store";
import { SAMPLE_SHOPPING } from "@/lib/sample-data";

const NAV_ITEMS = [
  { id: "inventory", href: "/inventory", label: "מלאי", Icon: Package },
  { id: "shopping", href: "/shopping", label: "קניות", Icon: ShoppingCart },
  { id: "scan", href: "/scan", label: "סריקה", Icon: ScanLine },
  { id: "recipes", href: "/recipes", label: "מתכונים", Icon: ChefHat },
  { id: "household", href: "/household", label: "משק בית", Icon: House },
] as const;

const DEMO_SHOPPING_ITEMS = SAMPLE_SHOPPING.flatMap((d) => d.items);

function badgeText(n: number): string {
  return n > 99 ? "99+" : String(n);
}

/** Real navigation badge counts. In demo mode the shopping count follows the sample list's check state. */
function useNavBadges(): Record<string, { count: number; label: string } | undefined> {
  const viewer = useViewer();
  const { checked } = useDemoStore();
  const shopping = viewer.demo ? DEMO_SHOPPING_ITEMS.filter((i) => !checked[i.id]).length : viewer.shoppingCount;
  return {
    shopping: shopping > 0 ? { count: shopping, label: shopping + " פריטים לקנות" } : undefined,
    household: viewer.householdCount > 0 ? { count: viewer.householdCount, label: viewer.householdCount + " משימות ומטלות פתוחות" } : undefined,
  };
}

function activeId(pathname: string): string {
  if (pathname.startsWith("/inventory") || pathname.startsWith("/products")) return "inventory";
  const hit = NAV_ITEMS.find((n) => pathname.startsWith(n.href));
  if (hit) return hit.id;
  if (pathname.startsWith("/settings")) return "settings";
  return "";
}

// ---------- Search state shared between the header and screens ----------
interface SearchCtx {
  query: string;
  setQuery: (q: string) => void;
}
const SearchContext = createContext<SearchCtx>({ query: "", setQuery: () => {} });
export const useSearch = () => useContext(SearchContext);

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function SmartSearch({ placeholder }: { placeholder: string }) {
  const { query, setQuery } = useSearch();
  const { showToast } = useDemoStore();
  const router = useRouter();
  const pathname = usePathname();
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  const startVoice = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      showToast("חיפוש קולי לא נתמך בדפדפן הזה");
      return;
    }
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new Ctor();
    rec.lang = "he-IL";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript ?? "";
      setQuery(text);
      if (!pathname.startsWith("/inventory")) router.push("/inventory");
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="search-bar" role="search">
      <Search size={16} strokeWidth={1.85} aria-hidden />
      <input
        type="search"
        aria-label="חיפוש חכם"
        placeholder={placeholder}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          if (e.target.value && !pathname.startsWith("/inventory") && !pathname.startsWith("/shopping") && !pathname.startsWith("/recipes") && !pathname.startsWith("/household")) {
            router.push("/inventory");
          }
        }}
      />
      <button type="button" className={"mic-pill" + (listening ? " listening" : "")} onClick={startVoice} aria-label="חיפוש קולי" aria-pressed={listening}>
        <Mic size={13} strokeWidth={1.85} aria-hidden />
        <span>{listening ? "מקשיב" : "קול"}</span>
      </button>
    </div>
  );
}

function HouseSwitcher({ compact }: { compact?: boolean }) {
  const viewer = useViewer();
  const [open, setOpen] = useState(false);
  const { showToast } = useDemoStore();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const menu = open ? (
    <div className="menu" role="menu">
      <button type="button" role="menuitem" onClick={() => setOpen(false)}>
        <span className="live-dot" /> {viewer.householdName}
      </button>
      <Link href="/onboarding" role="menuitem" onClick={() => setOpen(false)}>
        <Plus size={15} strokeWidth={1.85} /> בית חדש או הצטרפות
      </Link>
      <Link href="/settings" role="menuitem" onClick={() => setOpen(false)}>
        <Settings size={15} strokeWidth={1.85} /> הגדרות הבית
      </Link>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setOpen(false);
          showToast("מצב הדגמה: הנתונים הם נתוני דוגמה");
        }}
      >
        <Bell size={15} strokeWidth={1.85} /> {viewer.demo ? "מצב הדגמה" : "מחובר · הנתונים נשמרים בבית"}
      </button>
    </div>
  ) : null;

  if (compact) {
    return (
      <div className="anchor" ref={ref}>
        <button type="button" className="house-pill" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
          <span className="live-dot" />
          <span>{viewer.householdName}</span>
          <ChevronDown size={14} strokeWidth={1.85} aria-hidden />
        </button>
        {menu}
      </div>
    );
  }
  return (
    <div className="anchor" ref={ref}>
      <button type="button" className="house-card" style={{ width: "100%", textAlign: "start" }} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
        <span>
          <span className="h-name" style={{ display: "block" }}>{viewer.householdName}</span>
          <span className="h-meta">
            <span className="live-dot" /> {viewer.memberCount} {viewer.memberCount === 1 ? "חבר" : "חברים"}{viewer.demo ? " · מסונכרן" : ""}
          </span>
        </span>
        <ChevronDown size={15} strokeWidth={1.85} aria-hidden />
      </button>
      {menu}
    </div>
  );
}

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

export interface ShellProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  showSearch?: boolean;
  searchPlaceholder?: string;
  /** Hide the page title on phones, as in the inventory and recipes mockups. */
  hideTitleOnPhone?: boolean;
  headerActions?: ReactNode;
}

export function AppShell({
  children,
  title,
  subtitle,
  showSearch = true,
  searchPlaceholder = "חיפוש חכם... או אמרו ״השתמשתי ב-2 ביצים״",
  hideTitleOnPhone = false,
  headerActions,
}: ShellProps) {
  const pathname = usePathname();
  const active = activeId(pathname);
  const online = useOnline();
  const viewer = useViewer();
  const badges = useNavBadges();
  const [query, setQuery] = useState("");
  const search = useMemo(() => ({ query, setQuery }), [query]);

  return (
    <SearchContext.Provider value={search}>
      <div className="app-shell">
        {/* Sidebar: tablet landscape + desktop */}
        <aside className="sidebar only-sidebar" aria-label="ניווט ראשי">
          <div className="brand-row">
            <div className="brand-mark">
              <House size={19} strokeWidth={1.85} aria-hidden />
            </div>
            <div>
              <div className="brand-title">Stocking</div>
              <div className="brand-sub">מלאי הבית · PWA</div>
            </div>
          </div>

          <HouseSwitcher />

          <nav className="nav-group">
            <div className="nav-label">ניווט ראשי</div>
            {NAV_ITEMS.map(({ id, href, label, Icon }) =>
              id === "scan" ? (
                <Link key={id} href={href} className="nav-item scan-cta" aria-current={active === id ? "page" : undefined}>
                  <Icon size={18} strokeWidth={1.85} aria-hidden />
                  <span>סריקה והזנה מהירה</span>
                </Link>
              ) : (
                <Link key={id} href={href} className={"nav-item" + (active === id ? " active" : "")} aria-current={active === id ? "page" : undefined}>
                  <Icon size={18} strokeWidth={1.85} aria-hidden />
                  <span>{label}</span>
                  {badges[id] ? (
                    <span className="badge" aria-label={badges[id]!.label}>
                      {badgeText(badges[id]!.count)}
                    </span>
                  ) : null}
                </Link>
              ),
            )}
          </nav>

          <nav className="nav-group">
            <div className="nav-label">בית ונתונים</div>
            <Link href="/notifications" className="nav-item">
              <Bell size={17} strokeWidth={1.85} aria-hidden />
              <span>מרכז התראות</span>
              {viewer.alertCount > 0 ? (
                <span className="badge" aria-label={viewer.alertCount + " התראות פתוחות"}>
                  {viewer.alertCount > 99 ? "99+" : viewer.alertCount}
                </span>
              ) : null}
            </Link>
            <Link href="/reports" className="nav-item">
              <BarChart3 size={17} strokeWidth={1.85} aria-hidden />
              <span>דוחות וחיסכון</span>
            </Link>
            <Link href="/settings" className={"nav-item" + (active === "settings" ? " active" : "")} aria-current={active === "settings" ? "page" : undefined}>
              <Settings size={17} strokeWidth={1.85} aria-hidden />
              <span>הגדרות הבית</span>
            </Link>
          </nav>

          <div className="sidebar-footer">
            <div className="row-center">
              <div className="avatar" style={{ width: 30, height: 30, fontSize: 12 }}>{viewer.userName.trim().charAt(0) || "א"}</div>
              <div>
                <div className="fs12 fw6">{viewer.userName}</div>
                <div className="fs11 muted">{viewer.role === "admin" ? "מנהל בית" : "חבר בית"}{viewer.demo ? " · Google" : ""}</div>
              </div>
            </div>
            {viewer.demo ? <span className="sample-tag">נתוני דוגמה</span> : null}
          </div>
        </aside>

        {/* Rail: tablet portrait */}
        <aside className="side-rail only-rail" aria-label="ניווט ראשי">
          <div className="brand-mark" style={{ marginBottom: 6 }}>
            <House size={19} strokeWidth={1.85} aria-hidden />
          </div>
          {NAV_ITEMS.map(({ id, href, label, Icon }) =>
            id === "scan" ? (
              <Link key={id} href={href} className="rail-item scan-btn" aria-current={active === id ? "page" : undefined}>
                <Icon size={20} strokeWidth={1.85} aria-hidden />
                <span>סריקה</span>
              </Link>
            ) : (
              <Link key={id} href={href} className={"rail-item" + (active === id ? " active" : "")} aria-current={active === id ? "page" : undefined}>
                {badges[id] ? (
                  <span className="rail-badge" aria-label={badges[id]!.label}>
                    {badgeText(badges[id]!.count)}
                  </span>
                ) : null}
                <Icon size={20} strokeWidth={1.85} aria-hidden />
                <span>{label}</span>
              </Link>
            ),
          )}
          <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            <Link href="/settings" className={"rail-item" + (active === "settings" ? " active" : "")} aria-current={active === "settings" ? "page" : undefined}>
              <Settings size={19} strokeWidth={1.85} aria-hidden />
              <span>הגדרות</span>
            </Link>
            <div className="avatar" style={{ width: 32, height: 32, fontSize: 12 }}>{viewer.userName.trim().charAt(0) || "א"}</div>
          </div>
        </aside>

        <div className="main-col">
          {/* Phone top bar */}
          <header className="topbar only-phone">
            <HouseSwitcher compact />
            <div className="row-center" style={{ gap: 6 }}>
              {!online ? (
                <span className="offline-pill"><WifiOff size={12} strokeWidth={1.85} /> לא מקוון</span>
              ) : viewer.demo ? (
                <span className="sample-tag">דוגמה</span>
              ) : null}
              <Link href="/notifications" className="icon-btn" style={{ width: 34, height: 34 }} aria-label="התראות">
                <Bell size={16} strokeWidth={1.85} aria-hidden />
                <span className="dot" />
              </Link>
              <Link href="/settings" className="avatar" style={{ width: 32, height: 32, fontSize: 12 }} aria-label="הגדרות וחשבון">
                {viewer.userName.trim().charAt(0) || "א"}
              </Link>
            </div>
          </header>
          {showSearch ? (
            <div className="search-wrap only-phone">
              <SmartSearch placeholder={searchPlaceholder} />
            </div>
          ) : null}

          {/* Tablet / desktop top bar */}
          <header className="topbar not-phone">
            <div className="only-rail">
              <HouseSwitcher compact />
            </div>
            {showSearch ? <SmartSearch placeholder={searchPlaceholder} /> : <div style={{ flex: 1 }} />}
            <div className="topbar-actions">
              {!online ? (
                <span className="offline-pill"><WifiOff size={12} strokeWidth={1.85} /> לא מקוון · מוצג מהמטמון</span>
              ) : viewer.demo ? (
                <span className="sample-tag only-rail">נתוני דוגמה</span>
              ) : null}
              <QuickAddButton />
              <Link href="/notifications" className="icon-btn" aria-label="התראות">
                <Bell size={17} strokeWidth={1.85} aria-hidden />
                <span className="dot" />
              </Link>
              <Link href="/settings" className="avatar only-rail" aria-label="הגדרות וחשבון">{viewer.userName.trim().charAt(0) || "א"}</Link>
            </div>
          </header>

          <main className="content">
            {title ? (
              <div className={"page-header" + (hideTitleOnPhone ? " not-phone" : "")}>
                <div>
                  <h1 className="page-title">{title}</h1>
                  {subtitle ? <div className="page-sub not-phone">{subtitle}</div> : null}
                </div>
                {headerActions}
              </div>
            ) : null}
            {children}
          </main>
        </div>

        {/* Bottom bar: phone */}
        <nav className="bottom-nav only-phone" aria-label="ניווט ראשי">
          {NAV_ITEMS.map(({ id, href, label, Icon }) =>
            id === "scan" ? (
              <Link key={id} href={href} className={"bnav-item" + (active === id ? " active" : "")} aria-current={active === id ? "page" : undefined}>
                <span className="bnav-scan">
                  <Icon size={22} strokeWidth={1.85} aria-hidden />
                </span>
                <span style={{ marginTop: 2 }}>{label}</span>
              </Link>
            ) : (
              <Link key={id} href={href} className={"bnav-item" + (active === id ? " active" : "")} aria-current={active === id ? "page" : undefined}>
                {badges[id] ? (
                  <span className="bnav-badge" aria-label={badges[id]!.label}>
                    {badgeText(badges[id]!.count)}
                  </span>
                ) : null}
                <Icon size={20} strokeWidth={1.85} aria-hidden />
                <span>{label}</span>
              </Link>
            ),
          )}
        </nav>
      </div>
    </SearchContext.Provider>
  );
}

function QuickAddButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen(true)}>
        <Plus size={15} strokeWidth={1.85} aria-hidden />
        <span>הוספה מהירה</span>
      </button>
      {open ? <QuickAddSheet onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function QuickAddSheet({ onClose }: { onClose: () => void }) {
  const { showToast } = useDemoStore();
  const viewer = useViewer();
  const router = useRouter();
  const [name, setName] = useState("");
  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label="הוספה מהירה" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="card-title"><span>הוספה מהירה</span></div>
        <div className="row-center" style={{ flexWrap: "wrap", gap: 7 }}>
          <Link href="/scan" className="btn btn-primary btn-sm" onClick={onClose}><ScanLine size={14} strokeWidth={1.85} /> סריקת ברקוד</Link>
          <Link href="/scan" className="btn btn-secondary btn-sm" onClick={onClose}>חשבונית</Link>
          <Link href="/shopping" className="btn btn-secondary btn-sm" onClick={onClose}><ShoppingCart size={14} strokeWidth={1.85} /> פריט לקניות</Link>
        </div>
        {viewer.demo ? null : (
          <div className="row-center" style={{ flexWrap: "wrap", gap: 7 }}>
            <Link href="/products/new" className="btn btn-soft btn-sm" onClick={onClose}><Plus size={14} strokeWidth={1.85} /> מוצר חדש</Link>
            <Link href="/catalog/quick-add" className="btn btn-soft btn-sm" onClick={onClose}>מוצרי בסיס ותבלינים</Link>
            <Link href="/stock/count" className="btn btn-soft btn-sm" onClick={onClose}>ספירת מלאי</Link>
          </div>
        )}
        <form
          className="col"
          style={{ gap: 10 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            if (viewer.demo) {
              showToast("במצב הדגמה אי אפשר לשמור מוצרים. התחברו כדי לנהל מלאי אמיתי.");
            } else {
              router.push("/products/new?name=" + encodeURIComponent(name.trim()));
            }
            onClose();
          }}
        >
          <label className="field">
            שם המוצר
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="למשל: יוגורט טבעי" autoFocus />
          </label>
          <button type="submit" className="btn btn-primary">הוספה למלאי</button>
        </form>
      </div>
    </div>
  );
}
