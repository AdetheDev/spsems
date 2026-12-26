"use client";

import { useState } from "react";
import { LabsMark } from "@/components/console/LabsMark";
import styles from "./LandingPage.module.css";

export type DemoRole = "Owner" | "Admin" | "Developer";

type Props = {
  role: DemoRole;
  onRoleChange: (role: DemoRole) => void;
  onOpenCmd: () => void;
};

type DemoNavItem = {
  id: string;
  label: string;
  group: "Workspace" | "Infrastructure" | "Governance";
  badge?: number;
  adminOnly?: boolean;
};

const DEMO_NAV: DemoNavItem[] = [
  { id: "overview", label: "Overview", group: "Workspace" },
  { id: "projects", label: "Projects", group: "Workspace" },
  { id: "tasks", label: "Tasks", group: "Workspace", badge: 2 },
  { id: "environments", label: "Environments", group: "Infrastructure" },
  { id: "team", label: "Team & access", group: "Governance", adminOnly: true },
  { id: "requests", label: "Access requests", group: "Governance", badge: 1, adminOnly: true },
  { id: "audit", label: "Audit log", group: "Governance", adminOnly: true },
  { id: "settings", label: "Settings", group: "Governance", adminOnly: true },
];

export function InteractivePlayground({ role, onRoleChange, onOpenCmd }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [activeNav, setActiveNav] = useState("projects");
  const [twoStepOn, setTwoStepOn] = useState(true);
  const [handoffState, setHandoffState] = useState<"idle" | "minting" | "ready">("idle");

  const isAdmin = role === "Owner" || role === "Admin";
  const visibleItems = DEMO_NAV.filter((i) => !i.adminOnly || isAdmin);
  const groups = Array.from(new Set(visibleItems.map((i) => i.group)));

  const effectiveNav = visibleItems.some((i) => i.id === activeNav) ? activeNav : "overview";
  const canReachProd = isAdmin && twoStepOn;

  function triggerHandoff() {
    setHandoffState("minting");
    window.setTimeout(() => setHandoffState("ready"), 520);
  }

  return (
    <div className={styles.playWrap}>
      {/* Interactive role & 2FA controls */}
      <div className={styles.playControls}>
        <div className={styles.controlGroup}>
          <span className={styles.controlLabel}>Preview as role</span>
          <div className={styles.segmented} role="group" aria-label="Preview role">
            {(["Owner", "Admin", "Developer"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={role === r}
                className={role === r ? styles.segActive : styles.segBtn}
                onClick={() => {
                  onRoleChange(r);
                  setHandoffState("idle");
                }}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.controlGroup}>
          <span className={styles.controlLabel}>Two-step sign-in</span>
          <button
            type="button"
            role="switch"
            aria-checked={twoStepOn}
            className={`${styles.switchBtn} ${twoStepOn ? styles.switchOn : ""}`}
            onClick={() => setTwoStepOn((v) => !v)}
          >
            <span className={styles.switchThumb} aria-hidden="true" />
            <span>{twoStepOn ? "Enabled" : "Off"}</span>
          </button>
        </div>

        <span className={styles.playTip}>
          Tip: Click the <strong>Legend Labs logo</strong> inside the sidebar to collapse it, or press{" "}
          <kbd className={styles.kbd}>⌘K</kbd>.
        </span>
      </div>

      {/* Tactile Interactive Mini-Workspace */}
      <div className={`${styles.playWindow} ${collapsed ? styles.playCollapsed : ""}`}>
        <aside className={styles.playSidebar} aria-label="Interactive sidebar preview">
          <button
            type="button"
            className={styles.playBrand}
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <span className={styles.topoSquircle} aria-hidden="true">
              <LabsMark size={11} />
            </span>
            {!collapsed ? (
              <span className={styles.playBrandText}>
                <strong>Legend Labs</strong>
                <small>Click to collapse</small>
              </span>
            ) : null}
          </button>

          <button type="button" className={styles.playCmdBtn} onClick={onOpenCmd} title="Open command palette (⌘K)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            {!collapsed ? (
              <>
                <span>Quick jump…</span>
                <kbd className={styles.miniKbd}>⌘K</kbd>
              </>
            ) : null}
          </button>

          <div className={styles.playNav}>
            {groups.map((group) => (
              <div key={group} className={styles.playGroup}>
                {!collapsed ? <div className={styles.playGroupLabel}>{group}</div> : null}
                {visibleItems
                  .filter((i) => i.group === group)
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`${styles.playNavItem} ${effectiveNav === item.id ? styles.playNavActive : ""}`}
                      onClick={() => setActiveNav(item.id)}
                      title={item.label}
                    >
                      <span className={styles.playDot} aria-hidden="true" />
                      {!collapsed ? <span className={styles.playNavLabel}>{item.label}</span> : null}
                      {item.badge ? <span className={styles.playBadge}>{item.badge}</span> : null}
                    </button>
                  ))}
              </div>
            ))}
          </div>

          <div className={styles.playFooter}>
            <span className={styles.playAvatar} aria-hidden="true">
              {role.slice(0, 2).toUpperCase()}
            </span>
            {!collapsed ? (
              <span className={styles.playUser}>
                <strong>@teammate</strong>
                <small>{role}</small>
              </span>
            ) : null}
          </div>
        </aside>

        <div className={styles.playSheet}>
          <div className={styles.playTopbar}>
            <span className={styles.playCrumb}>
              {visibleItems.find((i) => i.id === effectiveNav)?.label ?? "Overview"}
            </span>
            <span className={canReachProd ? styles.pillOk : styles.pillWarn}>
              {canReachProd
                ? "Production unlocked (2FA verified)"
                : !twoStepOn
                  ? "Blocked from production until 2FA is on"
                  : "Staging scope (Developer role)"}
            </span>
          </div>

          <div className={styles.playBody}>
            <div className={styles.playHeadRow}>
              <div>
                <h3 className={styles.playTitle}>SPSEMS</h3>
                <p className={styles.playSub}>
                  Student project supervision platform · Live · 2 healthy environments
                </p>
              </div>
              <button
                type="button"
                className={styles.playActionBtn}
                onClick={triggerHandoff}
                disabled={handoffState === "minting"}
              >
                {handoffState === "minting"
                  ? "Minting 60s token…"
                  : handoffState === "ready"
                    ? "Handoff ready ↗"
                    : "Open console"}
              </button>
            </div>

            {handoffState === "ready" ? (
              <div className={styles.handoffToast} role="status">
                <span>
                  <code>/handoff#code=9a8f…e21c</code> minted for <strong>{role}</strong> · expires in 60s ·{" "}
                  {twoStepOn ? "2FA carried over" : "Console will prompt for 2FA"}
                </span>
                <button type="button" className={styles.toastReset} onClick={() => setHandoffState("idle")}>
                  Reset
                </button>
              </div>
            ) : null}

            <div className={styles.playMetrics}>
              <div className={styles.playMetric}>
                <span>Visible sidebar items</span>
                <strong>{visibleItems.length}</strong>
                <small>{isAdmin ? "Includes Governance" : "Governance hidden"}</small>
              </div>
              <div className={styles.playMetric}>
                <span>Environment reach</span>
                <strong>{canReachProd ? "Prod + Staging" : "Staging only"}</strong>
                <small>{twoStepOn ? "Authenticator active" : "Turn on 2FA for prod"}</small>
              </div>
              <div className={styles.playMetric}>
                <span>Sidebar state</span>
                <strong>{collapsed ? "68px rail" : "248px panel"}</strong>
                <small>Saved via cookie</small>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
