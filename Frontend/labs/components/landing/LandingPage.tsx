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
  { id: "handoff", label: "Project → Console" },
  { id: "analytics", label: "Analytics" },
  { id: "environments", label: "Environments" },
];

type StoryChapter = {
  num: string;
  tag: string;
  title: string;
  body: string;
  caption: string;
  mediaKind: "image" | "video";
  src: string;
  poster?: string;
  alt: string;
  bullets: string[];
};

const STORY_CHAPTERS: StoryChapter[] = [
  {
    num: "01",
    tag: "Architecture",
    title: "Every product starts in one quiet room.",
    body: "Before anyone opens a production console, Legend Labs holds the complete map: repositories, staging and production URLs, team roles, and two-step sign-in posture.",
    caption: "Legend Labs · Unified Engineering Registry",
    mediaKind: "image",
    src: "/landing/scene-architecture.jpg",
    alt: "Minimalist dark basalt and frosted glass atrium illuminated by warm architectural light",
    bullets: ["Role-filtered navigation", "TOTP production gates", "Immutable audit log"],
  },
  {
    num: "02",
    tag: "Per-Project SSO",
    title: "Open each console straight from its project.",
    body: "Direct login pages on product consoles are retired. Open any project inside Legend Labs and click Open console to mint a single-use 256-bit handoff session that expires in 60 seconds.",
    caption: "SHA-256 Fragment Handoff · Zero Duplicate Passwords",
    mediaKind: "video",
    src: "/landing/reel-optics.mp4",
    poster: "/landing/scene-optics.jpg",
    alt: "Abstract dark liquid glass motion representing encrypted console handoff",
    bullets: ["Launched per project", "60-second one-time code", "2FA status carried over"],
  },
  {
    num: "03",
    tag: "Live Telemetry",
    title: "Traffic, errors, and uptime without bloat.",
    body: "A 1.3 KB cookie-free script tracks page views and browser errors across every environment while 5-minute probes watch response latency and alert owners automatically.",
    caption: "First-Party track.js · 90-Day Privacy-Safe Retention",
    mediaKind: "image",
    src: "/landing/scene-workspace.jpg",
    alt: "Minimalist travertine and walnut engineering workspace bathed in natural architectural light",
    bullets: ["No cookies or stored IPs", "Uncaught JS error capture", "5-minute uptime checks"],
  },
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
  const [activeChapter, setActiveChapter] = useState(0);
  const [metricsVisible, setMetricsVisible] = useState(false);

  const pageRef = useRef<HTMLDivElement | null>(null);
  const heroMediaRef = useRef<HTMLDivElement | null>(null);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const storyVideoRef = useRef<HTMLVideoElement | null>(null);
  const metricsRef = useRef<HTMLElement | null>(null);
  const chapterRefs = useRef<(HTMLElement | null)[]>([]);

  const mode = useSyncExternalStore(onThemeChange, currentTheme, () => DEFAULT_THEME);
  const palette = useSyncExternalStore(onThemeChange, currentPalette, () => DEFAULT_PALETTE);
  const font = useSyncExternalStore(onThemeChange, currentHeadingFont, () => DEFAULT_FONT);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);

  // Pause ambient videos when user prefers reduced motion
  useEffect(() => {
    const videos = [heroVideoRef.current, storyVideoRef.current].filter(Boolean) as HTMLVideoElement[];
    for (const v of videos) {
      if (reducedMotion) {
        v.pause();
      } else {
        v.play().catch(() => {});
      }
    }
  }, [reducedMotion, activeChapter]);

  // Subtle GPU-composited scroll parallax on the hero cinema frame
  useEffect(() => {
    const el = heroMediaRef.current;
    if (!el || reducedMotion) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = Math.min(window.scrollY, 900);
      const progress = y / 900;
      const scale = 1 + progress * 0.08;
      const ty = progress * 44;
      el.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reducedMotion]);

  // Observe story chapters as user scrolls through the sticky cinema reel
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const nodes = chapterRefs.current.filter(Boolean) as HTMLElement[];
    if (!nodes.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-chapter"));
            if (!Number.isNaN(idx)) setActiveChapter(idx);
          }
        }
      },
      { rootMargin: "-35% 0px -45% 0px", threshold: 0.05 },
    );

    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);

  // Scroll-triggered reveals for sections below the fold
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

  function jumpToChapter(index: number) {
    setActiveChapter(index);
    chapterRefs.current[index]?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "center",
    });
  }

  return (
    <div ref={pageRef} className={styles.page}>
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
            <a href="#story">Overview</a>
            <a href="#workspace">Workspace</a>
            <a href="#telemetry">Telemetry</a>
            <a href="#security">Security</a>
          </div>

          <div className={styles.headerActions}>
            <ThemeToggle />
            <Link href="/sign-in" className={styles.primaryBtn}>
              Sign in
            </Link>
          </div>
        </nav>
      </header>

      {/* Act 1: Full-Bleed Architectural Cinema Hero — First Point of Contact */}
      <section className={styles.cinemaHero} aria-label="Legend Labs introduction">
        <div className={styles.cinemaBackdrop} aria-hidden="true">
          <div ref={heroMediaRef} className={styles.cinemaMediaLayer}>
            <video
              ref={heroVideoRef}
              className={styles.cinemaVideo}
              autoPlay={!reducedMotion}
              muted
              loop
              playsInline
              preload="metadata"
              poster="/landing/scene-architecture.jpg"
            >
              <source src="/landing/reel-architecture.mp4" type="video/mp4" />
            </video>
          </div>
          <div className={styles.cinemaScrim} />
        </div>

        <div className={styles.cinemaContent}>
          <div className={`${styles.cinemaEyebrow} ${styles.enter1}`}>
            <span className={styles.liveDot} aria-hidden="true" />
            <span>Legend Labs · Product Engineering & Operations</span>
          </div>

          <h1 className={`${styles.cinemaHeadline} ${styles.enter2}`}>
            One calm command deck for <em>every product console.</em>
          </h1>

          <p className={`${styles.cinemaSubhead} ${styles.enter3}`}>
            Govern teams, monitor live deployments and analytics, and open SPSEMS Console or any
            product workspace directly from its project page — with zero duplicate logins.
          </p>

          <div className={`${styles.ctaRow} ${styles.enter4}`}>
            <Link href="/sign-in" className={styles.heroPrimary}>
              Sign in to Legend Labs
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="m13 6 6 6-6 6" />
              </svg>
            </Link>
            <a href="#story" className={styles.cinemaSecondary}>
              Scroll to explore
            </a>
          </div>

          {/* Live palette switcher */}
          <div className={`${styles.cinemaPaletteBar} ${styles.enter5}`} role="group" aria-label="Try theme accent">
            <span className={styles.paletteLabel}>Palette</span>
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

        <a href="#story" className={styles.scrollCue} aria-label="Scroll to story">
          <span className={styles.scrollLine} aria-hidden="true" />
          <span>Scroll</span>
        </a>
      </section>

      <main className={styles.main}>
        {/* Act 2: Sticky Scroll-Driven Photo & Video Storyboard */}
        <section id="story" className={styles.storySection} aria-label="Platform walkthrough">
          <div className={styles.storyGrid}>
            {/* Scrolling Narrative Chapters */}
            <div className={styles.storySteps}>
              {STORY_CHAPTERS.map((chapter, idx) => (
                <article
                  key={chapter.num}
                  ref={(el) => {
                    chapterRefs.current[idx] = el;
                  }}
                  data-chapter={idx}
                  className={`${styles.storyStep} ${activeChapter === idx ? styles.storyStepActive : ""}`}
                  onClick={() => setActiveChapter(idx)}
                >
                  <div className={styles.stepMeta}>
                    <span className={styles.stepNum}>{chapter.num}</span>
                    <span className={styles.stepTag}>{chapter.tag}</span>
                  </div>
                  <h2>{chapter.title}</h2>
                  <p>{chapter.body}</p>
                  <ul className={styles.stepBullets}>
                    {chapter.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>

                  {/* Mobile inline visual frame (hidden on desktop where sticky frame is active) */}
                  <div className={styles.mobileMediaCard}>
                    {chapter.mediaKind === "video" ? (
                      <video
                        className={styles.storyMediaEl}
                        autoPlay={!reducedMotion}
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        poster={chapter.poster}
                      >
                        <source src={chapter.src} type="video/mp4" />
                      </video>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={chapter.src} alt={chapter.alt} className={styles.storyMediaEl} loading="lazy" />
                    )}
                    <span className={styles.mediaCaption}>{chapter.caption}</span>
                  </div>
                </article>
              ))}
            </div>

            {/* Sticky Desktop Visual Cinema Frame */}
            <div className={styles.storyStickyCol}>
              <div className={styles.storyViewport}>
                {STORY_CHAPTERS.map((chapter, idx) => (
                  <div
                    key={chapter.num}
                    className={`${styles.storySlide} ${activeChapter === idx ? styles.storySlideActive : ""}`}
                    aria-hidden={activeChapter !== idx}
                  >
                    {chapter.mediaKind === "video" ? (
                      <video
                        ref={idx === 1 ? storyVideoRef : undefined}
                        className={styles.storyMediaEl}
                        autoPlay={!reducedMotion}
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        poster={chapter.poster}
                      >
                        <source src={chapter.src} type="video/mp4" />
                      </video>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={chapter.src} alt={chapter.alt} className={styles.storyMediaEl} />
                    )}
                    <div className={styles.storySlideScrim} />
                    <div className={styles.storySlideFooter}>
                      <span className={styles.mediaCaption}>{chapter.caption}</span>
                    </div>
                  </div>
                ))}

                {/* Interactive chapter indicator pill */}
                <div className={styles.chapterRail} role="tablist" aria-label="Story chapters">
                  {STORY_CHAPTERS.map((chapter, idx) => (
                    <button
                      key={chapter.num}
                      type="button"
                      role="tab"
                      aria-selected={activeChapter === idx}
                      className={`${styles.chapterDot} ${activeChapter === idx ? styles.chapterDotActive : ""}`}
                      onClick={() => jumpToChapter(idx)}
                    >
                      <span>{chapter.num}</span>
                      <span>{chapter.tag}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Act 3: Interactive Live Workspace Preview (Desktop + Phone Mockup) */}
        <section id="workspace" className={styles.stageSection} data-reveal>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionEyebrow}>Inside Legend Labs</span>
            <h2>Built for calm, high-density operations.</h2>
            <p>
              Preview the actual workspace before signing in — responsive across desktop, tablet
              rail, and floating liquid-glass mobile dock.
            </p>
          </div>

          <div className={styles.stageWrap}>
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
              <div className={styles.desktopFrame}>
                <div className={styles.windowChrome}>
                  <div className={styles.trafficLights} aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className={styles.addressPill}>
                    legend-labs.vercel.app/{activeTab === "handoff" ? "projects/spsems" : activeTab}
                  </div>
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
                            <span><strong>SPSEMS</strong> · Live · Console connected</span>
                            <span className={styles.accentChip}>Open project →</span>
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
                            <div className={styles.paneTitle}>Projects / SPSEMS</div>
                            <div className={styles.paneSub}>Launch each project&apos;s dedicated console directly from its page.</div>
                          </div>
                          <span className={styles.accentChip}>Open console ↗</span>
                        </div>
                        <div className={styles.handoffFlow}>
                          <div className={styles.handoffNode}>
                            <span className={styles.nodeTag}>Project Page</span>
                            <strong>SPSEMS in Labs</strong>
                            <small>Click “Open console”</small>
                          </div>
                          <div className={styles.handoffBridge} aria-hidden="true">
                            <span className={styles.bridgeLine} />
                            <span className={styles.bridgeBadge}>SHA-256 · 60s</span>
                            <span className={styles.bridgeLine} />
                          </div>
                          <div className={styles.handoffNode}>
                            <span className={styles.nodeTag}>Product Console</span>
                            <strong>SPSEMS Console</strong>
                            <small>Signed in automatically</small>
                          </div>
                        </div>
                        <div className={styles.miniTable}>
                          <div className={styles.miniRow}>
                            <span>Direct console sign-in forms</span>
                            <span className={styles.okText}>Removed</span>
                          </div>
                          <div className={styles.miniRow}>
                            <span>Fragment-only one-time token</span>
                            <span className={styles.okText}>Never logged</span>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {activeTab === "analytics" ? (
                      <div className={styles.stagePane}>
                        <div className={styles.paneHeader}>
                          <div>
                            <div className={styles.paneTitle}>Live Project Analytics</div>
                            <div className={styles.paneSub}>Cookie-free page views, browser errors, and deploy history.</div>
                          </div>
                          <span className={styles.monoChip}>Last 30 days</span>
                        </div>
                        <div className={styles.miniMetrics}>
                          <div className={styles.miniMetric}>
                            <span>Page views</span>
                            <strong>48,920</strong>
                            <small className={styles.okText}>34% on phones</small>
                          </div>
                          <div className={styles.miniMetric}>
                            <span>Browser errors</span>
                            <strong>0</strong>
                            <small className={styles.okText}>None</small>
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
                              style={{ height: `${height}%`, animationDelay: `${idx * 35}ms` }}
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
                    <span className={styles.phoneLabel}>Project console</span>
                    <strong>SPSEMS Platform</strong>
                    <span className={styles.phoneBadge}>Open console via SSO ↗</span>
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
                  <span>Access</span>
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
            <span className={styles.kpiLabel}>One-time SHA-256 handoff window per project console</span>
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

        {/* Architecture & Telemetry Bento */}
        <section id="telemetry" className={styles.bentoSection}>
          <div className={styles.bentoGrid}>
            <article className={`${styles.bentoCard} ${styles.bentoWide}`} data-reveal>
              <span className={styles.cardTag}>Per-Project Console SSO</span>
              <h3>Every console lives under its own project</h3>
              <p>
                Direct login screens on product consoles are removed. Open any project in Legend
                Labs and launch its console from the project header — minting a scoped session
                through a 256-bit single-use URL fragment code.
              </p>
              <div className={styles.pillRow}>
                <span>httpOnly __Host- cookies</span>
                <span>SameSite=Strict</span>
                <span>TOTP 2FA carry-over</span>
                <span>30-min idle lock</span>
              </div>
            </article>

            <article className={styles.bentoCard} data-reveal>
              <span className={styles.cardTag}>Site Tracking</span>
              <h3>1.3 KB cookie-free analytics</h3>
              <p>
                Drop one defer script onto any product site to record daily unique visitors, top
                pages, referrers, and uncaught JS errors — with daily salted hashes and zero stored
                IPs.
              </p>
            </article>

            <article id="security" className={styles.bentoCard} data-reveal>
              <span className={styles.cardTag}>Governance</span>
              <h3>Role-filtered down to the sidebar</h3>
              <p>
                Owners, admins, and developers see only what their role permits. Production access
                stays gated behind two-step verification until enabled.
              </p>
            </article>

            <article className={`${styles.bentoCard} ${styles.bentoWide}`} data-reveal>
              <span className={styles.cardTag}>Typography & Craft</span>
              <h3>Switch heading fonts live</h3>
              <p>
                Warm Editorial Ledger meets Apple Glass — pick your preferred heading typeface and
                device theme here or anytime inside your profile.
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

        {/* Closing Sign-In Gateway CTA */}
        <section className={styles.ctaBanner} data-reveal>
          <div>
            <h2>Ready to sign in?</h2>
            <p>
              Continue to Legend Labs sign-in to manage projects, review analytics, and launch each
              product&apos;s console directly from its project page.
            </p>
          </div>
          <div className={styles.ctaBannerActions}>
            <Link href="/sign-in" className={styles.heroPrimary}>
              Continue to sign in
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="m13 6 6 6-6 6" />
              </svg>
            </Link>
            <Link href="/overview" className={styles.heroSecondary}>
              Already signed in? Open workspace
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
