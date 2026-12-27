"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LabsMark } from "@/components/console/LabsMark";
import { ThemeToggle } from "@/components/console/ThemeToggle";
import { DEFAULT_THEME, currentTheme, onThemeChange } from "@/lib/theme";
import { LandingStage3D } from "./LandingStage3D";
import styles from "./LandingPage.module.css";

type DemoRole = "Owner" | "Admin" | "Developer";

const CHAPTERS = [
  { id: "overview", num: "01", label: "Overview" },
  { id: "deploys", num: "02", label: "Deploys" },
  { id: "sso", num: "03", label: "Console SSO" },
  { id: "workspace", num: "04", label: "Workspace" },
  { id: "mobile", num: "05", label: "Mobile & Access" },
] as const;

function ArrowRightIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 8h9m0 0-3.5-3.5M12.5 8 9 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const VERCEL_LOGS = {
  succeeded: [
    "11:42:08  resolve  spsems-console.vercel.app -> prj_spsems",
    "11:42:09  compile  Next.js 16.4.6 (Turbopack) · 4.2s",
    "11:42:12  static   18/18 pages built · 0 warnings",
    "11:42:14  ready    dpl_9f4k2 LIVE in dub1 (94ms)",
    "11:42:15  labs     Production Healthy · audit logged",
  ],
  failed: [
    "11:18:02  resolve  spsems-staging.vercel.app -> prj_stage",
    "11:18:05  compile  Type error in setup-codes/page.tsx:42",
    "11:18:05  ERROR    Property 'expiresAt' missing on SetupCode",
    "11:18:06  deploy   dpl_7c1m8 FAILED (exit code 1)",
    "11:18:07  labs     Staging Needs attention · team alerted",
  ],
} as const;

const HANDOFF_STEPS = [
  { step: "01", title: "2FA session verified", detail: "Checks active TOTP two-step Legend Labs session (aal2)." },
  { step: "02", title: "256-bit code minted", detail: "Stores only a SHA-256 hash in Postgres with a 60s expiry." },
  { step: "03", title: "Fragment transfer", detail: "Passes code via /handoff#code=... — never touches server logs." },
  { step: "04", title: "Console live", detail: "Atomic single-use redeem sets httpOnly __Host- cookies." },
] as const;

const ROLE_PROFILES: Record<
  DemoRole,
  {
    badge: string;
    summary: string;
    capabilities: { label: string; allowed: boolean }[];
  }
> = {
  Owner: {
    badge: "Full control · 2FA enforced",
    summary: "Owns project rosters, approves tasks, broadcasts to all teams, and opens every console.",
    capabilities: [
      { label: "Add & remove project teammates", allowed: true },
      { label: "Broadcast alerts to everyone or specific teams", allowed: true },
      { label: "Approve tasks & manage school support threads", allowed: true },
      { label: "Zero-login SSO into SPSEMS & future consoles", allowed: true },
    ],
  },
  Admin: {
    badge: "Team Lead · Scoped operations",
    summary: "Coordinates team task queues, sends team-scoped notifications, and monitors deploy health.",
    capabilities: [
      { label: "Add & remove project teammates", allowed: false },
      { label: "Notify own team members or specific teammates", allowed: true },
      { label: "Assign tasks & review cross-team messages", allowed: true },
      { label: "Zero-login SSO into assigned consoles", allowed: true },
    ],
  },
  Developer: {
    badge: "Builder · Ship & observe",
    summary: "Tracks Vercel build logs, updates assigned tasks, chats cross-team, and inspects site analytics.",
    capabilities: [
      { label: "Add & remove project teammates", allowed: false },
      { label: "Trigger workspace-wide broadcast alerts", allowed: false },
      { label: "Complete assigned tasks & post in team channels", allowed: true },
      { label: "Inspect live Vercel deploys & track.js traffic", allowed: true },
    ],
  },
};

const TRACK_SNIPPET = `<script defer src="https://legend-labs.vercel.app/track.js"
  data-endpoint="https://legend-labs.vercel.app/api/hooks/site/ll_your_project_key"></script>`;

