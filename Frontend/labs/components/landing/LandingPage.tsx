"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LabsMark } from "@/components/console/LabsMark";
import { ThemeToggle } from "@/components/console/ThemeToggle";
import { DEFAULT_THEME, currentTheme, onThemeChange } from "@/lib/theme";
import styles from "./LandingPage.module.css";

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
  const [consoleView, setConsoleView] = useState<"project" | "console">("project");
  const pageRef = useRef<HTMLDivElement | null>(null);
  const mode = useSyncExternalStore(onThemeChange, currentTheme, () => DEFAULT_THEME);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);

  const suffix = mode === "light" ? "light" : "dark";

  // Subtle one-time scroll reveals (opacity + 12px rise, zero bounce)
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
      { threshold: 0.12, rootMargin: "0px 0px -32px 0px" },
    );

    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [reducedMotion]);

  return (
    <div ref={pageRef} className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true">
              <LabsMark size={13} />
            </span>
            <span className={styles.brandName}>Legend Labs</span>
          </Link>

          <div className={styles.headerActions}>
            <ThemeToggle />
            <Link href="/sign-in" className={styles.signInBtn}>
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        {/* Hero */}
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <p className={styles.kicker}>Internal team console</p>
            <h1 className={styles.title}>Projects, access, and product consoles in one place.</h1>
            <p className={styles.lead}>
              Legend Labs is where the team tracks staging and production environments, monitors
              site traffic and browser errors, reviews access requests, and opens each product&apos;s
              console without a second sign-in.
            </p>
            <div className={styles.actions}>
              <Link href="/sign-in" className={styles.primary}>
                Sign in to Legend Labs
              </Link>
              <Link href="/overview" className={styles.secondary}>
                Open workspace →
              </Link>
            </div>
          </div>

          <figure className={styles.heroShot}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/landing/labs-overview-${suffix}.webp`}
              alt="Legend Labs Overview showing team members, two-step status, access requests, and healthy environments"
              width={1360}
              height={840}
              className={styles.shotImg}
            />
            <figcaption className={styles.caption}>
              Legend Labs Overview — team access, pending approvals, environment health, and recent alerts.
            </figcaption>
          </figure>
        </section>

        {/* Section 1: Per-Project Console Handoff */}
        <section className={styles.section} data-reveal>
          <div className={styles.sectionHead}>
            <div className={styles.sectionText}>
              <p className={styles.kicker}>Single sign-on handoff</p>
              <h2 className={styles.heading}>Open every console straight from its project page.</h2>
              <p className={styles.body}>
                Direct login screens on product consoles are disabled. Sign in to Legend Labs once,
                open a project, and click <strong>Open console</strong> to hand off a single-use
                60-second session directly into SPSEMS Console.
              </p>
            </div>

            <div className={styles.segmented} role="tablist" aria-label="Switch screenshot">
              <button
                type="button"
                role="tab"
                aria-selected={consoleView === "project"}
                className={consoleView === "project" ? styles.segActive : styles.segBtn}
                onClick={() => setConsoleView("project")}
              >
                Project page
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={consoleView === "console"}
                className={consoleView === "console" ? styles.segActive : styles.segBtn}
                onClick={() => setConsoleView("console")}
              >
                SPSEMS Console
              </button>
            </div>
          </div>

          <figure className={styles.shotFrame}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={`${consoleView}-${suffix}`}
              src={
                consoleView === "project"
                  ? `/landing/labs-project-${suffix}.webp`
                  : `/landing/console-overview-${suffix}.webp`
              }
              alt={
                consoleView === "project"
                  ? "SPSEMS project page in Legend Labs with the Open console button, stage selector, team roster, and deployment details"
                  : "SPSEMS Operations Console opened via Legend Labs handoff, showing open support requests, institutions, setup codes, and audit activity"
              }
              width={1360}
              height={840}
              loading="lazy"
              className={`${styles.shotImg} ${styles.shotFade}`}
            />
            <figcaption className={styles.caption}>
              {consoleView === "project"
                ? "Project detail — manage stage, team reach, console URL, hosting connections, and one-click console launch."
                : "SPSEMS Console — university institutions, setup codes, and support queue entered directly from Labs."}
            </figcaption>
          </figure>
        </section>

        {/* Section 2: Analytics & Telemetry */}
        <section className={styles.section} data-reveal>
          <div className={styles.sectionText}>
            <p className={styles.kicker}>Built-in site tracking</p>
            <h2 className={styles.heading}>Traffic, browser errors, deploys, and uptime.</h2>
            <p className={styles.body}>
              Drop a 1.3 KB cookie-free script onto any product site to record daily page views,
              unique visitors, top pages, and uncaught JavaScript errors alongside Vercel deploy
              history and automated 5-minute uptime probes.
            </p>
          </div>

          <figure className={styles.shotFrame}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/landing/labs-analytics-${suffix}.webp`}
              alt="Legend Labs project analytics showing 30-day traffic charts, browser errors, deploy counts, and response times"
              width={1360}
              height={840}
              loading="lazy"
              className={styles.shotImg}
            />
            <figcaption className={styles.caption}>
              Project Analytics — 7, 30, and 90-day views with daily salted visitor hashes and zero stored IP addresses.
            </figcaption>
          </figure>
        </section>

        {/* Section 3: Mobile & Governance */}
        <section className={styles.splitSection} data-reveal>
          <div className={styles.mobileCol}>
            <figure className={styles.phoneFrame}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/landing/labs-mobile-${suffix}.webp`}
                alt="Legend Labs on mobile with compact header, summary cards, and floating bottom navigation dock"
                width={390}
                height={844}
                loading="lazy"
                className={styles.phoneImg}
              />
            </figure>
          </div>

          <div className={styles.detailsCol}>
            <p className={styles.kicker}>Built for daily operations</p>
            <h2 className={styles.heading}>The same workspace on desktop, tablet, and phone.</h2>
            <p className={styles.body}>
              Approve an access request from your phone, jump between screens with{" "}
              <kbd className={styles.kbd}>⌘K</kbd>, or collapse the sidebar from the logo when you
              need room for tables and charts.
            </p>

            <dl className={styles.specList}>
              <div className={styles.specItem}>
                <dt>Role-filtered navigation</dt>
                <dd>
                  Owners, admins, and developers only see the sections they can use, with live
                  badges on tasks and access requests that need action.
                </dd>
              </div>
              <div className={styles.specItem}>
                <dt>Two-step production protection</dt>
                <dd>
                  Production access stays locked until authenticator-app verification is enabled,
                  and every product console session inherits verified status.
                </dd>
              </div>
              <div className={styles.specItem}>
                <dt>Append-only audit log</dt>
                <dd>
                  Sign-ins, role updates, invites, and setup codes are recorded automatically in
                  Postgres with database triggers preventing edits or deletes.
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Closing Sign-In Band */}
        <section className={styles.closing} data-reveal>
          <div>
            <h2 className={styles.closingTitle}>Sign in with your team account.</h2>
            <p className={styles.closingSub}>
              Access is restricted to Legend Labs members. Need a seat? Sign in and request access
              for an owner to approve.
            </p>
          </div>
          <Link href="/sign-in" className={styles.primary}>
            Sign in to Legend Labs
          </Link>
        </section>
      </main>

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
