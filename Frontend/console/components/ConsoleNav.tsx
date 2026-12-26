"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ComponentType, type MouseEvent, type ReactNode } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import { labsHref } from "@/lib/labs-url";
import { currentTheme, HEADING_FONTS, PALETTES, setHeadingFont, setPalette, setTheme } from "@/lib/theme";
import type { CurrentUser } from "@/lib/types";
import {
  ChatIcon,
  DocIcon,
  GridIcon,
  HomeIcon,
  KeyIcon,
  PlusIcon,
  SearchIcon,
  SignOutIcon,
  SwapIcon,
  TaskIcon,
  TeamIcon,
} from "./Icons";
import { Avatar } from "./profile/Avatar";
import { NotificationCenter } from "./notifications/NotificationCenter";
import { SpsemsMark } from "./SpsemsMark";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./ConsoleNav.module.css";

type NavItem = { href: string; label: string; Icon: ComponentType; badge?: number };
type NavGroup = { label: string; items: NavItem[] };

type Props = {
  user: CurrentUser;
  openSupport: number;
  pendingTasks: number;
  pendingRequests: number;
  children: ReactNode;
};

/**
 * Responsive shell for SPSEMS Console:
 * - <768px: frosted topbar + floating liquid-glass bottom tabs with role quick-action "+" sheet
 * - 768–1023px: automatic 68px icon rail
 * - 1024px+: full 248px role-filtered grouped sidebar framing an inset workspace sheet
 */
