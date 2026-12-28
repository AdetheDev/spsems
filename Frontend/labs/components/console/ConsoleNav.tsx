"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type MouseEvent, type ReactNode } from "react";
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
  KeyIcon,
  PersonAddIcon,
  ReceiptIcon,
  SearchIcon,
  ServerIcon,
  SignOutIcon,
  SlidersIcon,
  TaskIcon,
  TeamIcon,
  TrendIcon,
  UserMinusIcon,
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
  expiringAssets?: number;
  initialCollapsed?: boolean;
  children: ReactNode;
};

/**
 * Responsive shell for Legend Labs:
 * - <768px: frosted topbar + Twitter/X-style swipe-right side panel drawer
 * - 768–1023px: automatic 68px icon rail
 * - 1024px+: fixed 248px role-filtered grouped sidebar with internal scroll (collapsible via logo)
 */
export function ConsoleNav({
  user,
  pendingRequests,
  pendingTasks,
  pendingTimesheets = 0,
  pendingLeave = 0,
  overdueInvoices = 0,
  expiringAssets = 0,
  initialCollapsed = false,
  children,
}: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dragProgress, setDragProgress] = useState<number | null>(null);

  const drawerOpenRef = useRef(false);
  useEffect(() => {
    drawerOpenRef.current = drawerOpen;
  }, [drawerOpen]);

  // Lock body scroll on mobile while drawer is open
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  // Twitter/X-style horizontal swipe-to-reveal & swipe-to-dismiss mobile side drawer (<768px)
  useEffect(() => {
    const DRAWER_WIDTH = 292;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let wasOpen = false;
    let axis: "none" | "x" | "y" = "none";
    let lastProgress = 0;
    let active = false;

    const isInsideHorizScroll = (node: EventTarget | null): boolean => {
      let el = node instanceof HTMLElement ? node : null;
      while (el && el !== document.body) {
        if (el.scrollWidth > el.clientWidth + 4 && el.scrollLeft > 0) {
          const ov = window.getComputedStyle(el).overflowX;
          if (ov === "auto" || ov === "scroll") return true;
        }
        el = el.parentElement;
      }
      return false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 768 || e.touches.length !== 1) return;
      const t = e.touches[0];
      wasOpen = drawerOpenRef.current;
      // Allow opening from anywhere on screen (except mid-scrolled tables) or edge swipe from <= 32px.
      if (!wasOpen && t.clientX > 32 && isInsideHorizScroll(e.target)) return;
      startX = t.clientX;
      startY = t.clientY;
      startTime = performance.now();
      axis = "none";
      lastProgress = wasOpen ? 1 : 0;
      active = true;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!active || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      if (axis === "none") {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.2) {
          // Only hijack right swipe when closed, or left swipe when open
          if ((!wasOpen && dx > 0) || (wasOpen && dx < 0)) {
            axis = "x";
          } else {
            active = false;
            return;
          }
        } else {
          axis = "y";
          active = false;
          return;
        }
      }

      if (axis === "x") {
        const raw = wasOpen ? 1 + dx / DRAWER_WIDTH : dx / DRAWER_WIDTH;
        const clamped = Math.max(0, Math.min(1, raw));
        lastProgress = clamped;
        setDragProgress(clamped);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!active) return;
      active = false;
      if (axis !== "x") return;
      const dt = Math.max(1, performance.now() - startTime);
      const endX = e.changedTouches[0]?.clientX ?? startX;
      const velocityX = (endX - startX) / dt; // px / ms

      const shouldOpen = wasOpen
        ? !(lastProgress < 0.65 || velocityX < -0.35)
        : lastProgress > 0.32 || velocityX > 0.35;

      setDragProgress(null);
      setDrawerOpen(shouldOpen);
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      document.cookie = `${NAV_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; SameSite=Lax`;
      return next;
    });
  }

  const isOwner = user?.role === "Owner";
  const isAdmin = isOwner || user?.role === "Admin";
  const isFinance = isOwner || user?.role === "Finance";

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
          { href: "/assets", label: "Assets & renewals", Icon: KeyIcon, badge: expiringAssets },
          ...(isOwner ? [{ href: "/offboarding", label: "Offboarding", Icon: UserMinusIcon }] : []),
          { href: "/audit-log", label: "Audit log", Icon: DocIcon },
          { href: "/settings", label: "Settings", Icon: SlidersIcon },
        ],
      });
    } else if (isFinance) {
      list.push({
        label: "Operations",
        items: [
          { href: "/assets", label: "Assets & renewals", Icon: KeyIcon, badge: expiringAssets },
        ],
      });
    }
    return list;
  }, [
    expiringAssets,
    isAdmin,
    isFinance,
    isOwner,
    overdueInvoices,
    pendingLeave,
    pendingRequests,
    pendingTasks,
    pendingTimesheets,
  ]);

  const flatItems = useMemo(() => groups.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label }))), [groups]);

  const currentLabel = useMemo(() => {
    if (pathname.startsWith("/profile")) return "Your profile";
    if (pathname.startsWith("/account")) return "Account & security";
    const found = flatItems.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
    return found?.label ?? "Legend Labs";
  }, [flatItems, pathname]);

  // Global ⌘K / Ctrl+K instant command palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdQuery("");
        setCmdOpen((o) => !o);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setDrawerOpen(false);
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

  const isDragging = dragProgress !== null;
  const drawerVisible = drawerOpen || (isDragging && dragProgress > 0.01);
  const drawerInlineStyle: CSSProperties | undefined = isDragging
    ? {
        transform: `translateX(${(dragProgress - 1) * 100}%)`,
        transition: "none",
      }
    : undefined;
  const backdropInlineStyle: CSSProperties | undefined = isDragging
    ? {
        opacity: dragProgress,
        transition: "none",
      }
    : undefined;

  return (
    <div className={`${styles.shell} ${collapsed ? styles.collapsed : ""}`}>
      {/* Mobile Twitter/X Dimmed Backdrop */}
      <div
        className={`${styles.drawerBackdrop} ${drawerVisible ? styles.drawerBackdropVisible : ""}`}
        style={backdropInlineStyle}
        aria-hidden={!drawerVisible}
        onClick={() => setDrawerOpen(false)}
      />

      <aside
        className={`${styles.sidebar} ${drawerOpen ? styles.sidebarMobileOpen : ""}`}
        style={drawerInlineStyle}
        aria-label="Primary navigation"
      >
        <div className={styles.brandHeader}>
          <button
            type="button"
            className={styles.brandRow}
            onClick={() => {
              if (typeof window !== "undefined" && window.innerWidth < 768) {
                setDrawerOpen(false);
              } else {
                toggleCollapsed();
              }
            }}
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
            className={`${styles.iconBtn} ${styles.drawerCloseBtn}`}
            aria-label="Close navigation panel"
            onClick={() => setDrawerOpen(false)}
          >
            ✕
          </button>
        </div>

        <button
          type="button"
          className={styles.cmdTrigger}
          title="Quick jump (Ctrl+K)"
          onClick={() => {
            setDrawerOpen(false);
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
                        onClick={() => setDrawerOpen(false)}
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
              onClick={() => setDrawerOpen(false)}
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
              <button
                type="button"
                className={`${styles.menuTrigger} ${styles.phoneOnly}`}
                aria-label="Open navigation panel"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
              >
                <Avatar url={user?.avatarUrl} initials={user?.initials ?? ""} size={30} />
              </button>
              <Link href="/overview" className={styles.phoneBrand}>
                <span className={styles.brandName}>{currentLabel}</span>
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
            </div>
          </header>

          {children}
        </div>
      </div>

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
