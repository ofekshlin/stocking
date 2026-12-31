import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { auth } from "@/lib/auth";
import { getActiveHousehold, listMembers, listUserHouseholds } from "@/lib/households";
import { removeMemberAction, rotateJoinCodeAction, setNicknameAction, setRoleAction, switchHouseholdAction } from "@/app/household-actions";
import { InviteForm } from "@/components/household/invite-form";
import { RenameHouseholdForm } from "@/components/household/rename-household-form";
import { DeleteAccountButton, SignOutButton } from "@/components/auth/account-buttons";

export const metadata: Metadata = { title: "ניהול הבית" };

export default async function HouseholdSettingsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const userId = session.user.id;
  const active = await getActiveHousehold(userId);
  if (!active) redirect("/onboarding");
  const [members, mine] = await Promise.all([listMembers(active.id, userId), listUserHouseholds(userId)]);
  const isAdmin = active.role === "admin";

  return (
    <AppShell title="ניהול הבית" subtitle="בני הבית, הזמנות, תפקידים והחשבון שלכם" showSearch={false}>
      <div className="wide-split">
        <div className="col" style={{ gap: 12 }}>
          <div className="card col" style={{ gap: 10 }}>
            <div className="card-title" style={{ flexWrap: "wrap", gap: 8 }}><span style={{ overflowWrap: "anywhere", minWidth: 0 }}>{active.name}</span><span className="chip primary">{isAdmin ? "מנהל בית" : "חבר בית"}</span></div>
            {isAdmin ? <RenameHouseholdForm key={active.id} householdId={active.id} name={active.name} /> : null}
            <div className="row-between" style={{ background: "var(--surface-subtle)", borderRadius: 12, padding: "10px 12px" }}>
              <div className="fs13">קוד הצטרפות: <strong dir="ltr">{active.joinCode}</strong></div>
              {isAdmin ? (
                <form action={rotateJoinCodeAction}>
                  <input type="hidden" name="householdId" value={active.id} />
                  <button type="submit" className="btn btn-secondary btn-sm">החלפת קוד</button>
                </form>
              ) : null}
            </div>
            {isAdmin ? <InviteForm householdId={active.id} /> : null}
          </div>

          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>בני הבית ({members.length})</span></div>
            {members.map((m) => (
              <div className="list-row" key={m.userId} style={{ flexWrap: "wrap" }}>
                <div className="avatar" style={{ width: 32, height: 32, fontSize: 12 }}>{(m.nickname || m.name).charAt(0)}</div>
                <div style={{ flex: 1, minWidth: 120 }}>
                  <div className="fs13 fw6">{m.nickname || m.name}{m.userId === userId ? " (אתם)" : ""}</div>
                  <div className="fs11 muted">{m.email}</div>
                </div>
                <span className={"chip " + (m.role === "admin" ? "primary" : "neutral")}>{m.role === "admin" ? "מנהל בית" : "חבר בית"}</span>
                {isAdmin && m.userId !== userId ? (
                  <>
                    <form action={setRoleAction}>
                      <input type="hidden" name="householdId" value={active.id} />
                      <input type="hidden" name="userId" value={m.userId} />
                      <input type="hidden" name="role" value={m.role === "admin" ? "member" : "admin"} />
                      <button type="submit" className="btn btn-secondary btn-sm">{m.role === "admin" ? "הורדה לחבר" : "קידום למנהל"}</button>
                    </form>
                    <form action={removeMemberAction}>
                      <input type="hidden" name="householdId" value={active.id} />
                      <input type="hidden" name="userId" value={m.userId} />
                      <button type="submit" className="btn btn-danger-soft btn-sm">הסרה</button>
                    </form>
                  </>
                ) : null}
              </div>
            ))}
            <form action={setNicknameAction} className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
              <input type="hidden" name="householdId" value={active.id} />
              <input name="nickname" className="input" placeholder="הכינוי שלכם בבית הזה" defaultValue={active.nickname ?? ""} style={{ flex: 1, minWidth: 160 }} />
              <button type="submit" className="btn btn-secondary btn-sm">שמירת כינוי</button>
            </form>
            <form action={removeMemberAction}>
              <input type="hidden" name="householdId" value={active.id} />
              <button type="submit" className="btn btn-danger-soft btn-sm">עזיבת הבית</button>
            </form>
          </div>
        </div>

        <div className="col" style={{ gap: 12 }}>
          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>המשפחות שלי</span></div>
            {mine.map((h) => (
              <form action={switchHouseholdAction} key={h.id} className="list-row" style={{ padding: "9px 11px" }}>
                <input type="hidden" name="householdId" value={h.id} />
                <div style={{ flex: 1 }}><div className="fs13 fw6">{h.name}</div></div>
                {h.id === active.id ? <span className="chip ok">פעיל</span> : <button type="submit" className="btn btn-soft btn-sm">עבור לבית זה</button>}
              </form>
            ))}
            <a href="/onboarding" className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }}>בית חדש או הצטרפות</a>
          </div>

          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title"><span>החשבון שלי</span></div>
            <div className="fs13 fw6">{session.user.name}</div>
            <div className="fs12 muted">{session.user.email}</div>
            <div className="row-center" style={{ gap: 8, flexWrap: "wrap" }}>
              <SignOutButton />
              <a href="/api/account/export" className="btn btn-secondary btn-sm">ייצוא הנתונים שלי</a>
              <Link href="/data" className="btn btn-secondary btn-sm">ייבוא, גיבוי וייצוא של הבית</Link>
              <DeleteAccountButton />
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
