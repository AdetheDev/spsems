import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientPortalView } from "@/components/erp/ClientPortalView";
import { backendUrl } from "@/lib/backend-url";
import type { ClientPortalData } from "@/lib/erp";

export const metadata: Metadata = {
  title: "Client Portal — Legend Labs",
};

export default function ClientPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <PortalLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PortalLoader({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const token = typeof sp.token === "string" ? sp.token.trim() : "";

  if (!token) {
    return <PortalInvalid message="This client portal requires a valid access link from Legend Labs." />;
  }

  const res = await fetch(`${backendUrl}/labs/erp/portal/${encodeURIComponent(slug)}`, {
    headers: { "X-Client-Portal-Token": token },
    cache: "no-store",
  });

  if (!res.ok) {
    return (
      <PortalInvalid message="This client portal link is invalid, expired, or has been revoked. Contact Legend Labs for a fresh link." />
    );
  }

  const data = (await res.json()) as ClientPortalData;
  return <ClientPortalView slug={slug} token={token} initial={data} />;
}

function PortalInvalid({ message }: { message: string }) {
  return (
    <main
      style={{
        maxWidth: 520,
        margin: "96px auto",
        padding: 28,
        borderRadius: 16,
        border: "1px solid var(--color-border)",
        background: "var(--color-surface)",
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.08em", color: "var(--color-primary)" }}>
        LEGEND LABS · CLIENT PORTAL
      </div>
      <h1 style={{ fontFamily: "var(--font-display)", fontSize: 22, margin: "10px 0 8px" }}>
        Access link unavailable
      </h1>
      <p style={{ fontSize: 14, color: "var(--color-text-muted)", lineHeight: 1.5, margin: 0 }}>{message}</p>
    </main>
  );
}
