"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { MODE_LABEL, SCHEMES, readAppearance } from "@/lib/appearance";
import { Icon } from "@/components/ui/Icon";
import type { Role } from "@/lib/nav";
import type { Profile } from "@/lib/profile";
import styles from "./Profile.module.css";

function subscribe(onChange: () => void) {
  window.addEventListener("spsems-appearance", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("spsems-appearance", onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** BP (and the other roles' profile frames): details, notifications, appearance, account. */
export function ProfilePage({ role, profile }: { role: Role; profile: Profile }) {
  // Saved appearance (BA), read from this device; the frame's defaults on the server.
  const appearance = useSyncExternalStore(subscribe, () => localStorage.getItem("spsems-appearance"), () => null);
  const saved = appearance ? readAppearance() : { mode: "system" as const, scheme: "ledger" };
  const schemeName = SCHEMES.find((s) => s.id === saved.scheme)?.name ?? "Ledger";
  const [toggles, setToggles] = useState(() => Object.fromEntries(profile.notifications.map((n) => [n.id, n.on])));

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Profile</h1>
        <p className={`${styles.subtitle} ${styles.wideOnly}`}>Your details, notifications and how SPSEMS looks for you.</p>
      </header>

      <div className={styles.columns}>
        <div className={styles.column}>
          <section className={styles.identity} aria-label="You">
            <span className={styles.avatar} aria-hidden="true">
              {profile.initials}
            </span>
            <div className={styles.who}>
              <h2 className={styles.name}>{profile.name}</h2>
              {profile.phoneIdLine ? (
                <>
                  <p className={`${styles.caption} ${styles.wideOnly}`}>{profile.idLine}</p>
                  <p className={`${styles.caption} ${styles.narrowOnly}`}>{profile.phoneIdLine}</p>
                </>
              ) : (
                <p className={styles.caption}>{profile.idLine}</p>
              )}
              <span className={styles.chip}>{profile.chip}</span>
            </div>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>{profile.details.title}</h2>
            <dl className={styles.group}>
              {profile.details.rows.map((r) => (
                <li key={r.label} style={{ listStyle: "none" }}>
                  <div className={styles.row}>
                    <dt className={styles.rowLabel}>{r.label}</dt>
                    <dd className={styles.value}>{r.value}</dd>
                  </div>
                </li>
              ))}
            </dl>
            <p className={styles.caption}>{profile.details.note}</p>
          </section>
        </div>

        <div className={styles.column}>
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Notifications</h2>
            <ul className={styles.group}>
              {profile.notifications.map((n) => (
                <li key={n.id}>
                  <div className={`${styles.row} ${styles.toggleRow}`}>
                    <span className={styles.iconTile}>
                      <Icon name={n.icon} size={18} />
                    </span>
                    <span className={styles.rowText}>
                      <span id={`${n.id}-label`}>{n.title}</span>
                      {n.phoneDetail ? (
                        <>
                          <span className={`${styles.caption} ${styles.wideOnly}`}>{n.detail}</span>
                          <span className={`${styles.caption} ${styles.narrowOnly}`}>{n.phoneDetail}</span>
                        </>
                      ) : (
                        <span className={styles.caption}>{n.detail}</span>
                      )}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      className={styles.switch}
                      aria-checked={toggles[n.id]}
                      aria-labelledby={`${n.id}-label`}
                      onClick={() => setToggles((t) => ({ ...t, [n.id]: !t[n.id] }))}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Appearance</h2>
            <ul className={styles.group}>
              <li>
                <Link href={`/${role}/profile/appearance`} className={`${styles.row} ${styles.linkRow}`}>
                  <span className={styles.iconTile}>
                    <Icon name="spark" size={18} />
                  </span>
                  <span className={styles.rowText}>Colour scheme</span>
                  <span className={styles.value}>{schemeName}</span>
                  <Icon name="chevron" size={18} className={styles.chevron} />
                </Link>
              </li>
              <li>
                <Link href={`/${role}/profile/appearance`} className={`${styles.row} ${styles.linkRow}`}>
                  <span className={styles.iconTile}>
                    <Icon name="eye" size={18} />
                  </span>
                  <span className={styles.rowText}>Light or dark</span>
                  {saved.mode === "system" ? (
                    <span className={styles.value}>
                      <span className={styles.wideOnly}>Match my device</span>
                      <span className={styles.narrowOnly}>Match my phone</span>
                    </span>
                  ) : (
                    <span className={styles.value}>{MODE_LABEL[saved.mode]}</span>
                  )}
                  <Icon name="chevron" size={18} className={styles.chevron} />
                </Link>
              </li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Account</h2>
            <ul className={styles.group}>
              <li>
                <Link href="/privacy" className={`${styles.row} ${styles.linkRow}`}>
                  <span className={styles.iconTile}>
                    <Icon name="lock" size={18} />
                  </span>
                  <span className={styles.rowText}>Privacy notice (NDPA 2023)</span>
                  <Icon name="chevron" size={18} className={styles.chevron} />
                </Link>
              </li>
              {profile.help && (
                <li className={styles.narrowOnly}>
                  <Link href={`/${role}/messages`} className={`${styles.row} ${styles.linkRow}`}>
                    <span className={styles.iconTile}>
                      <Icon name="message" size={18} />
                    </span>
                    <span className={styles.rowText}>Get help from the project office</span>
                    <Icon name="chevron" size={18} className={styles.chevron} />
                  </Link>
                </li>
              )}
              <li>
                <Link href="/sign-in" className={`${styles.row} ${styles.linkRow} ${styles.danger}`}>
                  <span className={styles.iconTile}>
                    <Icon name="back" size={18} />
                  </span>
                  <span className={styles.rowText}>Sign out</span>
                </Link>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
