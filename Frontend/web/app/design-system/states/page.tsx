import type { Metadata } from "next";
import { StateGallery } from "@/components/states/StateFrames";

export const metadata: Metadata = { title: "States · SPSEMS design system" };

/** S6 Clearance issued, S7 Supervisor at capacity, S9 No access to record. */
export default function StatesPage() {
  return (
    <main style={{ padding: "32px 40px", display: "flex", flexDirection: "column", gap: 24 }}>
      <h1 style={{ font: "800 30px/36px var(--font-sans)", letterSpacing: "-0.025em" }}>States</h1>
      <StateGallery />
    </main>
  );
}
