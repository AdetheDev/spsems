import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { ExpensesWorkspace } from "@/components/erp/ExpensesWorkspace";
import { getExpenses } from "@/lib/data";

export const metadata: Metadata = {
  title: "Expenses — Legend Labs",
};

export default function ExpensesPage() {
  return (
    <Suspense fallback={null}>
      <Expenses />
    </Suspense>
  );
}

async function Expenses() {
  const data = await getExpenses();
  if (!data) return <OwnersOnly title="Expenses & cloud spend" />;
  return <ExpensesWorkspace initial={data} />;
}
