"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LabsMark } from "@/components/console/LabsMark";
import { ThemeToggle } from "@/components/console/ThemeToggle";
import {
  DEFAULT_FONT,
  DEFAULT_PALETTE,
  DEFAULT_THEME,
  HEADING_FONTS,
  PALETTES,
  currentHeadingFont,
  currentPalette,
  currentTheme,
  onThemeChange,
  setHeadingFont,
  setPalette,
} from "@/lib/theme";
import styles from "./LandingPage.module.css";

type StageTab = "overview" | "handoff" | "analytics" | "environments";

const STAGE_TABS: { id: StageTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "handoff", label: "Console SSO" },
  { id: "analytics", label: "Analytics" },
  { id: "environments", label: "Environments" },
];

const TRAFFIC_BARS = [42, 58, 51, 74, 68, 86, 79, 94, 88, 72, 91, 98];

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

function CountUp({
  target,
  decimals = 0,
  suffix = "",
  prefix = "",
  active,
  reduced,
}: {
  target: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  active: boolean;
  reduced: boolean;
}) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (reduced || !active) return;
    let frame = 0;
    const duration = 900;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Strong ease-out quart for crisp arrival
      const eased = 1 - Math.pow(1 - t, 4);
      setValue(target * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
      else setValue(target);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, reduced, target]);

  const shown = reduced ? target : value;
  return (
    <>
      {prefix}
      {shown.toFixed(decimals)}
      {suffix}
    </>
  );
}

