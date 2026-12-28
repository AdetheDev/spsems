import type { Metadata } from "next";
import { Suspense } from "react";
import { TimesheetsWorkspace } from "@/components/erp/TimesheetsWorkspace";
import { getTimesheets } from "@/lib/data";

export const metadata: Metadata = {
  title: "Timesheets — Legend Labs",
};

export default function TimesheetsPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; scope?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      {searchParams.then(async (sp) => {
        const week = typeof sp.week === "string" ? sp.week : undefined;
        const reqScope = sp.scope === "mine" || sp.scope === "all" ? sp.scope : undefined;
        const data = await getTimesheets(week, reqScope);
        const resolvedScope: "mine" | "all" =
          reqScope ?? (data.canManage ? "all" : "mine");
        return <TimesheetsWorkspace initial={data} scope={resolvedScope} />;
      })}
    </Suspense>
  );
}
