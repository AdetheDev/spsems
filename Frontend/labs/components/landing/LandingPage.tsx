"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LabsMark } from "@/components/console/LabsMark";
import { ThemeToggle } from "@/components/console/ThemeToggle";
import { DEFAULT_THEME, currentTheme, onThemeChange } from "@/lib/theme";
import { InteractivePlayground, type DemoRole } from "./InteractivePlayground";
import { LandingThreeScene } from "./LandingThreeScene";
import { SystemTopology } from "./SystemTopology";
import styles from "./LandingPage.module.css";

const HANDOFF_STEPS = [
  { step: "01", title: "Session verified", detail: "Legend Labs checks your TOTP two-step session (aal2)." },
  { step: "02", title: "256-bit code minted", detail: "Only its SHA-256 hash is stored in Postgres with a 60s expiry." },
  { step: "03", title: "Fragment transfer", detail: "Code passes in /handoff#code=… — never touches a server log." },
  { step: "04", title: "Console session live", detail: "Atomic single-use redeem sets httpOnly __Host- cookies." },
];

const VERCEL_LOGS = {
  succeeded: [
    "11:42:08  vercel.resolve  spsems-console.vercel.app → prj_spsems_prod",
    "11:42:09  build.compile   Next.js 16.4.6 (Turbopack) · Compiled in 4.2s",
    "11:42:12  build.static    Generating static pages (18/18) · 0 warnings",
    "11:42:14  deploy.ready    Deployment dpl_9f4k2 LIVE in dub1 (94ms)",
    "11:42:15  labs.recorded   Environment Production marked Healthy",
  ],
  failed: [
    "11:18:02  vercel.resolve  spsems-staging.vercel.app → prj_spsems_stage",
    "11:18:05  build.compile   Type error in setup-codes/page.tsx:42",
    "11:18:05  ERROR           Property 'expiresAt' does not exist on SetupCode",
    "11:18:06  deploy.error    Deployment dpl_7c1m8 FAILED (exit code 1)",
    "11:18:07  labs.alerted    Staging marked Needs attention · owners emailed",
  ],
};

