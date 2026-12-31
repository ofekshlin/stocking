import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { listUserHouseholds } from "@/lib/households";
import { switchHouseholdAction } from "@/app/household-actions";
import { CreateHouseholdForm, JoinByCodeForm } from "@/components/household/household-forms";
import { hasPendingShare } from "@/lib/pending-share";

export const metadata: Metadata = { title: "הבית שלכם" };

export default async function OnboardingPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const list = await listUserHouseholds(session.user.id);
  // A receipt link shared to the app survives sign-in: once the user has a household, continue to the receipts page.
  if (list.length && (await hasPendingShare())) redirect("/receipts?shared=1");

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ maxWidth: 460 }}>
        <div>
          <h1 className="page-title">שלום {session.user.name.split(" ")[0]} 👋</h1>
          <p className="fs13 sec" style={{ marginTop: 4 }}>צרו בית חדש או הצטרפו לבית קיים עם קוד הצטרפות.</p>
        </div>

        {list.length ? (
          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>המשפחות שלי</span></div>
            {list.map((h) => (
              <form action={switchHouseholdAction} key={h.id} className="list-row" style={{ padding: "9px 11px" }}>
                <input type="hidden" name="householdId" value={h.id} />
                <div style={{ flex: 1 }}>
                  <div className="fs13 fw6">{h.name}</div>
                  <div className="fs11 muted">{h.role === "admin" ? "מנהל בית" : "חבר בית"}</div>
                </div>
                <button type="submit" className="btn btn-soft btn-sm">עבור לבית זה</button>
              </form>
            ))}
          </div>
        ) : null}

        <div className="card col" style={{ gap: 10 }}>
          <div className="card-title"><span>בית חדש</span></div>
          <CreateHouseholdForm />
        </div>
        <div className="card col" style={{ gap: 10 }}>
          <div className="card-title"><span>הצטרפות לבית קיים</span></div>
          <JoinByCodeForm />
        </div>
        <Link href="/inventory" className="btn btn-secondary">המשך למצב הדגמה</Link>
      </div>
    </div>
  );
}