export function ConsoleNav({ user, openSupport, pendingTasks, pendingRequests, children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const isLead = Boolean(user.isLead);

  const groups: NavGroup[] = useMemo(() => {
    const list: NavGroup[] = [
      {
        label: "Operations",
        items: [
          { href: "/overview", label: "Overview", Icon: GridIcon },
          { href: "/support", label: "Support", Icon: ChatIcon, badge: openSupport },
          { href: "/messages", label: "Messages", Icon: ChatIcon },
          { href: "/tasks", label: "Tasks", Icon: TaskIcon, badge: pendingTasks },
        ],
      },
      {
        label: "Customers",
        items: [
          { href: "/institutions", label: "Institutions", Icon: HomeIcon },
          ...(isLead ? [{ href: "/setup-codes", label: "Setup codes", Icon: KeyIcon }] : []),
        ],
      },
    ];
    if (isLead) {
      list.push({
        label: "Governance",
        items: [
          { href: "/team", label: "Team", Icon: TeamIcon, badge: pendingRequests },
          { href: "/audit-log", label: "Audit log", Icon: DocIcon },
        ],
      });
    }
    return list;
  }, [isLead, openSupport, pendingRequests, pendingTasks]);

  const flatItems = useMemo(() => groups.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label }))), [groups]);

  const currentLabel = useMemo(() => {
    if (pathname.startsWith("/profile")) return "Your profile";
    if (pathname.startsWith("/account")) return "Account & security";
    const found = flatItems.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
    return found?.label ?? "SPSEMS Console";
  }, [flatItems, pathname]);

  const quickActions = useMemo(() => {
    if (isLead) {
      return [
        { href: "/setup-codes", label: "Issue setup code", hint: "14-day single-use university code" },
        { href: "/institutions/new", label: "Add institution", hint: "Onboard a new university" },
        { href: "/team/invite", label: "Invite teammate", hint: "Add a Team lead or Support member" },
        { href: "/tasks?new=1", label: "Add task", hint: "Assign or approve team tasks" },
      ];
    }
    return [{ href: "/tasks?new=1", label: "Add task", hint: "Propose a task for your lead to approve" }];
  }, [isLead]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdQuery("");
        setCmdOpen((o) => !o);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setSheetOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function switchToLabs() {
    setSwitching(true);
    try {
      const { url } = await api<{ url: string }>("/auth/handoff", { body: { to: "labs" } });
      window.location.assign(url);
    } catch (err) {
      setSwitching(false);
      redirectForAuthError(err);
    }
  }

  async function signOut(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    await api("/auth/sign-out", { method: "POST" }).catch(() => {});
    window.location.assign(labsHref("/"));
  }

  const cmdEntries = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    const list: { key: string; label: string; tag: string; run: () => void }[] = [
      ...flatItems.map((item) => ({
        key: `nav-${item.href}`,
        label: item.label,
        tag: item.group,
        run: () => router.push(item.href),
      })),
      { key: "nav-profile", label: "Your profile & appearance", tag: "Account", run: () => router.push("/profile") },
      { key: "nav-account", label: "Account & security", tag: "Account", run: () => router.push("/account") },
      ...(user.labsAccess
        ? [{ key: "switch-labs", label: "Switch to Legend Labs", tag: "Workspace", run: () => void switchToLabs() }]
        : []),
      {
        key: "toggle-mode",
        label: "Toggle Light / Dark mode",
        tag: "Appearance",
        run: () => setTheme(currentTheme() === "dark" ? "light" : "dark"),
      },
      ...PALETTES.map((p) => ({
        key: `pal-${p.id}`,
        label: `Theme: ${p.label}`,
        tag: "Colour",
        run: () => setPalette(p.id),
      })),
      ...HEADING_FONTS.map((f) => ({
        key: `font-${f.id}`,
        label: `Heading font: ${f.label}`,
        tag: "Font",
        run: () => setHeadingFont(f.id),
      })),
    ];
    return q ? list.filter((e) => `${e.label} ${e.tag}`.toLowerCase().includes(q)) : list;
  }, [cmdQuery, flatItems, router, user.labsAccess]);

  const phoneTabs = [
    { href: "/overview", label: "Overview", Icon: GridIcon, badge: 0 },
    { href: "/support", label: "Support", Icon: ChatIcon, badge: openSupport },
    null, // centre "+" button
    { href: "/institutions", label: "Schools", Icon: HomeIcon, badge: 0 },
    isLead
      ? { href: "/setup-codes", label: "Codes", Icon: KeyIcon, badge: 0 }
      : { href: "/tasks", label: "Tasks", Icon: TaskIcon, badge: pendingTasks },
  ];

  const brandContent = (
    <>
      <span className={styles.squircle}>
        <SpsemsMark width={20} />
      </span>
      <span className={styles.brandText}>
        <span className={styles.brandName}>SPSEMS Console</span>
        <span className={styles.brandSub}>{switching ? "Opening Labs…" : user.labsAccess ? "Switch to Legend Labs" : "Operations console"}</span>
      </span>
      {user.labsAccess ? (
        <span className={styles.swapIcon}>
          <SwapIcon />
        </span>
      ) : null}
    </>
  );

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar} aria-label="Primary navigation">
        {user.labsAccess ? (
          <button
            type="button"
            className={styles.brandRow}
            title="Switch to Legend Labs"
            disabled={switching}
            onClick={() => void switchToLabs()}
          >
            {brandContent}
          </button>
        ) : (
          <Link href="/overview" className={styles.brandRow} title="SPSEMS Console">
            {brandContent}
          </Link>
        )}

        <button
          type="button"
          className={styles.cmdTrigger}
          title="Quick jump (Ctrl+K)"
          onClick={() => {
            setCmdQuery("");
            setCmdOpen(true);
          }}
        >
          <SearchIcon />
          <span className={styles.cmdText}>Quick jump…</span>
          <span className={styles.kbd}>⌘K</span>
        </button>

        <nav className={styles.navScroll} aria-label="Console sections">
          {groups.map((group) => (
            <div key={group.label}>
              <div className={styles.groupLabel}>{group.label}</div>
              <ul className={styles.menu}>
                {group.items.map(({ href, label, Icon, badge }) => {
                  const current = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        className={`${styles.item} ${current ? styles.current : ""}`}
                        aria-current={current ? "page" : undefined}
                        title={label}
                      >
                        <Icon />
                        <span className={styles.label}>{label}</span>
                        {badge ? (
                          <span className={styles.count} aria-label={`${badge} need action`}>
                            {badge}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className={styles.footer}>
          <div className={styles.userRow}>
            <Link href="/profile" className={styles.who} aria-label={`Your profile: ${user.name}`} title="Your profile">
              <Avatar url={user.avatarUrl} initials={user.initials} />
              <span className={styles.whoText}>
                <span className={styles.name}>{user.username ? `@${user.username}` : user.name}</span>
                <span className={styles.role}>{user.username ? user.role : "Set a username"}</span>
              </span>
            </Link>
            <a href={labsHref("/")} className={styles.signOutIcon} onClick={signOut} title="Sign out" aria-label="Sign out">
              <SignOutIcon />
            </a>
          </div>
        </div>
      </aside>

      <div className={styles.workspaceWrap}>
        <div className={styles.workspace}>
          <header className={styles.topbar}>
            <div className={styles.topbarLeft}>
              <Link href="/overview" className={styles.phoneBrand}>
                <span className={styles.squircle} style={{ width: 28, height: 28 }}>
                  <SpsemsMark width={18} />
                </span>
                <span className={styles.brandName}>SPSEMS</span>
              </Link>
              <span className={styles.crumbText}>{currentLabel}</span>
            </div>

            <div className={styles.topbarRight}>
              <button
                type="button"
                className={`${styles.iconBtn} ${styles.phoneOnly}`}
                aria-label="Quick jump"
                onClick={() => {
                  setCmdQuery("");
                  setCmdOpen(true);
                }}
              >
                <SearchIcon />
              </button>
              <NotificationCenter consoleId="spsems-console" consoleName="SPSEMS Console" iconPath="/icon.svg" />
              <ThemeToggle />
              <Link href="/profile" className={styles.phoneOnly} aria-label="Your profile" style={{ borderRadius: "50%" }}>
                <Avatar url={user.avatarUrl} initials={user.initials} size={32} />
              </Link>
            </div>
          </header>

          {children}
        </div>
      </div>

      {/* Floating Apple Liquid-Glass Bottom Tabs (<768px) */}
      <div className={styles.dockWrap}>
        <nav className={styles.dock} aria-label="Mobile navigation">
          {phoneTabs.map((tab, idx) =>
            tab === null ? (
              <button
                key={`fab-${idx}`}
                type="button"
                className={styles.fab}
                aria-label="Quick actions"
                onClick={() => setSheetOpen(true)}
              >
                <PlusIcon />
              </button>
            ) : (
              <Link
                key={tab.href}
                href={tab.href}
                className={`${styles.tab} ${pathname === tab.href || pathname.startsWith(`${tab.href}/`) ? styles.tabCurrent : ""}`}
                aria-current={pathname === tab.href || pathname.startsWith(`${tab.href}/`) ? "page" : undefined}
              >
                <tab.Icon />
                <span>{tab.label}</span>
                {tab.badge ? <span className={styles.tabBadge}>{tab.badge}</span> : null}
              </Link>
            ),
          )}
        </nav>
      </div>

      {/* Role-Tailored Phone Quick-Action Sheet */}
      {sheetOpen ? (
        <div
          className={styles.sheetBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Quick actions"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSheetOpen(false);
          }}
        >
          <div className={styles.sheet}>
            <div className={styles.sheetHead}>
              <span className={styles.sheetTitle}>Quick actions</span>
              <button type="button" className={styles.iconBtn} aria-label="Close" onClick={() => setSheetOpen(false)}>
                ✕
              </button>
            </div>
            {quickActions.map((a) => (
              <Link key={a.href} href={a.href} className={styles.sheetLink} onClick={() => setSheetOpen(false)}>
                <span>
                  {a.label}
                  <br />
                  <span className={styles.sheetHint}>{a.hint}</span>
                </span>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
            {user.labsAccess ? (
              <button
                type="button"
                className={styles.sheetLink}
                style={{ cursor: "pointer", textAlign: "left" }}
                onClick={() => {
                  setSheetOpen(false);
                  void switchToLabs();
                }}
              >
                <span>
                  Open Legend Labs
                  <br />
                  <span className={styles.sheetHint}>Switch workspace seamlessly</span>
                </span>
                <span aria-hidden="true">↗</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Instant ⌘K Command Palette (zero animation on keyboard action) */}
      {cmdOpen ? (
        <div
          className={styles.backdrop}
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
              placeholder="Jump to a screen, theme, or font…"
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
                  <span className={styles.kbd}>{entry.tag}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
