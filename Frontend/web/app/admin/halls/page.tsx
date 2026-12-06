import type { Metadata } from "next";
import { Suspense } from "react";
import { HallRegister, HallRegisterFromUrl } from "@/components/admin/HallRegister";

export const metadata: Metadata = { title: "Halls · SPSEMS" };

/** C4 Admin / Hall register (AP12 on phones). ?state=add (C4b) or ?state=saved (C4c). */
export default function HallsPage() {
  return (
    <Suspense fallback={<HallRegister />}>
      <HallRegisterFromUrl />
    </Suspense>
  );
}
