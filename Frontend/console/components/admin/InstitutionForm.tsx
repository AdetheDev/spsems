"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import ui from "@/components/ui/ui.module.css";
import { useAction } from "@/components/ui/useAction";
import { api } from "@/lib/api/client";

export function InstitutionForm() {
  const router = useRouter();
  const { run, busy, error, setError } = useAction();
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim().length < 2 || shortName.trim().length < 2) {
      setError("Enter the institution's full name and a short name of at least 2 characters.");
      return;
    }
    const res = await run(
      () => api<{ institution: { id: string } }>("/institutions", { body: { name: name.trim(), shortName: shortName.trim() } }),
      { refresh: false },
    );
    if (res) router.push(`/institutions/${res.institution.id}`);
  }

  return (
    <form className={`${ui.card} ${ui.form}`} onSubmit={submit} noValidate>
      <div className={ui.field}>
        <label htmlFor="inst-name" className={ui.label}>
          Full name
        </label>
        <input
          id="inst-name"
          className={ui.input}
          value={name}
          maxLength={200}
          placeholder="University of Lagos"
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
      </div>
      <div className={ui.field}>
        <label htmlFor="inst-short" className={ui.label}>
          Short name
        </label>
        <input
          id="inst-short"
          className={ui.input}
          value={shortName}
          maxLength={30}
          placeholder="UNILAG"
          onChange={(e) => setShortName(e.target.value)}
          aria-describedby="inst-short-hint"
        />
        <p id="inst-short-hint" className={ui.hint}>
          Shown in lists. Must be unique; saved in capitals.
        </p>
      </div>
      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={ui.actions}>
        <button type="submit" className={ui.button} disabled={busy}>
          {busy ? "Adding…" : "Add institution"}
        </button>
        <Link href="/institutions" className={ui.secondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
