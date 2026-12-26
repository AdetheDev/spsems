"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { LabsMark } from "@/components/console/LabsMark";
import { ThemeToggle } from "@/components/console/ThemeToggle";
import { DEFAULT_THEME, currentTheme, onThemeChange, setTheme } from "@/lib/theme";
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
  const router = useRouter();
  const [demoRole, setDemoRole] = useState<DemoRole>("Owner");
  const [ssoView, setSsoView] = useState<"project" | "console">("project");
  const [ssoStep, setSsoStep] = useState(3);
  const [logMode, setLogMode] = useState<"succeeded" | "failed">("succeeded");
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [beaconCount, setBeaconCount] = useState(142);

  // Instant ⌘K landing command palette (zero animation on keyboard action)
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  const pageRef = useRef<HTMLDivElement | null>(null);
  const phoneRef = useRef<HTMLDivElement | null>(null);

  const mode = useSyncExternalStore(onThemeChange, currentTheme, () => DEFAULT_THEME);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  const suffix = mode === "light" ? "light" : "dark";

  // Global ⌘K / Ctrl+K shortcut on the landing page
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdQuery("");
        setCmdOpen((o) => !o);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Scroll-triggered reveals + subtle mobile phone parallax
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (reducedMotion || typeof IntersectionObserver === "undefined") {
      nodes.forEach((n) => n.setAttribute("data-visible", "true"));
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
      { threshold: 0.12, rootMargin: "0px 0px -36px 0px" },
    );
    nodes.forEach((n) => observer.observe(n));

    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!phoneRef.current || window.innerWidth < 960) return;
        const rect = phoneRef.current.getBoundingClientRect();
        const vh = window.innerHeight || 900;
        const offset = (rect.top + rect.height / 2 - vh / 2) / vh;
        const py = clamp(offset * 34, -26, 26);
        phoneRef.current.style.transform = `translate3d(0, ${py.toFixed(1)}px, 0)`;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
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

  const cmdEntries = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    const scrollTo = (id: string) => {
      document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
    };
    const items = [
      { key: "sign-in", label: "Sign in to Legend Labs", tag: "Auth", run: () => router.push("/sign-in") },
      { key: "workspace", label: "Open workspace (/overview)", tag: "App", run: () => router.push("/overview") },
      { key: "sec-system", label: "Jump to System Topology", tag: "Section", run: () => scrollTo("system") },
      { key: "sec-play", label: "Jump to Interactive Playground", tag: "Section", run: () => scrollTo("playground") },
      { key: "sec-sso", label: "Jump to Console SSO Proof", tag: "Section", run: () => scrollTo("sso") },
      { key: "sec-vercel", label: "Jump to Vercel Deploy Sync", tag: "Section", run: () => scrollTo("vercel-sync") },
      { key: "sec-track", label: "Jump to track.js Analytics & Mobile", tag: "Section", run: () => scrollTo("telemetry") },
      { key: "role-owner", label: "Playground: Preview as Owner", tag: "Role", run: () => { setDemoRole("Owner"); scrollTo("playground"); } },
      { key: "role-dev", label: "Playground: Preview as Developer", tag: "Role", run: () => { setDemoRole("Developer"); scrollTo("playground"); } },
      {
        key: "theme",
        label: `Switch to ${mode === "dark" ? "Light" : "Dark"} mode`,
        tag: "Theme",
        run: () => setTheme(mode === "dark" ? "light" : "dark"),
      },
    ];
    return q ? items.filter((i) => `${i.label} ${i.tag}`.toLowerCase().includes(q)) : items;
  }, [cmdQuery, mode, reducedMotion, router]);

  return (
    <div ref={pageRef} className={styles.page}>
      <div className={styles.gridCanvas} aria-hidden="true" />

      {/* Sticky Frosted Header */}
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
            <button
              type="button"
              className={styles.headerCmd}
              onClick={() => {
                setCmdQuery("");
                setCmdOpen(true);
              }}
              aria-label="Open quick jump (Ctrl+K)"
            >
              <span>Quick jump</span>
              <kbd className={styles.miniKbd}>⌘K</kbd>
            </button>
            <ThemeToggle />
            <Link href="/sign-in" className={styles.signInBtn}>
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        {/* ACT 1 (Direction A): Hero + Live Animated SVG System Blueprint */}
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
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => {
                    setCmdQuery("");
                    setCmdOpen(true);
                  }}
                >
                  Try Quick Jump <kbd className={styles.miniKbd}>⌘K</kbd>
                </button>
              </div>
            </div>

            <div className={styles.enter4}>
              <SystemTopology />
            </div>
          </div>
        </section>

        {/* ACT 2 (Direction B): Tactile Interactive Workspace Playground */}
        <section id="playground" className={styles.band} data-reveal>
          <div className={styles.bandHead}>
            <p className={styles.kicker}>Interactive Preview</p>
            <h2 className={styles.bandTitle}>Feel how roles, 2FA, and the sidebar respond.</h2>
            <p className={styles.bandLead}>
              Switch roles, toggle two-step verification, collapse the sidebar from the logo, or
              mint a console handoff right here—matching the real Legend Labs shell.
            </p>
          </div>
          <InteractivePlayground
            role={demoRole}
            onRoleChange={setDemoRole}
            onOpenCmd={() => {
              setCmdQuery("");
              setCmdOpen(true);
            }}
          />
        </section>

        {/* ACT 3 (Direction C): Editorial Scrollytelling Proof — Real Artifacts + Real Screenshots */}
        <section id="sso" className={styles.chapterSection} data-reveal>
          <div className={styles.chapterGrid}>
            <div className={styles.chapterLeft}>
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

            <div className={styles.chapterRight}>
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
        <section id="vercel-sync" className={styles.chapterSection} data-reveal>
          <div className={`${styles.chapterGrid} ${styles.chapterReverse}`}>
            <div className={styles.chapterLeft}>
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

            <div className={styles.chapterRight}>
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

        {/* Chapter 03: Cookie-Free track.js Analytics + Mobile Parallax */}
        <section id="telemetry" className={styles.chapterSection} data-reveal>
          <div className={styles.chapterGrid}>
            <div className={styles.chapterLeft}>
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

            <div className={styles.telemetryVisuals}>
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

        {/* Closing Sign-In Gate */}
        <section className={styles.closingCard} data-reveal>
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

      {/* Instant Working ⌘K Command Palette (zero animation on keyboard action) */}
      {cmdOpen ? (
        <div
          className={styles.cmdBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Quick jump"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCmdOpen(false);
          }}
        >
          <div className={styles.cmdDialog}>
            <input
              type="text"
              className={styles.cmdInput}
              placeholder="Jump to a section, switch role, or sign in…"
              value={cmdQuery}
              onChange={(e) => setCmdQuery(e.target.value)}
              autoFocus
            />
            <div className={styles.cmdList}>
              {cmdEntries.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  className={styles.cmdItem}
                  onClick={() => {
                    setCmdOpen(false);
                    entry.run();
                  }}
                >
                  <span>{entry.label}</span>
                  <span className={styles.miniKbd}>{entry.tag}</span>
                </button>
              ))}
              {cmdEntries.length === 0 ? (
                <div className={styles.cmdEmpty}>No matching actions.</div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
