"use client";

import { createContext, useContext, type ReactNode } from "react";

export interface ViewerInfo {
  demo: boolean;
  householdName: string;
  memberCount: number;
  userName: string;
  role: "admin" | "member";
  /** Active (not hidden) alerts in the notification center, shown on the sidebar badge. */
  alertCount: number;
  /** Unchecked shopping list items, shown on the shopping navigation badge. */
  shoppingCount: number;
  /** Open tasks plus chores due within a week or overdue, shown on the household navigation badge. */
  householdCount: number;
}

const Ctx = createContext<ViewerInfo>({ demo: true, householdName: "הבית של אופק", memberCount: 2, userName: "אופק שלינגר", role: "admin", alertCount: 0, shoppingCount: 0, householdCount: 0 });

export function ViewerProvider({ value, children }: { value: ViewerInfo; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useViewer = () => useContext(Ctx);
