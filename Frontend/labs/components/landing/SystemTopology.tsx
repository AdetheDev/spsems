"use client";

import { useState } from "react";
import { LabsMark } from "@/components/console/LabsMark";
import styles from "./LandingPage.module.css";

type NodeId = "labs" | "vercel" | "console" | "track";

type TopoNode = {
  id: NodeId;
  tag: string;
  short: string;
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
    short: "Labs Hub",
    title: "Legend Labs",
    meta: "Identity · Roles · Projects · 2FA",
    endpoint: "POST /labs/auth/verify · aal2",
    status: "Session verified",
    logLines: [
      "auth.session   aal2 verified (TOTP) · __Host-labs-at",
      "rbac.scope     role=owner · governance=enabled",
      "audit.write    append-only trigger active (Postgres)",
    ],
  },
  vercel: {
    id: "vercel",
    tag: "5m Cron Sync",
    short: "Vercel Logs",
    title: "Vercel Deploy Logs",
    meta: "Domain → Project → Build Logs",
    endpoint: "GET api.vercel.com/v13/deployments/{domain}",
    status: "Synced · 0 errors",
    logLines: [
      "vercel.resolve spsems-console.vercel.app → prj_spsems",
      "vercel.events  fetched 48 build lines · READY (94ms)",
      "labs.deploys   recorded dpl_9f4k2 · healthy=true",
    ],
  },
  console: {
    id: "console",
    tag: "Zero Login SSO",
    short: "Console SSO",
    title: "SPSEMS Console",
    meta: "60s SHA-256 Fragment Handoff",
    endpoint: "POST /labs/auth/handoff → /handoff#code=•••",
    status: "1-time token",
    logLines: [
      "handoff.mint   256-bit code hashed (SHA-256) · TTL=60s",
      "handoff.redeem atomic claim succeeded · mfa=true",
      "console.open   __Host-console-at · 30m idle lock",
    ],
  },
  track: {
    id: "track",
    tag: "1.3 KB Beacon",
    short: "track.js",
    title: "track.js Analytics",
    meta: "0 Cookies · 0 Stored IPs",
    endpoint: "POST /api/hooks/site/ll_8EBR… → 204",
    status: "90d retention",
    logLines: [
      "beacon.view    path=/institutions · mobile=false",
      "privacy.hash   SHA256(secret|day|ip|ua)[:20] → 9c41…",
      "prune.cron     views 90d · browser errors 30d",
    ],
  },
};

const ORDER: NodeId[] = ["labs", "vercel", "console", "track"];

export function SystemTopology() {
  const [selected, setSelected] = useState<NodeId>("console");
  const current = NODES[selected];

  return (
    <div className={styles.topoCard} aria-label="Legend Labs system architecture diagram">
      <div className={styles.topoTop}>
        <span className={styles.topoLabel}>LIVE SYSTEM TOPOLOGY</span>
        <span className={styles.topoHint}>Select a node</span>
      </div>

      {/* Compact pill selector shown on mobile (<768px) */}
      <div className={styles.topoMobilePills} role="tablist" aria-label="System nodes">
        {ORDER.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={selected === id}
            className={selected === id ? styles.topoPillActive : styles.topoPill}
            onClick={() => setSelected(id)}
          >
            {NODES[id].short}
          </button>
        ))}
      </div>

      {/* Desktop/Tablet Hub-and-Spoke SVG Diagram */}
      <div className={styles.topoCanvas}>
        <svg className={styles.topoSvg} viewBox="0 0 520 300" fill="none" aria-hidden="true">
          <path d="M 184 150 C 235 150, 250 68, 316 68" className={styles.topoTrack} />
          <path d="M 184 150 C 245 150, 255 150, 316 150" className={styles.topoTrack} />
          <path d="M 184 150 C 235 150, 250 232, 316 232" className={styles.topoTrack} />

          <path
            d="M 184 150 C 235 150, 250 68, 316 68"
            className={`${styles.topoBeam} ${selected === "vercel" || selected === "labs" ? styles.topoBeamHot : ""}`}
          />
          <path
            d="M 184 150 C 245 150, 255 150, 316 150"
            className={`${styles.topoBeam} ${selected === "console" || selected === "labs" ? styles.topoBeamHot : ""}`}
            style={{ animationDelay: "-0.7s" }}
          />
          <path
            d="M 184 150 C 235 150, 250 232, 316 232"
            className={`${styles.topoBeam} ${selected === "track" || selected === "labs" ? styles.topoBeamHot : ""}`}
            style={{ animationDelay: "-1.4s" }}
          />
        </svg>

        <div className={styles.topoHubCol}>
          <button
            type="button"
            className={`${styles.topoNode} ${styles.topoHubNode} ${selected === "labs" ? styles.topoNodeActive : ""}`}
            onClick={() => setSelected("labs")}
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

        <div className={styles.topoSpokeCol}>
          {(["vercel", "console", "track"] as const).map((id) => {
            const node = NODES[id];
            const isSelected = selected === id;
            return (
              <button
                key={id}
                type="button"
                className={`${styles.topoNode} ${isSelected ? styles.topoNodeActive : ""}`}
                onClick={() => setSelected(id)}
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

      {/* Mobile selected summary strip */}
      <div className={styles.topoMobileSummary}>
        <span className={styles.topoTag}>{current.tag}</span>
        <strong>{current.title}</strong>
        <span className={styles.topoMeta}>{current.meta}</span>
      </div>

      {/* Live stream readout */}
      <div className={styles.topoTerminal} role="status" aria-live="polite">
        <div className={styles.termBar}>
          <code className={styles.termEndpoint}>{current.endpoint}</code>
          <span className={styles.termStatus}>{current.status}</span>
        </div>
        <pre className={styles.termLog}>{current.logLines.join("\n")}</pre>
      </div>
    </div>
  );
}
