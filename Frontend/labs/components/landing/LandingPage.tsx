"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LabsMark } from "@/components/console/LabsMark";
import { ThemeToggle } from "@/components/console/ThemeToggle";
import { DEFAULT_THEME, currentTheme, onThemeChange } from "@/lib/theme";
import styles from "./LandingPage.module.css";

type Chapter = {
  id: string;
  num: string;
  label: string;
  title: string;
  body: string;
  calloutTitle: string;
  calloutDetail: string;
  fileBase: string;
  alt: string;
};

const CHAPTERS: Chapter[] = [
  {
    id: "overview",
    num: "01",
    label: "Overview",
    title: "Every teammate, role, and environment in one view.",
    body: "Spot who is missing two-step verification, approve incoming access requests, and check environment health without jumping across dashboards.",
    calloutTitle: "Two-step production lock",
    calloutDetail: "Developers without TOTP stay scoped to staging automatically.",
    fileBase: "labs-overview",
    alt: "Legend Labs Overview showing team roster, two-step status, access requests, and environments",
  },
  {
    id: "project",
    num: "02",
    label: "Project page",
    title: "Every product console launches straight from its project.",
    body: "Direct login screens on product consoles are removed. Open any project in Legend Labs and click Open console to mint a single-use 60-second handoff session.",
    calloutTitle: "Open console · 60s SSO",
    calloutDetail: "256-bit fragment token — never touches a server log.",
    fileBase: "labs-project",
    alt: "SPSEMS project page in Legend Labs showing stage selector, team reach, and Open console button",
  },
  {
    id: "console",
    num: "03",
    label: "SPSEMS Console",
    title: "Step straight into operations with zero extra logins.",
    body: "Team leads and support land directly inside SPSEMS Console with their verified two-step session carried over—ready to issue setup codes and answer universities.",
    calloutTitle: "Shared design & security",
    calloutDetail: "Same httpOnly cookies, 30-minute idle lock, and audit log.",
    fileBase: "console-overview",
    alt: "SPSEMS Console Overview showing open support requests, institutions, active setup codes, and audit activity",
  },
  {
    id: "analytics",
    num: "04",
    label: "Analytics & Logs",
    title: "Traffic, browser errors, and Vercel build logs—built in.",
    body: "A 1.3 KB cookie-free script tracks daily visitors and uncaught JS errors while Legend Labs automatically syncs Vercel deployments and build logs by domain.",
    calloutTitle: "Automatic Vercel sync",
    calloutDetail: "Enter a domain once; deploys & build logs pull every 5 min.",
    fileBase: "labs-analytics",
    alt: "Legend Labs Analytics showing 30-day traffic charts, browser errors, deploy history, and response times",
  },
];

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
  const [activeIdx, setActiveIdx] = useState(0);
  const [trackProgress, setTrackProgress] = useState(0);

  const pageRef = useRef<HTMLDivElement | null>(null);
  const heroCardRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLElement | null>(null);
  const phoneRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const mode = useSyncExternalStore(onThemeChange, currentTheme, () => DEFAULT_THEME);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  const suffix = mode === "light" ? "light" : "dark";

  // Continuous GPU scroll choreography:
  // 1. Hero 3D perspective unfold (rotateX 9deg -> 0deg, scale 0.94 -> 1)
  // 2. Sticky 4-screen showcase scroll-scrubbed chapter switching + progress rail
  // 3. Mobile device gentle opposing parallax
  useEffect(() => {
    if (reducedMotion) return;
    let raf = 0;

    const update = () => {
      raf = 0;
      const vh = window.innerHeight || 900;
      const isDesktop = window.innerWidth >= 960;

      // 1. Hero 3D unfold over the first 440px of scroll
      if (heroCardRef.current) {
        const heroP = clamp(window.scrollY / 440, 0, 1);
        const eased = 1 - Math.pow(1 - heroP, 3);
        const rx = (1 - eased) * 8.5;
        const sc = 0.945 + eased * 0.055;
        const ty = (1 - eased) * 18;
        heroCardRef.current.style.transform = `perspective(1400px) translate3d(0, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      }

      // 2. Sticky 4-chapter product showcase scroll progress (desktop)
      if (trackRef.current && isDesktop) {
        const rect = trackRef.current.getBoundingClientRect();
        const scrollable = Math.max(1, rect.height - vh);
        const p = clamp(-rect.top / scrollable, 0, 1);
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${Math.max(0.06, p).toFixed(4)})`;
        }
        const nextIdx = Math.min(CHAPTERS.length - 1, Math.floor(p * CHAPTERS.length));
        setActiveIdx((prev) => (prev === nextIdx ? prev : nextIdx));
        setTrackProgress(p);
      }

      // 3. Subtle opposing parallax lift on the mobile mockup
      if (phoneRef.current && isDesktop) {
        const rect = phoneRef.current.getBoundingClientRect();
        const centerOffset = (rect.top + rect.height / 2 - vh / 2) / vh;
        const py = clamp(centerOffset * 42, -32, 32);
        phoneRef.current.style.transform = `translate3d(0, ${py.toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reducedMotion]);

  // One-time subtle scroll reveals for lower sections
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
      { threshold: 0.14, rootMargin: "0px 0px -40px 0px" },
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [reducedMotion]);

  function selectChapter(idx: number) {
    setActiveIdx(idx);
    if (trackRef.current && window.innerWidth >= 960 && !reducedMotion) {
      const rect = trackRef.current.getBoundingClientRect();
      const top = window.scrollY + rect.top;
      const scrollable = Math.max(1, rect.height - window.innerHeight);
      const targetP = (idx + 0.12) / CHAPTERS.length;
      window.scrollTo({ top: top + scrollable * targetP, behavior: "smooth" });
    }
  }

  const active = CHAPTERS[activeIdx]!;

  return (
    <div ref={pageRef} className={styles.page}>
      <div className={styles.ambientGlow} aria-hidden="true" />

      {/* Frosted glass sticky header */}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true">
              <LabsMark size={13} />
            </span>
            <span className={styles.brandName}>Legend Labs</span>
          </Link>

          <nav className={styles.nav} aria-label="Landing sections">
            <a href="#walkthrough">Walkthrough</a>
            <a href="#mobile">Mobile</a>
            <a href="#security">Security</a>
          </nav>

          <div className={styles.headerActions}>
            <ThemeToggle />
            <Link href="/sign-in" className={styles.signInBtn}>
              Sign in
            </Link>
          </div>
        </div>
      </header>

      {/* Act 1: Hero + 3D Scroll-Unfolding Real App Screenshot */}
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={`${styles.kicker} ${styles.enter1}`}>Legend Labs · Team Operations</p>
          <h1 className={`${styles.title} ${styles.enter2}`}>
            Projects, access, and product consoles in one calm workspace.
          </h1>
          <p className={`${styles.lead} ${styles.enter3}`}>
            Track staging and production environments, pull Vercel build logs automatically, monitor
            cookie-free site analytics, and open every product&apos;s console directly from its
            project page.
          </p>
          <div className={`${styles.actions} ${styles.enter4}`}>
            <Link href="/sign-in" className={styles.primary}>
              Sign in to Legend Labs
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="m13 6 6 6-6 6" />
              </svg>
            </Link>
            <a href="#walkthrough" className={styles.secondary}>
              Scroll through the app ↓
            </a>
          </div>
        </div>

        <div className={`${styles.heroStage} ${styles.enter5}`}>
          <div ref={heroCardRef} className={styles.heroUnfold}>
            <div className={styles.heroFrame}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/landing/labs-overview-${suffix}.webp`}
                alt="Legend Labs Overview showing team members, two-step verification, access requests, and healthy environments"
                width={1360}
                height={840}
                className={styles.shotImg}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Act 2: Sticky Scroll-Scrubbed 4-Screen Product Showcase */}
      <section id="walkthrough" ref={trackRef} className={styles.scrollTrack} aria-label="Product walkthrough">
        <div className={styles.stickyStage}>
          <div className={styles.stageTop}>
            <div className={styles.stageHeading}>
              <span className={styles.stepIndex}>
                {active.num} / 0{CHAPTERS.length}
              </span>
              <h2 key={active.id} className={styles.stageTitle}>
                {active.title}
              </h2>
              <p key={`${active.id}-body`} className={styles.stageBody}>
                {active.body}
              </p>
            </div>

            <div className={styles.chapterTabs} role="tablist" aria-label="App screens">
              {CHAPTERS.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={activeIdx === idx}
                  className={activeIdx === idx ? styles.chapterTabActive : styles.chapterTab}
                  onClick={() => selectChapter(idx)}
                >
                  <span className={styles.tabNum}>{c.num}</span>
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={styles.progressTrack} aria-hidden="true">
            <div
              ref={progressBarRef}
              className={styles.progressFill}
              style={reducedMotion ? { transform: `scaleX(${(activeIdx + 1) / CHAPTERS.length})` } : undefined}
            />
          </div>

          <div className={styles.cinemaViewport}>
            {CHAPTERS.map((c, idx) => {
              const isCurrent = activeIdx === idx;
              return (
                <div
                  key={c.id}
                  className={`${styles.cinemaSlide} ${isCurrent ? styles.cinemaSlideActive : ""}`}
                  aria-hidden={!isCurrent}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/landing/${c.fileBase}-${suffix}.webp`}
                    alt={c.alt}
                    width={1360}
                    height={840}
                    className={styles.cinemaImg}
                  />
                  <div
                    className={styles.glassCallout}
                    style={
                      !reducedMotion && isCurrent
                        ? { transform: `translate3d(0, ${((0.5 - (trackProgress * 4 - idx)) * 10).toFixed(1)}px, 0)` }
                        : undefined
                    }
                  >
                    <span className={styles.calloutBadge}>{c.num} · {c.label}</span>
                    <strong>{c.calloutTitle}</strong>
                    <span>{c.calloutDetail}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Act 3: Parallax Real Mobile App + Architecture Specs */}
      <section id="mobile" className={styles.mobileSection}>
        <div className={styles.mobileGrid}>
          <div className={styles.mobileVisualCol}>
            <div ref={phoneRef} className={styles.phoneParallax}>
              <div className={styles.phoneBezel}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/landing/labs-mobile-${suffix}.webp`}
                  alt="Legend Labs on mobile showing frosted topbar, live summary cards, and floating liquid-glass bottom dock"
                  width={390}
                  height={844}
                  loading="lazy"
                  className={styles.phoneImg}
                />
              </div>
            </div>
          </div>

          <div id="security" className={styles.mobileCopyCol} data-reveal>
            <p className={styles.kicker}>Responsive by default</p>
            <h2 className={styles.sectionHeading}>
              Fixed sidebar on desktop. Liquid-glass dock on your phone.
            </h2>
            <p className={styles.sectionBody}>
              Click the Legend Labs logo to collapse the desktop sidebar into a compact icon rail,
              jump anywhere with <kbd className={styles.kbd}>⌘K</kbd>, or approve access requests
              from your phone without pinching or zooming.
            </p>

            <div className={styles.featureCards}>
              <div className={styles.featureCard}>
                <h3>Per-project console handoff</h3>
                <p>
                  Product consoles have no public sign-in page. Open a project in Labs and step into
                  SPSEMS Console with a one-time 60-second code.
                </p>
              </div>
              <div className={styles.featureCard}>
                <h3>Automatic Vercel deploy logs</h3>
                <p>
                  Enter any project&apos;s domain and Legend Labs pulls finished deployments and
                  build logs directly from Vercel every 5 minutes.
                </p>
              </div>
              <div className={styles.featureCard}>
                <h3>Cookie-free site tracking</h3>
                <p>
                  One 1.3 KB script captures daily unique visitors, top pages, and uncaught browser
                  errors with zero cookies and zero stored IP addresses.
                </p>
              </div>
              <div className={styles.featureCard}>
                <h3>Append-only audit trail</h3>
                <p>
                  Every sign-in, role update, invite, and setup code is written to Postgres with
                  database triggers preventing edits or deletion.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Act 4: Closing Sign-In Panel */}
      <section className={styles.closingWrap} data-reveal>
        <div className={styles.closingCard}>
          <div>
            <p className={styles.kicker}>Ready to get to work</p>
            <h2 className={styles.closingTitle}>Sign in to Legend Labs.</h2>
            <p className={styles.closingSub}>
              Use your team account to manage projects, review analytics and deploy logs, and open
              each product&apos;s console.
            </p>
          </div>
          <div className={styles.closingActions}>
            <Link href="/sign-in" className={styles.primary}>
              Sign in
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="m13 6 6 6-6 6" />
              </svg>
            </Link>
            <Link href="/overview" className={styles.secondaryBtn}>
              Open workspace
            </Link>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span className={styles.footerBrand}>
            <LabsMark size={11} />
            <span>Legend Labs</span>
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
