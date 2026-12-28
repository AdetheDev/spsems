"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ComponentType, type MouseEvent, type ReactNode } from "react";
import { api } from "@/lib/api/client";
import { NAV_COOKIE } from "@/lib/nav";
import { HEADING_FONTS, PALETTES, setHeadingFont, setPalette, setTheme, currentTheme } from "@/lib/theme";
import type { CurrentUser } from "@/lib/types";
import { Avatar } from "./Avatar";
import { LabsMark } from "./LabsMark";
import { NotificationCenter } from "../notifications/NotificationCenter";
import {
  BriefcaseIcon,
  CalendarGridIcon,
  ChartBarIcon,
  ChatIcon,
  ClockIcon,
  DocIcon,
  FolderIcon,
  GridIcon,
  PersonAddIcon,
  PlusIcon,
  ReceiptIcon,
  SearchIcon,
  ServerIcon,
  SignOutIcon,
  SlidersIcon,
  TaskIcon,
  TeamIcon,
  TrendIcon,
  WalletIcon,
} from "./NavIcons";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./ConsoleNav.module.css";

type NavItem = { href: string; label: string; Icon: ComponentType; badge?: number };
type NavGroup = { label: string; items: NavItem[] };

type Props = {
  user: CurrentUser | null;
  pendingRequests: number;
  pendingTasks: number;
  pendingTimesheets?: number;
  pendingLeave?: number;
  overdueInvoices?: number;
  initialCollapsed?: boolean;
  children: ReactNode;
};

/**
 * Responsive shell for Legend Labs:
 * - <768px: frosted topbar + floating liquid-glass bottom tabs with role quick-action "+" sheet
 * - 768–1023px: automatic 68px icon rail
 * - 1024px+: fixed 248px role-filtered grouped sidebar (collapsible to 68px rail via the Legend Labs logo)
 */
