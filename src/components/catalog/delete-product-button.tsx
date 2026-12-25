"use client";

import { deleteProductAction } from "@/app/stock-actions";

export function DeleteProductButton({ id }: { id: string }) {
  return (
    <form
      action={deleteProductAction}
      onSubmit={(e) => {
        if (!window.confirm("למחוק את המוצר וכל המלאי שלו?")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="btn btn-danger-soft btn-sm">מחיקה</button>
    </form>
  );
}