const TRACK_SNIPPET = `<script defer src="https://legend-labs.vercel.app/track.js"
  data-endpoint="https://legend-labs.vercel.app/api/hooks/site/ll_8EBRZH5qGQG50u28"></script>`;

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

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function LandingPage() {
  const [demoRole, setDemoRole] = useState<DemoRole>("Owner");
  const [ssoView, setSsoView] = useState<"project" | "console">("project");
  const [ssoStep, setSsoStep] = useState(3);
  const [logMode, setLogMode] = useState<"succeeded" | "failed">("succeeded");
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [beaconCount, setBeaconCount] = useState(142);

  const pageRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const playUnfoldRef = useRef<HTMLDivElement | null>(null);
  const phoneRef = useRef<HTMLDivElement | null>(null);

  const mode = useSyncExternalStore(onThemeChange, currentTheme, () => DEFAULT_THEME);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  const suffix = mode === "light" ? "light" : "dark";

  // Local real app screenshot paths used as full-bleed section background images (0 external images)
  const bgOverview = `url("/landing/labs-overview-${suffix}.webp")`;
  const bgProject = `url("/landing/labs-project-${suffix}.webp")`;
  const bgConsole = `url("/landing/console-overview-${suffix}.webp")`;
  const bgAnalytics = `url("/landing/labs-analytics-${suffix}.webp")`;
  const bgMobile = `url("/landing/labs-mobile-${suffix}.webp")`;

  // Continuous GPU scroll choreography + scroll-triggered split reveals
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;

    const revealNodes = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (reducedMotion || typeof IntersectionObserver === "undefined") {
      revealNodes.forEach((n) => n.setAttribute("data-visible", "true"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute("data-visible", "true");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );
    revealNodes.forEach((n) => observer.observe(n));

    let raf = 0;
    const updateScroll = () => {
      raf = 0;
      const y = window.scrollY;
      const vh = window.innerHeight || 900;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      const totalP = clamp(y / maxScroll, 0, 1);

      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${totalP.toFixed(4)})`;
      }

      const isDesktop = window.innerWidth >= 1024;
      if (playUnfoldRef.current && isDesktop) {
        const rect = playUnfoldRef.current.getBoundingClientRect();
        const p = clamp((vh - rect.top) / (vh * 0.72), 0, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        const rx = (1 - eased) * 6.5;
        const sc = 0.96 + eased * 0.04;
        const ty = (1 - eased) * 24;
        playUnfoldRef.current.style.transform = `perspective(1400px) translate3d(0, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      }

      if (phoneRef.current && isDesktop) {
        const rect = phoneRef.current.getBoundingClientRect();
        const offset = (rect.top + rect.height / 2 - vh / 2) / vh;
        const py = clamp(offset * 44, -32, 32);
        phoneRef.current.style.transform = `translate3d(0, ${py.toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(updateScroll);
    };

    updateScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reducedMotion]);

  function replaySso() {
    setSsoStep(0);
    setSsoView("project");
    window.setTimeout(() => setSsoStep(1), 240);
    window.setTimeout(() => setSsoStep(2), 500);
    window.setTimeout(() => {
      setSsoStep(3);
      setSsoView("console");
    }, 780);
  }

  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(TRACK_SNIPPET);
      setCopiedSnippet(true);
      window.setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {}
  }

  return (
    <div ref={pageRef} className={styles.page}>
      <LandingThreeScene mode={mode} reducedMotion={reducedMotion} />
      {/* Sticky Frosted-Glass Header + Scroll Progress Rail */}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true">
              <LabsMark size={13} />
            </span>
            <span className={styles.brandName}>Legend Labs</span>
          </Link>

          <nav className={styles.nav} aria-label="Primary">
            <a href="#system">System</a>
            <a href="#playground">Playground</a>
            <a href="#sso">Console SSO</a>
            <a href="#vercel-sync">Deploy Logs</a>
            <a href="#telemetry">Telemetry</a>
          </nav>

          <div className={styles.headerActions}>
            <ThemeToggle />
            <Link href="/sign-in" className={styles.signInBtn}>
              Sign in
            </Link>
          </div>
        </div>
        <div ref={progressRef} className={styles.scrollProgress} aria-hidden="true" />
      </header>

      <main className={styles.main}>
        {/* ================================================================
            SPLIT SECTION 1: Hero Narrative | Full-Bleed Overview BG + Topology
            ================================================================ */}
        <section id="system" className={styles.splitSection}>
          <div className={styles.splitCopyPane}>
            <div className={styles.paneInner}>
              <p className={`${styles.kicker} ${styles.enter1}`}>Internal Engineering Console</p>
              <h1 className={`${styles.heroTitle} ${styles.enter2}`}>
                Run every project, log, and console from one place.
              </h1>
              <p className={`${styles.heroLead} ${styles.enter3}`}>
                Legend Labs unifies team roles and two-step gates, pulls Vercel build logs
                automatically by entered domain, tracks cookie-free site analytics, and launches
                product consoles straight from each project page.
              </p>

              <div className={`${styles.heroActions} ${styles.enter4}`}>
                <Link href="/sign-in" className={styles.primaryBtn}>
                  Sign in to Legend Labs
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="m13 6 6 6-6 6" />
                  </svg>
                </Link>
                <Link href="/overview" className={styles.secondaryBtn}>
                  Open workspace
                </Link>
              </div>
            </div>
          </div>

          <div
            className={styles.splitMediaPane}
            style={{ backgroundImage: bgOverview }}
            role="region"
            aria-label="Legend Labs Overview background with interactive system topology"
          >
            <div className={styles.mediaScrim} aria-hidden="true" />
            <div className={`${styles.mediaOverlay} ${styles.enter4}`}>
              <SystemTopology />
            </div>
          </div>
        </section>

        {/* ================================================================
            SPLIT SECTION 2: Full-Bleed Project Background + Frosted Playground
            ================================================================ */}
        <section
          id="playground"
          className={styles.canvasBand}
          style={{ backgroundImage: bgProject }}
        >
          <div className={styles.canvasScrim} aria-hidden="true" />
          <div className={styles.canvasInner}>
            <div className={styles.bandHead} data-reveal="up">
              <p className={styles.kicker}>Interactive Preview</p>
              <h2 className={styles.bandTitle}>Feel how roles, 2FA, and the sidebar respond.</h2>
              <p className={styles.bandLead}>
                Switch roles, toggle two-step verification, collapse the sidebar from the logo, or
                mint a console handoff right here—floating over the live project workspace.
              </p>
            </div>
            <div ref={playUnfoldRef} className={styles.unfoldLayer}>
              <InteractivePlayground role={demoRole} onRoleChange={setDemoRole} />
            </div>
          </div>
        </section>

        {/* ================================================================
            SPLIT SECTION 3: Console SSO Narrative | Full-Bleed Switchable BG
            ================================================================ */}
        <section id="sso" className={styles.splitSection}>
          <div className={styles.splitCopyPane}>
            <div className={styles.paneInner} data-reveal="up">
              <p className={styles.kicker}>01 · Per-Project Console SSO</p>
              <h2 className={styles.bandTitle}>No separate console logins. Open from the project.</h2>
              <p className={styles.bandLead}>
                Direct sign-in forms on SPSEMS Console are gone. Open the project in Legend Labs
                and hand off a verified session in under a second.
              </p>

              <div className={styles.artifactCard}>
                <div className={styles.artifactHead}>
                  <span>Handoff sequence</span>
                  <button type="button" className={styles.replayBtn} onClick={replaySso}>
                    Replay handoff
                  </button>
                </div>
                <ol className={styles.stepList}>
                  {HANDOFF_STEPS.map((item, idx) => (
                    <li
                      key={item.step}
                      className={`${styles.stepRow} ${idx <= ssoStep ? styles.stepRowDone : ""}`}
                    >
                      <span className={styles.stepBadge}>{item.step}</span>
                      <div>
                        <strong>{item.title}</strong>
                        <span>{item.detail}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>

          <div
            className={`${styles.splitMediaPane} ${styles.splitMediaVisual}`}
            style={{ backgroundImage: ssoView === "project" ? bgProject : bgConsole }}
            data-reveal="scale"
          >
            <div className={styles.mediaEdgeScrim} aria-hidden="true" />
            <div className={styles.mediaCornerTop}>
              <div className={styles.segmented} role="tablist" aria-label="Switch background screen">
                <button
                  type="button"
                  role="tab"
                  aria-selected={ssoView === "project"}
                  className={ssoView === "project" ? styles.segActive : styles.segBtn}
                  onClick={() => setSsoView("project")}
                >
                  Project page
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={ssoView === "console"}
                  className={ssoView === "console" ? styles.segActive : styles.segBtn}
                  onClick={() => setSsoView("console")}
                >
                  SPSEMS Console
                </button>
              </div>
            </div>

            <div className={styles.mediaGlassBadge}>
              <span className={styles.badgeEyebrow}>
                {ssoView === "project" ? "Origin · Legend Labs" : "Target · SPSEMS Console"}
              </span>
              <strong>
                {ssoView === "project"
                  ? "Click Open console directly from the project header"
                  : "Signed in automatically via 60s SHA-256 fragment token"}
              </strong>
            </div>
          </div>
        </section>

        {/* ================================================================
            SPLIT SECTION 4: Full-Bleed Overview BG + Build Logs | Narrative
            ================================================================ */}
        <section id="vercel-sync" className={`${styles.splitSection} ${styles.splitReverse}`}>
          <div
            className={styles.splitMediaPane}
            style={{ backgroundImage: bgOverview }}
            data-reveal="scale"
          >
            <div className={styles.mediaScrim} aria-hidden="true" />
            <div className={styles.mediaOverlay}>
              <div className={styles.artifactCard}>
                <div className={styles.artifactHead}>
                  <span>Vercel build log sync</span>
                  <div className={styles.segmented} role="group" aria-label="Sample deploy outcome">
                    <button
                      type="button"
                      className={logMode === "succeeded" ? styles.segActive : styles.segBtn}
                      onClick={() => setLogMode("succeeded")}
                    >
                      READY
                    </button>
                    <button
                      type="button"
                      className={logMode === "failed" ? styles.segActive : styles.segBtn}
                      onClick={() => setLogMode("failed")}
                    >
                      ERROR
                    </button>
                  </div>
                </div>
                <pre className={styles.codeBlock}>
                  {VERCEL_LOGS[logMode].map((line, i) => (
                    <span
                      key={`${logMode}-${i}`}
                      className={`${styles.logLine} ${line.includes("ERROR") || line.includes("FAILED") ? styles.logLineErr : ""}`}
                      style={{ animationDelay: `${i * 55}ms` }}
                    >
                      {line}
                    </span>
                  ))}
                </pre>
              </div>
            </div>
          </div>

          <div className={styles.splitCopyPane}>
            <div className={styles.paneInner} data-reveal="up">
              <p className={styles.kicker}>02 · Automatic Vercel Deploy Logs</p>
              <h2 className={styles.bandTitle}>Enter a domain. Every deploy logs itself.</h2>
              <p className={styles.bandLead}>
                Manual deploy entry is removed. Every 5 minutes (or on demand), Legend Labs queries
                Vercel for each entered environment domain, fetches the build log, updates health,
                and emails owners on failure.
              </p>

              <ul className={styles.factList}>
                <li>
                  <strong>Domain-resolved sync</strong>
                  <span>Resolves any production, preview, or custom domain directly via Vercel API.</span>
                </li>
                <li>
                  <strong>Deduplicated build logs</strong>
                  <span>Stores full build output keyed by Vercel deployment ID with zero duplicates.</span>
                </li>
                <li>
                  <strong>Automatic owner alerts</strong>
                  <span>Marks environments Needs attention and emails owners when a deploy fails.</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* ================================================================
            SPLIT SECTION 5: track.js + Sign-in | Full-Bleed Analytics + Mobile
            ================================================================ */}
        <section id="telemetry" className={styles.splitSection}>
          <div className={styles.splitCopyPane}>
            <div className={styles.paneInner} data-reveal="up">
              <p className={styles.kicker}>03 · Site Tracking &amp; Mobile Shell</p>
              <h2 className={styles.bandTitle}>1.3 KB cookie-free analytics, on desktop and phone.</h2>
              <p className={styles.bandLead}>
                Drop one defer script onto any project site to measure daily unique visitors, top
                pages, and uncaught JS errors—with daily salted hashes, zero cookies, and zero
                stored IP addresses.
              </p>

              <div className={styles.artifactCard}>
                <div className={styles.artifactHead}>
                  <span>track.js · 0 cookies · 0 IPs</span>
                  <div className={styles.inlineBtns}>
                    <button
                      type="button"
                      className={styles.replayBtn}
                      onClick={() => setBeaconCount((n) => n + 1)}
                    >
                      Test view ({beaconCount})
                    </button>
                    <button type="button" className={styles.replayBtn} onClick={() => void copySnippet()}>
                      {copiedSnippet ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                <pre className={styles.codeBlock}>{TRACK_SNIPPET}</pre>
              </div>

              <div className={styles.closingInline}>
                <Link href="/sign-in" className={styles.primaryBtn}>
                  Sign in to Legend Labs
                </Link>
                <Link href="/overview" className={styles.secondaryBtn}>
                  Open workspace
                </Link>
              </div>
            </div>
          </div>

          <div
            className={`${styles.splitMediaPane} ${styles.splitMediaVisual}`}
            style={{ backgroundImage: bgAnalytics }}
            data-reveal="scale"
          >
            <div className={styles.mediaEdgeScrim} aria-hidden="true" />
            <div
              ref={phoneRef}
              className={styles.floatingPhone}
              style={{ backgroundImage: bgMobile }}
              role="img"
              aria-label="Legend Labs mobile interface with floating bottom dock"
            />
            <div className={styles.mediaGlassBadge}>
              <span className={styles.badgeEyebrow}>90d views · 30d errors</span>
              <strong>Auto-pruned via Supabase pg_cron · native mobile dock</strong>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span className={styles.footerBrand}>
            <LabsMark size={11} />
            <span>Legend Labs · Built for ambitious builders.</span>
          </span>
          <div className={styles.footerLinks}>
            <Link href="/sign-in">Sign in</Link>
            <Link href="/overview">Workspace</Link>
            <Link href="/forgot-password">Reset password</Link>
          </div>
        </div>
      </footer>

      {/* Mobile Floating Liquid-Glass Quick Dock (<768px) */}
      <nav className={styles.mobileDock} aria-label="Quick navigation">
        <a href="#system">System</a>
        <a href="#playground">Roles</a>
        <a href="#sso">SSO</a>
        <a href="#vercel-sync">Logs</a>
        <Link href="/sign-in" className={styles.mobileDockCta}>
          Sign in
        </Link>
      </nav>
    </div>
  );
}
