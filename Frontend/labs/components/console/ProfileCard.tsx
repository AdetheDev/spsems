"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import { squarePhoto } from "@/lib/photo";
import field from "../auth/AuthForm.module.css";
import { Avatar } from "./Avatar";
import ui from "./console.module.css";
import f from "./forms.module.css";
import styles from "./ProfileCard.module.css";
import { useAction } from "./useAction";

export type ProfileView = {
  name: string;
  initials: string;
  role: string;
  username: string | null;
  bio: string;
  avatarUrl: string | null;
  joined: string | null;
};

/** Who you are, with an editor for name, username, bio and photo. */
export function ProfileCard({ profile }: { profile: ProfileView }) {
  const [editing, setEditing] = useState(false);
  return (
    <section className={ui.card} aria-label="Your profile">
      {editing ? (
        <ProfileEditor profile={profile} onDone={() => setEditing(false)} />
      ) : (
        <div className={styles.view}>
          <Avatar url={profile.avatarUrl} initials={profile.initials} size={72} />
          <div className={styles.who}>
            <h1 className={styles.name}>{profile.name}</h1>
            <p className={ui.muted}>
              {[profile.username ? `@${profile.username}` : null, profile.role, profile.joined ? `Joined ${profile.joined}` : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : null}
          </div>
          <div className={f.row}>
            <button type="button" className={ui.primaryButton} onClick={() => setEditing(true)}>
              Edit profile
            </button>
            <Link href="/account" className={ui.secondaryButton}>
              Account and security
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

function ProfileEditor({ profile, onDone }: { profile: ProfileView; onDone: () => void }) {
  const router = useRouter();
  const { run, busy, error, setError } = useAction();
  const photo = useAction();
  const [name, setName] = useState(profile.name);
  const [username, setUsername] = useState(profile.username ?? "");
  const [bio, setBio] = useState(profile.bio);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const fileInput = useRef<HTMLInputElement>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const handle = username.trim().replace(/^@/, "").toLowerCase();
    if (!name.trim()) return setError("Enter your name.");
    if (handle && !/^[a-z0-9_]{3,30}$/.test(handle)) return setError("Usernames use 3 to 30 letters, numbers or underscores.");
    const done = await run(() => api("/profile", { body: { name: name.trim(), username: handle, bio: bio.trim() } }).then(() => true));
    if (!done) return;
    onDone();
    router.refresh(); // the side panel shows your new name and username
  }

  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    photo.setError(null);
    let image: string;
    try {
      image = await squarePhoto(file);
    } catch (err) {
      return photo.setError(err instanceof Error ? err.message : "That image couldn't be used.");
    }
    const res = await photo.run(() => api<{ avatarUrl: string | null }>("/profile/avatar", { body: { image } }));
    if (res) setAvatarUrl(res.avatarUrl);
  }

  async function removePhoto() {
    const res = await photo.run(() => api<{ avatarUrl: string | null }>("/profile/avatar", { body: { image: "" } }));
    if (res) setAvatarUrl(null);
  }

  return (
    <form className={`${f.padded} ${styles.editor}`} onSubmit={save} noValidate>
      <h1 className={ui.cardTitle}>Edit profile</h1>

      <div className={styles.photoRow}>
        <Avatar url={avatarUrl} initials={profile.initials} size={72} />
        <div className={f.row}>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className={f.srOnly}
            id="profile-photo"
            aria-label="Choose a photo"
            onChange={(e) => {
              void choosePhoto(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button type="button" className={f.small} disabled={photo.busy} onClick={() => fileInput.current?.click()}>
            {photo.busy ? "Saving…" : avatarUrl ? "Change photo" : "Upload photo"}
          </button>
          {avatarUrl ? (
            <button type="button" className={f.danger} disabled={photo.busy} onClick={() => void removePhoto()}>
              Remove
            </button>
          ) : null}
        </div>
      </div>
      {photo.error ? (
        <p className={f.error} role="alert">
          {photo.error}
        </p>
      ) : null}

      <div className={field.field}>
        <label htmlFor="profile-name" className={field.label}>
          Name
        </label>
        <div className={field.input}>
          <input id="profile-name" value={name} maxLength={120} autoComplete="name" onChange={(e) => setName(e.target.value)} />
        </div>
        <p className={f.hint}>Shown to your team in Legend Labs and the SPSEMS console.</p>
      </div>

      <div className={field.field}>
        <label htmlFor="profile-username" className={field.label}>
          Username <span className={ui.muted}>(optional)</span>
        </label>
        <div className={field.input}>
          <input
            id="profile-username"
            value={username}
            maxLength={31}
            autoComplete="off"
            spellCheck={false}
            placeholder="ada_obi"
            onChange={(e) => setUsername(e.target.value)}
            aria-describedby="profile-username-hint"
          />
        </div>
        <p id="profile-username-hint" className={f.hint}>
          3 to 30 letters, numbers or underscores. You still sign in with your email.
        </p>
      </div>

      <div className={field.field}>
        <label htmlFor="profile-bio" className={field.label}>
          Bio <span className={ui.muted}>(optional)</span>
        </label>
        <textarea id="profile-bio" className={f.textarea} value={bio} maxLength={300} onChange={(e) => setBio(e.target.value)} />
        <p className={f.hint}>{300 - bio.length} characters left</p>
      </div>

      {error ? (
        <p className={f.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={f.row}>
        <button type="submit" className={ui.primaryButton} disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </button>
        <button
          type="button"
          className={ui.secondaryButton}
          onClick={() => {
            onDone();
            router.refresh();
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
