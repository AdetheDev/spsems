"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import { STAGES, type Stage } from "@/lib/types";
import field from "../auth/AuthForm.module.css";
import ui from "./console.module.css";
import f from "./forms.module.css";
import { useAction } from "./useAction";

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 41);

/** New project: it gets a staging and a production environment, and you're on it. */
export function NewProjectForm() {
  const router = useRouter();
  const { run, busy, error, setError } = useAction();
  const [name, setName] = useState("");
  const [id, setId] = useState("");
  const [idEdited, setIdEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [consoleUrl, setConsoleUrl] = useState("");
  const [stack, setStack] = useState("");
  const [stage, setStage] = useState<Stage | "">("");

  const projectId = idEdited ? id : slugify(name);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return setError("Give the project a name.");
    if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(projectId))
      return setError("The ID can use lowercase letters, numbers and dashes, up to 41 characters.");
    if (!stage) return setError("Choose what stage the project has reached.");
    if (repoUrl.trim() && !repoUrl.trim().startsWith("https://")) return setError("Use an https:// repository link.");
    if (consoleUrl.trim() && !consoleUrl.trim().startsWith("https://")) return setError("Use an https:// console link.");
    const res = await run(
      () =>
        api<{ project: { id: string } }>("/projects/new", {
          body: {
            id: projectId,
            name: name.trim(),
            description: description.trim(),
            stage,
            repoUrl: repoUrl.trim(),
            consoleUrl: consoleUrl.trim(),
            stack: stack.split(",").map((s) => s.trim()).filter(Boolean),
          },
        }),
      { refresh: false },
    );
    if (res) router.push(`/projects/${res.project.id}`);
  }

  return (
    <form className={`${ui.card} ${f.form}`} onSubmit={submit} noValidate>
      <div className={field.field}>
        <label htmlFor="project-name" className={field.label}>
          Name
        </label>
        <div className={field.input}>
          <input id="project-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
      </div>

      <div className={field.field}>
        <label htmlFor="project-id" className={field.label}>
          ID
        </label>
        <div className={field.input}>
          <input
            id="project-id"
            value={projectId}
            maxLength={41}
            onChange={(e) => {
              setIdEdited(true);
              setId(e.target.value.toLowerCase());
            }}
            aria-describedby="project-id-hint"
          />
        </div>
        <p id="project-id-hint" className={f.hint}>
          Used in links and environment names, such as {projectId || "my-project"}-staging. It can&apos;t be changed later.
        </p>
      </div>

      <div className={field.field}>
        <label htmlFor="project-description" className={field.label}>
          What it is
        </label>
        <textarea
          id="project-description"
          className={f.textarea}
          value={description}
          maxLength={300}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      <div className={field.field}>
        <label htmlFor="project-stage" className={field.label}>
          What stage has it reached?
        </label>
        <select
          id="project-stage"
          className={f.select}
          value={stage}
          onChange={(e) => {
            setStage(e.target.value as Stage | "");
            setError(null);
          }}
          aria-describedby="project-stage-hint"
          required
        >
          <option value="">Choose a stage…</option>
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <p id="project-stage-hint" className={f.hint}>
          {STAGES.find((s) => s.value === stage)?.hint ?? "You can change it later, as the project moves on."}
        </p>
      </div>

      <div className={field.field}>
        <label htmlFor="project-repo" className={field.label}>
          Repository <span className={ui.muted}>(optional)</span>
        </label>
        <div className={field.input}>
          <input
            id="project-repo"
            type="url"
            placeholder="https://github.com/…"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
          />
        </div>
      </div>

      <div className={field.field}>
        <label htmlFor="project-console" className={field.label}>
          Console link <span className={ui.muted}>(optional)</span>
        </label>
        <div className={field.input}>
          <input
            id="project-console"
            type="url"
            placeholder="https://…"
            value={consoleUrl}
            onChange={(e) => setConsoleUrl(e.target.value)}
            aria-describedby="project-console-hint"
          />
        </div>
        <p id="project-console-hint" className={f.hint}>
          Where the project&apos;s own admin console runs. It gets an &ldquo;Open console&rdquo; button.
        </p>
      </div>

      <div className={field.field}>
        <label htmlFor="project-stack" className={field.label}>
          Stack <span className={ui.muted}>(optional)</span>
        </label>
        <div className={field.input}>
          <input
            id="project-stack"
            placeholder="Next.js, Django, Postgres"
            value={stack}
            onChange={(e) => setStack(e.target.value)}
            aria-describedby="project-stack-hint"
          />
        </div>
        <p id="project-stack-hint" className={f.hint}>
          Separate with commas.
        </p>
      </div>

      {error ? (
        <p className={f.error} role="alert">
          {error}
        </p>
      ) : null}

      <div className={f.row}>
        <button type="submit" className={ui.primaryButton} disabled={busy}>
          {busy ? "Creating…" : "Create project"}
        </button>
        <Link href="/projects" className={ui.secondaryButton}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
