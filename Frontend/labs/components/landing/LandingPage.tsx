"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LabsMark } from "@/components/console/LabsMark";
import { ThemeToggle } from "@/components/console/ThemeToggle";
import { DEFAULT_THEME, currentTheme, onThemeChange } from "@/lib/theme";
import { InteractivePlayground, type DemoRole } from "./InteractivePlayground";
import { SystemTopology } from "./SystemTopology";
import styles from "./LandingPage.module.css";

const HANDOFF_STEPS = [
  { step: "01", title: "Session verified", detail: "Legend Labs verifies your TOTP two-step session (aal2)." },
  { step: "02", title: "256-bit code minted", detail: "Only its SHA-256 hash is stored in Postgres with a 60s expiry." },
  { step: "03", title: "Fragment transfer", detail: "Code passes in /handoff#code=… — never written to server logs." },
  { step: "04", title: "Console session live", detail: "Atomic single-use redeem sets httpOnly __Host- cookies." },
];

const VERCEL_LOGS = {
  succeeded: [
    "11:42:08  vercel.resolve  spsems-console.vercel.app → prj_spsems_prod",
    "11:42:09  build.compile   Next.js 16.4.6 (Turbopack) · Compiled in 4.2s",
    "11:42:12  build.static    Generating static pages (18/18) · 0 warnings",
    "11:42:14  deploy.ready    Deployment dpl_9f4k2 LIVE in dub1 (94ms)",
    "11:42:15  labs.recorded   Environment Production marked Healthy · audit logged",
  ],
  failed: [
    "11:18:02  vercel.resolve  spsems-staging.vercel.app → prj_spsems_stage",
    "11:18:05  build.compile   Type error in app/(console)/setup-codes/page.tsx:42",
    "11:18:05  ERROR           Property 'expiresAt' does not exist on type 'SetupCode'",
    "11:18:06  deploy.error    Deployment dpl_7c1m8 FAILED (exit code 1)",
    "11:18:07  labs.alerted    Environment Staging marked Needs attention · owners emailed",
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
  const orbTealRef = useRef<HTMLDivElement | null>(null);
  const orbWarmRef = useRef<HTMLDivElement | null>(null);
  const topoLiftRef = useRef<HTMLDivElement | null>(null);
  const playUnfoldRef = useRef<HTMLDivElement | null>(null);
  const phoneRef = useRef<HTMLDivElement | null>(null);

  const mode = useSyncExternalStore(onThemeChange, currentTheme, () => DEFAULT_THEME);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  const suffix = mode === "light" ? "light" : "dark";

  // Continuous GPU-composited scroll choreography + scroll-triggered chapter reveals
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
      { threshold: 0.14, rootMargin: "0px 0px -48px 0px" },
    );
    revealNodes.forEach((n) => observer.observe(n));

    let raf = 0;
    const updateScroll = () => {
      raf = 0;
      const y = window.scrollY;
      const vh = window.innerHeight || 900;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      const totalP = clamp(y / maxScroll, 0, 1);

      // 1. Razor-thin scroll progress bar in sticky frosted header
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${totalP.toFixed(4)})`;
      }

      // 2. Ambient glass refraction orbs drift softly in opposing directions
      if (orbTealRef.current) {
        orbTealRef.current.style.transform = `translate3d(${(-totalP * 48).toFixed(1)}px, ${(totalP * 90).toFixed(1)}px, 0)`;
      }
      if (orbWarmRef.current) {
        orbWarmRef.current.style.transform = `translate3d(${(totalP * 54).toFixed(1)}px, ${(-totalP * 70).toFixed(1)}px, 0)`;
      }

      const isDesktop = window.innerWidth >= 960;

      // 3. Subtle hero topology lift on initial scroll
      if (topoLiftRef.current && isDesktop) {
        const heroP = clamp(y / 520, 0, 1);
        topoLiftRef.current.style.transform = `translate3d(0, ${(-heroP * 22).toFixed(1)}px, 0)`;
      }

      // 4. Interactive Playground 3D perspective unfold as it scrolls into center
      if (playUnfoldRef.current && isDesktop) {
        const rect = playUnfoldRef.current.getBoundingClientRect();
        const progress = clamp((vh - rect.top) / (vh * 0.72), 0, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const rx = (1 - eased) * 7.5;
        const sc = 0.955 + eased * 0.045;
        const ty = (1 - eased) * 28;
        playUnfoldRef.current.style.transform = `perspective(1400px) translate3d(0, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      }

      // 5. Floating Mobile Shell opposing scroll parallax
      if (phoneRef.current && isDesktop) {
        const rect = phoneRef.current.getBoundingClientRect();
        const centerOffset = (rect.top + rect.height / 2 - vh / 2) / vh;
        const py = clamp(centerOffset * 48, -36, 36);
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
    window.setTimeout(() => setSsoStep(1), 260);
    window.setTimeout(() => setSsoStep(2), 540);
    window.setTimeout(() => {
      setSsoStep(3);
      setSsoView("console");
    }, 840);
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
      {/* Ambient glass refraction backdrop — orbs drift softly on scroll behind frosted glass */}
      <div className={styles.glassBackdrop} aria-hidden="true">
        <div ref={orbTealRef} className={styles.orbTeal} />
        <div ref={orbWarmRef} className={styles.orbWarm} />
        <div className={styles.orbDeep} />
        <div className={styles.gridCanvas} />
      </div>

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
        {/* ACT 1: Hero + Live Animated SVG System Blueprint */}
        <section id="system" className={styles.heroSection}>
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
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

            <div ref={topoLiftRef} className={`${styles.enter4} ${styles.gpuLayer}`}>
              <SystemTopology />
            </div>
          </div>
        </section>

        {/* ACT 2: Tactile Frosted-Glass Interactive Playground (3D Unfolds on Scroll) */}
        <section id="playground" className={styles.band}>
          <div className={styles.bandHead} data-reveal="up">
            <p className={styles.kicker}>Interactive Preview</p>
            <h2 className={styles.bandTitle}>Feel how roles, 2FA, and the sidebar respond.</h2>
            <p className={styles.bandLead}>
              Switch roles, toggle two-step verification, collapse the sidebar from the logo, or
              mint a console handoff right here—matching the real Legend Labs shell.
            </p>
          </div>
          <div ref={playUnfoldRef} className={styles.unfoldLayer}>
            <InteractivePlayground role={demoRole} onRoleChange={setDemoRole} />
          </div>
        </section>

        {/* ACT 3: Scroll-Choreographed Proof Chapters — Real Artifacts + Local App Captures */}
        <section id="sso" className={styles.chapterSection}>
          <div className={styles.chapterGrid}>
            <div className={styles.chapterLeft} data-reveal="up">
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

            <div className={styles.chapterRight} data-reveal="scale">
              <div className={styles.shotToolbar}>
                <div className={styles.segmented} role="tablist" aria-label="Compare project and console">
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
                <span className={styles.shotTag}>Real app capture</span>
              </div>

              <div className={styles.shotCard}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={`${ssoView}-${suffix}`}
                  src={
                    ssoView === "project"
                      ? `/landing/labs-project-${suffix}.webp`
                      : `/landing/console-overview-${suffix}.webp`
                  }
                  alt={
                    ssoView === "project"
                      ? "SPSEMS project page in Legend Labs with Open console button"
                      : "SPSEMS Console Overview opened via Legend Labs handoff"
                  }
                  width={1360}
                  height={840}
                  loading="lazy"
                  className={styles.shotImg}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Chapter 02: Automatic Vercel Deploy & Build-Log Sync */}
        <section id="vercel-sync" className={styles.chapterSection}>
          <div className={`${styles.chapterGrid} ${styles.chapterReverse}`}>
            <div className={styles.chapterLeft} data-reveal="up">
              <p className={styles.kicker}>02 · Automatic Vercel Deploy Logs</p>
              <h2 className={styles.bandTitle}>Enter a domain. Every deploy logs itself.</h2>
              <p className={styles.bandLead}>
                Manual deploy entry is removed. Every 5 minutes (or on demand), Legend Labs queries
                Vercel for each entered environment domain, fetches the build log, updates health,
                and emails owners on failure.
              </p>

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

            <div className={styles.chapterRight} data-reveal="scale">
              <div className={styles.shotToolbar}>
                <span className={styles.shotLabel}>Legend Labs Overview &amp; Environments</span>
                <span className={styles.shotTag}>Real app capture</span>
              </div>
              <div className={styles.shotCard}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/landing/labs-overview-${suffix}.webp`}
                  alt="Legend Labs Overview showing healthy production and staging environments, alerts, and team access"
                  width={1360}
                  height={840}
                  loading="lazy"
                  className={styles.shotImg}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Chapter 03: Cookie-Free track.js Analytics + Parallax Mobile Shell */}
        <section id="telemetry" className={styles.chapterSection}>
          <div className={styles.chapterGrid}>
            <div className={styles.chapterLeft} data-reveal="up">
              <p className={styles.kicker}>03 · Site Tracking &amp; Mobile Shell</p>
              <h2 className={styles.bandTitle}>1.3 KB cookie-free analytics, anywhere you work.</h2>
              <p className={styles.bandLead}>
                Drop one defer script onto any project site to measure daily unique visitors, top
                pages, and uncaught JS errors—and review everything from desktop or the floating
                liquid-glass mobile dock.
              </p>

              <div className={styles.artifactCard}>
                <div className={styles.artifactHead}>
                  <span>track.js snippet · 0 cookies · 0 stored IPs</span>
                  <div className={styles.inlineBtns}>
                    <button
                      type="button"
                      className={styles.replayBtn}
                      onClick={() => setBeaconCount((n) => n + 1)}
                    >
                      Send test view ({beaconCount})
                    </button>
                    <button type="button" className={styles.replayBtn} onClick={() => void copySnippet()}>
                      {copiedSnippet ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                <pre className={styles.codeBlock}>{TRACK_SNIPPET}</pre>
                <div className={styles.privacyRow}>
                  <span>Daily salted SHA-256 hash</span>
                  <span>90d views · 30d errors</span>
                  <span>Auto-pruned via pg_cron</span>
                </div>
              </div>
            </div>

            <div className={styles.telemetryVisuals} data-reveal="scale">
              <div className={styles.shotCard}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/landing/labs-analytics-${suffix}.webp`}
                  alt="Legend Labs Analytics showing 30-day page views, visitors, browser errors, and response times"
                  width={1360}
                  height={840}
                  loading="lazy"
                  className={styles.shotImg}
                />
              </div>

              <div ref={phoneRef} className={styles.floatingPhone}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/landing/labs-mobile-${suffix}.webp`}
                  alt="Legend Labs mobile interface with floating bottom dock"
                  width={390}
                  height={844}
                  loading="lazy"
                  className={styles.phoneImg}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Closing Frosted-Glass Sign-In Gate */}
        <section className={styles.closingCard} data-reveal="up">
          <div>
            <p className={styles.kicker}>Legend Labs</p>
            <h2 className={styles.closingTitle}>Sign in with your team account.</h2>
            <p className={styles.closingSub}>
              Access is restricted to Legend Labs members. Need a seat? Sign in and request access
              for an owner to approve.
            </p>
          </div>
          <div className={styles.closingActions}>
            <Link href="/sign-in" className={styles.primaryBtn}>
              Sign in to Legend Labs
            </Link>
            <Link href="/overview" className={styles.secondaryBtn}>
              Open workspace
            </Link>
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
    </div>
  );
}