export function ConsoleNav({
  user,
  pendingRequests,
  pendingTasks,
  pendingTimesheets = 0,
  pendingLeave = 0,
  overdueInvoices = 0,
  initialCollapsed = false,
  children,
}: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      document.cookie = `${NAV_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; SameSite=Lax`;
      return next;
    });
  }

  const isAdmin = user?.role === "Owner" || user?.role === "Admin";
  const isFinance = user?.role === "Owner" || user?.role === "Finance";

  const groups: NavGroup[] = useMemo(() => {
    const list: NavGroup[] = [
      {
        label: "Workspace",
        items: [
          { href: "/overview", label: "Overview", Icon: GridIcon },
          { href: "/projects", label: "Projects", Icon: FolderIcon },
          { href: "/tasks", label: "Tasks", Icon: TaskIcon, badge: pendingTasks },
          { href: "/timesheets", label: "Timesheets", Icon: ClockIcon, badge: pendingTimesheets },
          { href: "/messages", label: "Messages", Icon: ChatIcon },
        ],
      },
      {
        label: "Delivery",
        items: [
          { href: "/capacity", label: "Capacity & leave", Icon: CalendarGridIcon, badge: pendingLeave },
          { href: "/environments", label: "Environments", Icon: ServerIcon },
          ...(!isAdmin ? [{ href: "/settings", label: "Settings", Icon: SlidersIcon }] : []),
        ],
      },
    ];
    if (isAdmin) {
      list.push({
        label: "Commercial",
        items: [
          { href: "/clients", label: "Clients", Icon: BriefcaseIcon },
          { href: "/deals", label: "Deals", Icon: TrendIcon },
        ],
      });
    }
    if (isFinance || isAdmin) {
      list.push({
        label: "Finance",
        items: [
          ...(isFinance
            ? [{ href: "/invoices", label: "Invoices", Icon: ReceiptIcon, badge: overdueInvoices }]
            : []),
          { href: "/expenses", label: "Expenses", Icon: WalletIcon },
          ...(isFinance ? [{ href: "/finance", label: "P&L & rates", Icon: ChartBarIcon }] : []),
        ],
      });
    }
    if (isAdmin) {
      list.push({
        label: "Governance",
        items: [
          { href: "/team", label: "Team and access", Icon: TeamIcon },
          { href: "/access-requests", label: "Access requests", Icon: PersonAddIcon, badge: pendingRequests },
          { href: "/audit-log", label: "Audit log", Icon: DocIcon },
          { href: "/settings", label: "Settings", Icon: SlidersIcon },
        ],
      });
    }
    return list;
  }, [isAdmin, isFinance, overdueInvoices, pendingLeave, pendingRequests, pendingTasks, pendingTimesheets]);

  const flatItems = useMemo(() => groups.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label }))), [groups]);

  const currentLabel = useMemo(() => {
    if (pathname.startsWith("/profile")) return "Your profile";
    if (pathname.startsWith("/account")) return "Account & security";
    const found = flatItems.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
    return found?.label ?? "Legend Labs";
  }, [flatItems, pathname]);

  const quickActions = useMemo(() => {
    if (isAdmin) {
      return [
        { href: "/timesheets", label: "Log time", hint: "Record billable or internal hours for the week" },
        { href: "/capacity", label: "Capacity & leave", hint: "Plan 8-week allocations or approve PTO" },
        { href: "/deals", label: "Deals & pipeline", hint: "Track leads or convert a won deal into a project" },
        { href: "/clients", label: "Clients", hint: "Manage client organizations and billing contacts" },
        { href: "/projects/new", label: "New project", hint: "Create staging & production environments" },
        { href: "/tasks?new=1", label: "Add task", hint: "Assign or approve team tasks" },
      ];
    }
    return [
      { href: "/timesheets", label: "Log time", hint: "Record hours on your assigned projects" },
      { href: "/capacity", label: "Request leave", hint: "View your schedule or submit time off" },
      { href: "/tasks?new=1", label: "Add task", hint: "Propose a task for your lead to approve" },
    ];
  }, [isAdmin]);

  // Global ⌘K / Ctrl+K instant command palette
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

  async function signOut(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    await api("/auth/sign-out", { method: "POST" }).catch(() => {});
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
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
  }, [cmdQuery, flatItems, router]);

  const phoneTabs = [
    { href: "/overview", label: "Overview", Icon: GridIcon, badge: 0 },
    { href: "/projects", label: "Projects", Icon: FolderIcon, badge: 0 },
    null, // centre "+" button
    { href: "/tasks", label: "Tasks", Icon: TaskIcon, badge: pendingTasks },
    isAdmin
      ? { href: "/access-requests", label: "Access", Icon: PersonAddIcon, badge: pendingRequests }
      : { href: "/environments", label: "Envs", Icon: ServerIcon, badge: 0 },
  ];

  return (
    <div className={`${styles.shell} ${collapsed ? styles.collapsed : ""}`}>
      <aside className={styles.sidebar} aria-label="Primary navigation">
        <button
          type="button"
          className={styles.brandRow}
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand side panel" : "Collapse side panel"}
        >
          <span className={styles.squircle}>
            <LabsMark size={13} />
          </span>
          <span className={styles.brandText}>
            <span className={styles.brandName}>Legend Labs</span>
            <span className={styles.brandSub}>Team console</span>
          </span>
        </button>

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
                          <span className={styles.count} aria-label={`${badge} pending`}>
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
            <Link
              href="/profile"
              className={styles.who}
              aria-label={`Your profile: ${user?.name ?? ""}`}
              title="Your profile"
            >
              <Avatar url={user?.avatarUrl} initials={user?.initials ?? ""} />
              <span className={styles.whoText}>
                <span className={styles.name}>{user?.username ? `@${user.username}` : (user?.name ?? "")}</span>
                <span className={styles.role}>{user && !user.username ? "Set a username" : (user?.role ?? "")}</span>
              </span>
            </Link>
            <Link href="/" className={styles.signOutIcon} onClick={signOut} title="Sign out" aria-label="Sign out">
              <SignOutIcon />
            </Link>
          </div>
        </div>
      </aside>

      <div className={styles.workspaceWrap}>
        <div className={styles.workspace}>
          <header className={styles.topbar}>
            <div className={styles.topbarLeft}>
              <Link href="/overview" className={styles.phoneBrand}>
                <span className={styles.squircle} style={{ width: 28, height: 28 }}>
                  <LabsMark size={11} />
                </span>
                <span className={styles.brandName}>Legend Labs</span>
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
              <NotificationCenter consoleId="legend-labs" consoleName="Legend Labs" iconPath="/icon.svg" />
              <ThemeToggle />
              <Link href="/profile" className={styles.phoneOnly} aria-label="Your profile" style={{ borderRadius: "50%" }}>
                <Avatar url={user?.avatarUrl} initials={user?.initials ?? ""} size={32} />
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