export function LandingPage() {
  const [activeTab, setActiveTab] = useState<StageTab>("overview");
  const [metricsVisible, setMetricsVisible] = useState(false);
  const metricsRef = useRef<HTMLElement | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);

  const mode = useSyncExternalStore(onThemeChange, currentTheme, () => DEFAULT_THEME);
  const palette = useSyncExternalStore(onThemeChange, currentPalette, () => DEFAULT_PALETTE);
  const font = useSyncExternalStore(onThemeChange, currentHeadingFont, () => DEFAULT_FONT);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);

  // Scroll-triggered reveals using IntersectionObserver
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (reducedMotion || typeof IntersectionObserver === "undefined") {
      targets.forEach((el) => el.setAttribute("data-visible", "true"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute("data-visible", "true");
            if (entry.target === metricsRef.current) setMetricsVisible(true);
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.14, rootMargin: "0px 0px -40px 0px" },
    );

    targets.forEach((el) => observer.observe(el));
    if (metricsRef.current) observer.observe(metricsRef.current);
    return () => observer.disconnect();
  }, [reducedMotion]);

  return (
    <div ref={pageRef} className={styles.page}>
      <div className={styles.ambient} aria-hidden="true">
        <div className={styles.orbPrimary} />
        <div className={styles.orbSecondary} />
        <div className={styles.gridOverlay} />
      </div>

      {/* Floating frosted-glass Apple header */}
      <header className={styles.headerWrap}>
        <nav className={styles.header} aria-label="Primary">
          <Link href="/" className={styles.brand}>
            <span className={styles.brandTile} aria-hidden="true">
              <LabsMark size={13} />
            </span>
            <span className={styles.brandWordmark}>LEGEND LABS</span>
          </Link>

          <div className={styles.navLinks}>
            <a href="#workspace">Workspace</a>
            <a href="#handoff">Console SSO</a>
            <a href="#telemetry">Telemetry</a>
            <a href="#security">Security</a>
          </div>

          <div className={styles.headerActions}>
            <ThemeToggle />
            <Link href="/sign-in" className={styles.ghostBtn}>
              Sign in
            </Link>
            <Link href="/overview" className={styles.primaryBtn}>
              Open workspace
            </Link>
          </div>
        </nav>
      </header>

      <main className={styles.main}>
        {/* Hero */}
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <div className={`${styles.eyebrow} ${styles.enter1}`}>
              <span className={styles.liveDot} aria-hidden="true" />
              <span>Legend Labs · Product Operations Hub</span>
            </div>

            <h1 className={`${styles.headline} ${styles.enter2}`}>
              One calm command deck for <em>every product console.</em>
            </h1>

            <p className={`${styles.subhead} ${styles.enter3}`}>
              Govern engineering teams, monitor staging and production health, track live analytics,
              and launch SPSEMS Console or any product workspace through single-use handoff — with
              zero duplicate logins.
            </p>

            <div className={`${styles.ctaRow} ${styles.enter4}`}>
              <Link href="/sign-in" className={styles.heroPrimary}>
                Sign in to Legend Labs
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="m13 6 6 6-6 6" />
                </svg>
              </Link>
              <Link href="/overview" className={styles.heroSecondary}>
                Open workspace
              </Link>
            </div>

            {/* Live palette preview */}
            <div className={`${styles.paletteBar} ${styles.enter5}`} role="group" aria-label="Try theme accent">
              <span className={styles.paletteLabel}>Try palette</span>
              <div className={styles.swatches}>
                {PALETTES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`${styles.swatch} ${palette === p.id ? styles.swatchActive : ""}`}
                    onClick={() => setPalette(p.id)}
                    aria-label={`${p.label} theme`}
                    aria-pressed={palette === p.id}
                    title={p.label}
                  >
                    <span className={styles.swatchDot} style={{ background: mode === "dark" ? p.dark : p.light }} />
                  </button>
                ))}
              </div>
              <span className={styles.paletteActiveName}>
                {PALETTES.find((p) => p.id === palette)?.label}
              </span>
            </div>
          </div>

          {/* Interactive Desktop + Floating Phone Stage */}
          <div id="workspace" className={`${styles.stageWrap} ${styles.enter5}`}>
            <div className={styles.stageTabs} role="tablist" aria-label="Workspace preview">
              {STAGE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  className={`${styles.stageTab} ${activeTab === tab.id ? styles.stageTabActive : ""}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className={styles.deviceRig}>
              {/* Desktop inset workspace sheet */}
              <div className={styles.desktopFrame}>
                <div className={styles.windowChrome}>
                  <div className={styles.trafficLights} aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className={styles.addressPill}>legend-labs.vercel.app/{activeTab === "handoff" ? "projects/spsems" : activeTab}</div>
                  <span className={styles.kbdHint}>⌘K</span>
                </div>

                <div className={styles.windowBody}>
                  <aside className={styles.miniSidebar} aria-hidden="true">
                    <div className={styles.miniBrand}>
                      <span className={styles.miniSquircle}>
                        <LabsMark size={9} />
                      </span>
                      <span>Legend Labs</span>
                    </div>
                    <div className={styles.miniGroup}>Workspace</div>
                    <div className={`${styles.miniItem} ${activeTab === "overview" ? styles.miniItemActive : ""}`}>Overview</div>
                    <div className={`${styles.miniItem} ${activeTab === "handoff" ? styles.miniItemActive : ""}`}>Projects</div>
                    <div className={`${styles.miniItem} ${activeTab === "analytics" ? styles.miniItemActive : ""}`}>Analytics</div>
                    <div className={styles.miniGroup}>Infrastructure</div>
                    <div className={`${styles.miniItem} ${activeTab === "environments" ? styles.miniItemActive : ""}`}>Environments</div>
                    <div className={styles.miniGroup}>Governance</div>
                    <div className={styles.miniItem}>
                      Access requests <span className={styles.miniBadge}>2</span>
                    </div>
                    <div className={styles.miniItem}>Audit log</div>
                    <div className={styles.miniSwitch}>
                      <span className={styles.miniSwitchDot} />
                      SPSEMS Console ↗
                    </div>
                  </aside>

                  <div key={activeTab} className={styles.stageSheet}>
                    {activeTab === "overview" ? (
                      <div className={styles.stagePane}>
                        <div className={styles.paneHeader}>
                          <div>
                            <div className={styles.paneTitle}>Overview</div>
                            <div className={styles.paneSub}>Who can reach what, and what needs an owner today.</div>
                          </div>
                          <span className={styles.statusPillOk}>All environments healthy</span>
                        </div>
                        <div className={styles.miniMetrics}>
                          <div className={styles.miniMetric}>
                            <span>Team members</span>
                            <strong>14</strong>
                            <small>2 owners · 4 admins · 8 devs</small>
                          </div>
                          <div className={styles.miniMetric}>
                            <span>Pending requests</span>
                            <strong>2</strong>
                            <small>Awaiting review</small>
                          </div>
                          <div className={styles.miniMetric}>
                            <span>2FA coverage</span>
                            <strong>100%</strong>
                            <small className={styles.okText}>Production unlocked</small>
                          </div>
                        </div>
                        <div className={styles.miniTable}>
                          <div className={styles.miniRow}>
                            <span><strong>SPSEMS Platform</strong> · Production</span>
                            <span className={styles.monoChip}>99.99% uptime</span>
                          </div>
                          <div className={styles.miniRow}>
                            <span><strong>SPSEMS Console</strong> · Operations SSO</span>
                            <span className={styles.accentChip}>Handoff ready</span>
                          </div>
                          <div className={styles.miniRow}>
                            <span><strong>Admission Portal</strong> · Staging</span>
                            <span className={styles.monoChip}>Deployed 14m ago</span>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {activeTab === "handoff" ? (
                      <div className={styles.stagePane}>
                        <div className={styles.paneHeader}>
                          <div>
                            <div className={styles.paneTitle}>Single Sign-On Console Handoff</div>
                            <div className={styles.paneSub}>Every product console is launched directly from Legend Labs.</div>
                          </div>
                          <span className={styles.accentChip}>Zero console logins</span>
                        </div>
                        <div className={styles.handoffFlow}>
                          <div className={styles.handoffNode}>
                            <span className={styles.nodeTag}>Origin</span>
                            <strong>Legend Labs</strong>
                            <small>TOTP 2FA verified session</small>
                          </div>
                          <div className={styles.handoffBridge} aria-hidden="true">
                            <span className={styles.bridgeLine} />
                            <span className={styles.bridgeBadge}>SHA-256 · 60s</span>
                            <span className={styles.bridgeLine} />
                          </div>
                          <div className={styles.handoffNode}>
                            <span className={styles.nodeTag}>Target</span>
                            <strong>SPSEMS Console</strong>
                            <small>Scoped httpOnly session</small>
                          </div>
                        </div>
                        <div className={styles.miniTable}>
                          <div className={styles.miniRow}>
                            <span>Fragment-only token transport</span>
                            <span className={styles.okText}>Never logged</span>
                          </div>
                          <div className={styles.miniRow}>
                            <span>Atomic single-use redemption</span>
                            <span className={styles.okText}>Enforced</span>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {activeTab === "analytics" ? (
                      <div className={styles.stagePane}>
                        <div className={styles.paneHeader}>
                          <div>
                            <div className={styles.paneTitle}>Live Project Analytics</div>
                            <div className={styles.paneSub}>First-party page views, error telemetry, and response health.</div>
                          </div>
                          <span className={styles.monoChip}>Last 7 days</span>
                        </div>
                        <div className={styles.miniMetrics}>
                          <div className={styles.miniMetric}>
                            <span>Page views</span>
                            <strong>48,920</strong>
                            <small className={styles.okText}>+18.4% vs prior</small>
                          </div>
                          <div className={styles.miniMetric}>
                            <span>Error-free rate</span>
                            <strong>99.94%</strong>
                            <small>2 warnings</small>
                          </div>
                          <div className={styles.miniMetric}>
                            <span>p95 response</span>
                            <strong>142ms</strong>
                            <small>Dublin · dub1</small>
                          </div>
                        </div>
                        <div className={styles.barChart} aria-hidden="true">
                          {TRAFFIC_BARS.map((height, idx) => (
                            <span
                              key={idx}
                              className={styles.bar}
                              style={{
                                height: `${height}%`,
                                animationDelay: `${idx * 35}ms`,
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {activeTab === "environments" ? (
                      <div className={styles.stagePane}>
                        <div className={styles.paneHeader}>
                          <div>
                            <div className={styles.paneTitle}>Environments & Uptime</div>
                            <div className={styles.paneSub}>Automated 5-minute probes across every deployment target.</div>
                          </div>
                          <span className={styles.statusPillOk}>4 / 4 healthy</span>
                        </div>
                        <div className={styles.miniTable}>
                          <div className={styles.miniRow}>
                            <span><strong>SPSEMS Production</strong> · dub1</span>
                            <span className={styles.okText}>● 200 OK · 98ms</span>
                          </div>
                          <div className={styles.miniRow}>
                            <span><strong>SPSEMS Console</strong> · dub1</span>
                            <span className={styles.okText}>● 200 OK · 112ms</span>
                          </div>
                          <div className={styles.miniRow}>
                            <span><strong>SPSEMS Staging</strong> · dub1</span>
                            <span className={styles.okText}>● 200 OK · 134ms</span>
                          </div>
                          <div className={styles.miniRow}>
                            <span><strong>Core API Gateway</strong> · Django + Supabase</span>
                            <span className={styles.okText}>● 200 OK · 64ms</span>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Floating Apple Liquid-Glass Phone Mockup */}
              <div className={styles.phoneFrame} aria-hidden="true">
                <div className={styles.phoneNotch} />
                <div className={styles.phoneTopbar}>
                  <span className={styles.miniSquircle}>
                    <LabsMark size={9} />
                  </span>
                  <span className={styles.phoneTitle}>Legend Labs</span>
                  <span className={styles.phoneAvatar}>AL</span>
                </div>
                <div className={styles.phoneBody}>
                  <div className={styles.phoneCard}>
                    <span className={styles.phoneLabel}>Active consoles</span>
                    <strong>SPSEMS Console</strong>
                    <span className={styles.phoneBadge}>Tap to launch via SSO</span>
                  </div>
                  <div className={styles.phoneRow}>
                    <div>
                      <span className={styles.phoneLabel}>Uptime</span>
                      <strong>99.98%</strong>
                    </div>
                    <div>
                      <span className={styles.phoneLabel}>Tasks</span>
                      <strong>3 open</strong>
                    </div>
                  </div>
                  <div className={styles.phoneAlert}>
                    <span className={styles.okDot} />
                    <span>All production probes passing</span>
                  </div>
                </div>
                <div className={styles.phoneDock}>
                  <span className={styles.dockItemActive}>Home</span>
                  <span>Projects</span>
                  <span className={styles.dockPlus}>+</span>
                  <span>Tasks</span>
                  <span>Team</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Animated KPI Strip */}
        <section ref={metricsRef} className={styles.kpiStrip} data-reveal aria-label="Platform highlights">
          <div className={styles.kpiCard}>
            <span className={styles.kpiValue}>
              <CountUp target={99.98} decimals={2} suffix="%" active={metricsVisible} reduced={reducedMotion} />
            </span>
            <span className={styles.kpiLabel}>Verified environment uptime across automated probes</span>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiValue}>
              <CountUp target={60} suffix="s" active={metricsVisible} reduced={reducedMotion} />
            </span>
            <span className={styles.kpiLabel}>One-time SHA-256 handoff window into product consoles</span>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiValue}>
              <CountUp target={6} active={metricsVisible} reduced={reducedMotion} />
            </span>
            <span className={styles.kpiLabel}>Adaptive light & dark themes with locked status semantics</span>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiValue}>
              <CountUp target={100} suffix="%" active={metricsVisible} reduced={reducedMotion} />
            </span>
            <span className={styles.kpiLabel}>Append-only audit trail for every sign-in and role change</span>
          </div>
        </section>

        {/* Bento Pillars */}
        <section id="handoff" className={styles.bentoSection}>
          <div className={styles.sectionHeader} data-reveal>
            <span className={styles.sectionEyebrow}>Architecture</span>
            <h2>Everything behind the products, unified.</h2>
            <p>
              Legend Labs is the single source of truth for team identity, environments, and product
              consoles. Sign in once here and move seamlessly wherever your role grants access.
            </p>
          </div>

          <div className={styles.bentoGrid}>
            <article className={`${styles.bentoCard} ${styles.bentoWide}`} data-reveal>
              <span className={styles.cardTag}>Console SSO</span>
              <h3>No more separate console logins</h3>
              <p>
                Direct login screens on product consoles like SPSEMS Console are retired. Every
                console session is minted from Legend Labs using a 256-bit single-use handoff code
                carried only in the URL fragment — never touching a server log.
              </p>
              <div className={styles.pillRow}>
                <span>httpOnly __Host- cookies</span>
                <span>SameSite=Strict</span>
                <span>TOTP 2FA carry-over</span>
                <span>30-min idle lock</span>
              </div>
            </article>

            <article id="telemetry" className={styles.bentoCard} data-reveal>
              <span className={styles.cardTag}>Telemetry</span>
              <h3>Built-in analytics & uptime</h3>
              <p>
                Track live page views, runtime errors, and automated 5-minute health checks per
                project without bolting on third-party scripts or leaking user data.
              </p>
            </article>

            <article id="security" className={styles.bentoCard} data-reveal>
              <span className={styles.cardTag}>Governance</span>
              <h3>Role-filtered down to the sidebar</h3>
              <p>
                Owners, admins, and developers see only what their role permits. Production access
                is gated behind two-step authentication, and every approval is immutably logged.
              </p>
            </article>

            <article className={`${styles.bentoCard} ${styles.bentoWide}`} data-reveal>
              <span className={styles.cardTag}>Adaptive Craft</span>
              <h3>Warm Editorial Ledger meets Apple Glass</h3>
              <p>
                Fluid responsive shell from a floating liquid-glass phone dock to an automatic
                tablet rail and desktop workspace sheet — with instant ⌘K navigation and three
                heading typefaces you can switch right now.
              </p>
              <div className={styles.fontRow} role="group" aria-label="Try heading font">
                {HEADING_FONTS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`${styles.fontPill} ${font === f.id ? styles.fontPillActive : ""}`}
                    onClick={() => setHeadingFont(f.id)}
                    aria-pressed={font === f.id}
                  >
                    <strong>{f.label}</strong>
                    <span>{f.note}</span>
                  </button>
                ))}
              </div>
            </article>
          </div>
        </section>

        {/* Closing CTA */}
        <section className={styles.ctaBanner} data-reveal>
          <div>
            <h2>Ready to enter the workspace?</h2>
            <p>
              Sign in with your Legend Labs account to manage projects, monitor environments, and
              open SPSEMS Console with one click.
            </p>
          </div>
          <div className={styles.ctaBannerActions}>
            <Link href="/sign-in" className={styles.heroPrimary}>
              Sign in to Legend Labs
            </Link>
            <Link href="/overview" className={styles.heroSecondary}>
              Go to Overview
            </Link>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerBrand}>
            <span className={styles.miniSquircle}>
              <LabsMark size={9} />
            </span>
            <span>Legend Labs · Built for ambitious builders.</span>
          </div>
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
