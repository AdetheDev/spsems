"use client";

import { useState } from "react";
import { LabsMark } from "@/components/console/LabsMark";
import styles from "./LandingPage.module.css";

type NodeId = "labs" | "vercel" | "console" | "track";

type TopoNode = {
  id: NodeId;
  tag: string;
  title: string;
  meta: string;
  endpoint: string;
  status: string;
  logLines: string[];
};

const NODES: Record<NodeId, TopoNode> = {
  labs: {
    id: "labs",
    tag: "Core Hub",
    title: "Legend Labs",
    meta: "Identity · Roles · Projects · 2FA",
    endpoint: "POST /labs/auth/verify · aal2",
    status: "Session verified · Owner",
    logLines: [
      "auth.session   aal2 verified (TOTP) · __Host-labs-at",
      "rbac.scope     role=owner · projects=all · governance=enabled",
      "audit.write    append-only trigger active (Supabase Postgres)",
    ],
  },
  vercel: {
    id: "vercel",
    tag: "5m Cron Sync",
    title: "Vercel Deploy Logs",
    meta: "Domain → Project → Build Logs",
    endpoint: "GET api.vercel.com/v13/deployments/{domain}",
    status: "Synced · 0 errors",
    logLines: [
      "vercel.resolve spsems-console.vercel.app → prj_spsems_prod",
      "vercel.events  fetched 48 build lines · state=READY (94ms)",
      "labs.deploys   recorded external_id=dpl_9f4k2 · healthy=true",
    ],
  },
  console: {
    id: "console",
    tag: "Zero Login SSO",
    title: "SPSEMS Console",
    meta: "60s SHA-256 Fragment Handoff",
    endpoint: "POST /labs/auth/handoff → /handoff#code=•••",
    status: "Handoff redeemed · 1-time token",
    logLines: [
      "handoff.mint   256-bit code hashed (SHA-256) · TTL=60s",
      "handoff.redeem atomic claim succeeded · mfa_verified=true",
      "console.open   __Host-console-at issued · 30m idle timeout",
    ],
  },
  track: {
    id: "track",
    tag: "1.3 KB Beacon",
    title: "track.js Analytics",
    meta: "0 Cookies · 0 Stored IPs",
    endpoint: "POST /api/hooks/site/ll_8EBR… → 204",
    status: "Listening · 90d retention",
    logLines: [
      "beacon.view    path=/institutions · mobile=false · ref=labs",
      "privacy.hash   SHA256(secret|2026-12-26|ip|ua)[:20] → 9c41e8…",
      "prune.cron     views kept 90d · browser errors kept 30d",
    ],
  },
};

export function SystemTopology() {
  const [selected, setSelected] = useState<NodeId>("console");
  const [pulseCount, setPulseCount] = useState(1);
  const current = NODES[selected];

  function pick(id: NodeId) {
    setSelected(id);
    setPulseCount((c) => c + 1);
  }

  return (
    <div className={styles.topoCard} aria-label="Legend Labs system architecture diagram">
      <div className={styles.topoTop}>
        <span className={styles.topoLabel}>LIVE SYSTEM TOPOLOGY</span>
        <span className={styles.topoHint}>Click any node to inspect flow</span>
      </div>

      <div className={styles.topoCanvas}>
        {/* Animated SVG connection beams */}
        <svg className={styles.topoSvg} viewBox="0 0 520 310" fill="none" aria-hidden="true">
          {/* Base architectural tracks */}
          <path d="M 184 155 C 235 155, 250 72, 316 72" className={styles.topoTrack} />
          <path d="M 184 155 C 245 155, 255 155, 316 155" className={styles.topoTrack} />
          <path d="M 184 155 C 235 155, 250 238, 316 238" className={styles.topoTrack} />

          {/* Active animated data beams */}
          <path
            d="M 184 155 C 235 155, 250 72, 316 72"
            className={`${styles.topoBeam} ${selected === "vercel" || selected === "labs" ? styles.topoBeamHot : ""}`}
          />
          <path
            d="M 184 155 C 245 155, 255 155, 316 155"
            className={`${styles.topoBeam} ${selected === "console" || selected === "labs" ? styles.topoBeamHot : ""}`}
            style={{ animationDelay: "-0.7s" }}
          />
          <path
            d="M 184 155 C 235 155, 250 238, 316 238"
            className={`${styles.topoBeam} ${selected === "track" || selected === "labs" ? styles.topoBeamHot : ""}`}
            style={{ animationDelay: "-1.4s" }}
          />
        </svg>

        {/* Left hub node */}
        <div className={styles.topoHubCol}>
          <button
            type="button"
            className={`${styles.topoNode} ${styles.topoHubNode} ${selected === "labs" ? styles.topoNodeActive : ""}`}
            onClick={() => pick("labs")}
            aria-pressed={selected === "labs"}
          >
            <span className={styles.topoHubHead}>
              <span className={styles.topoSquircle} aria-hidden="true">
                <LabsMark size={12} />
              </span>
              <span className={styles.topoTag}>{NODES.labs.tag}</span>
            </span>
            <strong>{NODES.labs.title}</strong>
            <span className={styles.topoMeta}>{NODES.labs.meta}</span>
          </button>
        </div>

        {/* Right spoke nodes */}
        <div className={styles.topoSpokeCol}>
          {(["vercel", "console", "track"] as const).map((id) => {
            const node = NODES[id];
            const isSelected = selected === id;
            return (
              <button
                key={id}
                type="button"
                className={`${styles.topoNode} ${isSelected ? styles.topoNodeActive : ""}`}
                onClick={() => pick(id)}
                aria-pressed={isSelected}
              >
                <span className={styles.topoTag}>{node.tag}</span>
                <strong>{node.title}</strong>
                <span className={styles.topoMeta}>{node.meta}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live stream readout */}
      <div key={`${selected}-${pulseCount}`} className={styles.topoTerminal} role="status" aria-live="polite">
        <div className={styles.termBar}>
          <code className={styles.termEndpoint}>{current.endpoint}</code>
          <span className={styles.termStatus}>{current.status}</span>
        </div>
        <pre className={styles.termLog}>{current.logLines.join("\n")}</pre>
      </div>
    </div>
  );
}