function subscribeReducedMotion(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function LandingPage() {
  const [activeChapter, setActiveChapter] = useState(0);
  const [logMode, setLogMode] = useState<"succeeded" | "failed">("succeeded");
  const [ssoStep, setSsoStep] = useState(3);
  const [ssoPulseSeq, setSsoPulseSeq] = useState(0);
  const [demoRole, setDemoRole] = useState<DemoRole>("Owner");
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const ssoTimersRef = useRef<number[]>([]);

  const mode = useSyncExternalStore(onThemeChange, currentTheme, () => DEFAULT_THEME);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);

  // Smooth top scroll-progress hairline without triggering React re-renders
  useEffect(() => {
    let raf = 0;
    const syncBar = () => {
      raf = 0;
      const bar = progressBarRef.current;
      if (!bar) return;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      bar.style.transform = `scaleX(${p.toFixed(4)})`;
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(syncBar);
    };
    syncBar();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    return () => {
      ssoTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const jumpToChapter = useCallback(
    (index: number) => {
      const target = CHAPTERS[index];
      if (!target) return;
      const el = document.getElementById(target.id);
      if (el) {
        el.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      }
    },
    [reducedMotion],
  );

  const replaySsoHandoff = useCallback(() => {
    ssoTimersRef.current.forEach((id) => window.clearTimeout(id));
    ssoTimersRef.current = [];
    setSsoPulseSeq((n) => n + 1);
    setSsoStep(0);
    [1, 2, 3].forEach((step, idx) => {
      const id = window.setTimeout(() => setSsoStep(step), (idx + 1) * 340);
      ssoTimersRef.current.push(id);
    });
  }, []);

  const copySnippet = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(TRACK_SNIPPET);
      setCopiedSnippet(true);
      window.setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS or restricted contexts — do not falsely show "Copied".
    }
  }, []);

  const roleProfile = ROLE_PROFILES[demoRole];

  return (
    <div className={styles.page}>
      {/* Full-viewport interactive Three.js 3D spatial world */}
      <LandingStage3D
        mode={mode}
        reducedMotion={reducedMotion}
        logMode={logMode}
        ssoPulseSeq={ssoPulseSeq}
        activeRole={demoRole}
        onChapterChange={setActiveChapter}
      />

      {/* Subtle top-edge scroll progress hairline */}
      <div className={styles.progressTrack} aria-hidden="true">
        <div ref={progressBarRef} className={styles.progressFill} />
      </div>

      {/* Sticky Apple Liquid Glass Header (NO Quick Jump) */}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <button
            type="button"
            className={styles.brand}
            onClick={() => jumpToChapter(0)}
            aria-label="Legend Labs — Back to top"
          >
            <span className={styles.brandIcon}>
              <LabsMark size={22} />
            </span>
            <span className={styles.brandName}>Legend Labs</span>
          </button>

          <nav className={styles.nav} aria-label="Landing chapters">
            {CHAPTERS.map((ch, idx) => (
              <button
                key={ch.id}
                type="button"
                className={`${styles.navLink} ${activeChapter === idx ? styles.navLinkActive : ""}`}
                onClick={() => jumpToChapter(idx)}
              >
                {ch.label}
              </button>
            ))}
          </nav>

          <div className={styles.headerActions}>
            <ThemeToggle />
            <Link href="/sign-in" className={styles.signInBtn}>
              Sign in
            </Link>
          </div>
        </div>
      </header>

      {/* Right-Edge Desktop Spatial Waypoint Rail */}
      <aside className={styles.chapterRail} aria-label="3D chapter navigation">
        {CHAPTERS.map((ch, idx) => (
          <button
            key={ch.id}
            type="button"
            className={`${styles.railBtn} ${activeChapter === idx ? styles.railBtnActive : ""}`}
            onClick={() => jumpToChapter(idx)}
            aria-label={`Jump to ${ch.num} ${ch.label}`}
            aria-current={activeChapter === idx ? "step" : undefined}
          >
            <span className={styles.railNum}>{ch.num}</span>
            <span className={styles.railDot} />
            <span className={styles.railLabel}>{ch.label}</span>
          </button>
        ))}
      </aside>

      {/* 5 Scroll-Choreographed Spatial Chapters Over the 3D Stage */}
      <main className={styles.main}>
        {/* ================================================================
            CHAPTER 01 — HERO & CENTRAL 3D COMMAND CORE
            ================================================================ */}
        <section id="overview" className={`${styles.chapter} ${styles.alignLeft}`}>
          <div className={styles.stageWindow} aria-hidden="true" />
          <div className={`${styles.hudCard} ${styles.heroCard}`}>
            <div className={styles.eyebrowRow}>
              <span className={styles.liveDot} />
              <span className={styles.eyebrow}>01 · Legend Labs Control Plane</span>
            </div>

            <h1 className={styles.heroTitle}>
              One command deck for every product you run.
            </h1>

            <p className={styles.lead}>
              Inspect live Vercel deploy logs, open dedicated product consoles with zero second login,
              coordinate team tasks, and deliver cross-console alerts from one calm workspace.
            </p>

            <div className={styles.ctaRow}>
              <Link href="/sign-in" className={styles.primaryCta}>
                Sign in to Legend Labs
                <ArrowRightIcon />
              </Link>
              <Link href="/create-account" className={styles.secondaryCta}>
                Create teammate account
              </Link>
            </div>

            <div className={styles.specStrip}>
              <div className={styles.specItem}>
                <span className={styles.specVal}>60s</span>
                <span className={styles.specKey}>SHA-256 SSO</span>
              </div>
              <div className={styles.specDivider} aria-hidden="true" />
              <div className={styles.specItem}>
                <span className={styles.specVal}>5 min</span>
                <span className={styles.specKey}>Vercel log sync</span>
              </div>
              <div className={styles.specDivider} aria-hidden="true" />
              <div className={styles.specItem}>
                <span className={styles.specVal}>1.3 KB</span>
                <span className={styles.specKey}>Cookie-free track.js</span>
              </div>
            </div>

            <button
              type="button"
              className={styles.scrollCue}
              onClick={() => jumpToChapter(1)}
            >
              <span>Scroll to fly through the 3D workspace</span>
              <span className={styles.scrollArrow}>
                <ChevronDownIcon />
              </span>
            </button>
          </div>
        </section>

        {/* ================================================================
            CHAPTER 02 — PROJECTS & AUTOMATIC VERCEL DEPLOY SYNC
            ================================================================ */}
        <section id="deploys" className={`${styles.chapter} ${styles.alignRight}`}>
          <div className={styles.stageWindow} aria-hidden="true" />
          <div className={styles.hudCard}>
            <div className={styles.eyebrowRow}>
              <span className={styles.eyebrow}>02 · Projects & Automatic Vercel Sync</span>
            </div>

            <h2 className={styles.chapterTitle}>
              Every deploy log recorded straight from Vercel.
            </h2>

            <p className={styles.body}>
              Enter a project&apos;s domain once. Legend Labs resolves your Vercel project across personal
              and team scopes, pulls every deployment build log automatically, and flags broken builds
              before users notice.
            </p>

            <div className={styles.terminal}>
              <div className={styles.terminalHead}>
                <span className={styles.terminalTitle}>Vercel Sync Stream</span>
                <div className={styles.segmented} role="tablist" aria-label="Deploy log state">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={logMode === "succeeded"}
                    className={`${styles.segBtn} ${logMode === "succeeded" ? styles.segBtnOk : ""}`}
                    onClick={() => setLogMode("succeeded")}
                  >
                    Succeeded
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={logMode === "failed"}
                    className={`${styles.segBtn} ${logMode === "failed" ? styles.segBtnFail : ""}`}
                    onClick={() => setLogMode("failed")}
                  >
                    Failed
                  </button>
                </div>
              </div>

              <div className={styles.terminalBody} role="region" aria-live="polite">
                {VERCEL_LOGS[logMode].map((line, i) => (
                  <div
                    key={line}
                    className={`${styles.logLine} ${
                      logMode === "failed" && i >= 2 ? styles.logLineErr : ""
                    } ${logMode === "succeeded" && i >= 3 ? styles.logLineOk : ""}`}
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.metaFooter}>
              <span>Auto-polled via pg_cron · Manual sync anytime</span>
              <span className={logMode === "failed" ? styles.pillDanger : styles.pillSuccess}>
                {logMode === "failed" ? "3D conduit: Alert" : "3D conduit: Healthy"}
              </span>
            </div>
          </div>
        </section>

        {/* ================================================================
            CHAPTER 03 — ZERO-LOGIN DEDICATED CONSOLE SSO
            ================================================================ */}
        <section id="sso" className={`${styles.chapter} ${styles.alignLeft}`}>
          <div className={styles.stageWindow} aria-hidden="true" />
          <div className={styles.hudCard}>
            <div className={styles.eyebrowRow}>
              <span className={styles.eyebrow}>03 · Zero-Login Console Handoff</span>
            </div>

            <h2 className={styles.chapterTitle}>
              Launch any product console with zero second login.
            </h2>

            <p className={styles.body}>
              Dedicated consoles like SPSEMS never carry a separate login wall. Open any console right
              from its project page using a 60-second single-use fragment code bound to your 2FA session.
            </p>

            <ol className={styles.stepList}>
              {HANDOFF_STEPS.map((item, idx) => {
                const active = idx <= ssoStep;
                const current = idx === ssoStep;
                return (
                  <li
                    key={item.step}
                    className={`${styles.stepItem} ${active ? styles.stepItemActive : ""} ${
                      current ? styles.stepItemCurrent : ""
                    }`}
                  >
                    <span className={styles.stepBadge}>{item.step}</span>
                    <div className={styles.stepCopy}>
                      <div className={styles.stepTitle}>{item.title}</div>
                      <div className={styles.stepDetail}>{item.detail}</div>
                    </div>
                  </li>
                );
              })}
            </ol>

            <div className={styles.actionRow}>
              <button type="button" className={styles.ghostAction} onClick={replaySsoHandoff}>
                Replay 60s handoff pulse
              </button>
              <span className={styles.codeHint}>/handoff#code=•••</span>
            </div>
          </div>
        </section>

        {/* ================================================================
            CHAPTER 04 — ROLE GOVERNANCE, TASKS, MESSAGING & ANALYTICS
            ================================================================ */}
        <section id="workspace" className={`${styles.chapter} ${styles.alignRight}`}>
          <div className={styles.stageWindow} aria-hidden="true" />
          <div className={styles.hudCard}>
            <div className={styles.eyebrowRow}>
              <span className={styles.eyebrow}>04 · Governance, Tasks, Messages & Analytics</span>
            </div>

            <h2 className={styles.chapterTitle}>
              Role-scoped control, unified messaging, and live site traffic.
            </h2>

            <div className={styles.roleTabs} role="tablist" aria-label="Preview role permissions">
              {(["Owner", "Admin", "Developer"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={demoRole === r}
                  className={`${styles.roleTab} ${demoRole === r ? styles.roleTabActive : ""}`}
                  onClick={() => setDemoRole(r)}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className={styles.rolePanel}>
              <div className={styles.roleHead}>
                <span className={styles.roleName}>{demoRole}</span>
                <span className={styles.roleBadge}>{roleProfile.badge}</span>
              </div>
              <p className={styles.roleSummary}>{roleProfile.summary}</p>
              <ul className={styles.capList}>
                {roleProfile.capabilities.map((cap) => (
                  <li key={cap.label} className={styles.capItem}>
                    <span
                      className={cap.allowed ? styles.capYes : styles.capNo}
                      aria-hidden="true"
                    >
                      {cap.allowed ? "+" : "-"}
                    </span>
                    <span className={cap.allowed ? styles.capText : styles.capMuted}>
                      {cap.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className={styles.snippetBox}>
              <div className={styles.snippetHead}>
                <span className={styles.snippetLabel}>Privacy-first site tracker</span>
                <button type="button" className={styles.copyBtn} onClick={copySnippet}>
                  {copiedSnippet ? "Copied" : "Copy tag"}
                </button>
              </div>
              <pre className={styles.snippetCode}>
                <code>{TRACK_SNIPPET}</code>
              </pre>
            </div>
          </div>
        </section>

        {/* ================================================================
            CHAPTER 05 — MOBILE PWA, SIGNED-OUT DEVICE ALERTS & CLOSING CTA
            ================================================================ */}
        <section id="mobile" className={`${styles.chapter} ${styles.alignLeft}`}>
          <div className={styles.stageWindow} aria-hidden="true" />
          <div className={`${styles.hudCard} ${styles.closingCard}`}>
            <div className={styles.eyebrowRow}>
              <span className={styles.liveDot} />
              <span className={styles.eyebrow}>05 · Mobile PWA & Always-On Device Alerts</span>
            </div>

            <h2 className={styles.chapterTitle}>
              Notifications that reach your phone — even signed out.
            </h2>

            <p className={styles.body}>
              Register once during sign-in or 2FA account onboarding. Task assignments, school support
              replies, team messages, and owner broadcasts trigger native alerts across Legend Labs and
              every console registered on your device.
            </p>

            <div className={styles.channelPills}>
              <span className={styles.channelPill}>Task assignments</span>
              <span className={styles.channelPill}>School support</span>
              <span className={styles.channelPill}>Team & cross-team</span>
              <span className={styles.channelPill}>Owner broadcasts</span>
            </div>

            <div className={styles.ctaRow}>
              <Link href="/sign-in" className={styles.primaryCta}>
                Sign in to Legend Labs
                <ArrowRightIcon />
              </Link>
              <Link href="/create-account" className={styles.secondaryCta}>
                Create teammate account
              </Link>
            </div>

            <footer className={styles.footer}>
              <span className={styles.footerBrand}>
                <LabsMark size={16} />
                Legend Labs
              </span>
              <span className={styles.footerMeta}>
                6 themes · Light & Dark · TOTP 2FA · Built for SPSEMS & future consoles
              </span>
            </footer>
          </div>
        </section>
      </main>

      {/* Mobile Floating Liquid-Glass Dock (<768px only) */}
      <div className={styles.mobileDock} role="navigation" aria-label="Quick actions">
        <button
          type="button"
          className={styles.dockBtn}
          onClick={() => jumpToChapter((activeChapter + 1) % CHAPTERS.length)}
        >
          <span>{CHAPTERS[(activeChapter + 1) % CHAPTERS.length].label}</span>
          <ChevronDownIcon />
        </button>
        <div className={styles.dockTheme}>
          <ThemeToggle />
        </div>
        <Link href="/sign-in" className={styles.dockPrimary}>
          Sign in
        </Link>
      </div>
    </div>
  );
}
