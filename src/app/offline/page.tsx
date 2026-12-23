import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff } from "lucide-react";

export const metadata: Metadata = { title: "אין חיבור לרשת" };

export default function OfflinePage() {
  return (
    <div className="auth-page">
      <div className="card auth-card" style={{ textAlign: "center", alignItems: "center" }}>
        <WifiOff size={36} strokeWidth={1.85} style={{ color: "var(--text-muted)" }} aria-hidden />
        <h1 className="page-title">אין חיבור לרשת</h1>
        <p className="fs13 sec">הדף הזה עדיין לא נשמר במכשיר. המלאי ורשימת הקניות שנפתחו קודם זמינים גם בלי רשת.</p>
        <Link href="/inventory" className="btn btn-primary">חזרה למלאי</Link>
      </div>
    </div>
  );
}
