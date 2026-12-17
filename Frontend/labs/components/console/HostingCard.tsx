"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import type { HostingConnection } from "@/lib/data";
import ui from "./console.module.css";
import f from "./forms.module.css";
import styles from "./Hosting.module.css";
import { useAction } from "./useAction";

type Connection = HostingConnection & { lastReport: string };

/**
 * Hosting platforms that report this project's deploys by themselves. Everyone sees whether one
 * is connected; owners and admins connect, set up and disconnect them.
 */
export function HostingCard({
  projectId,
  connections,
  canManage,
}: {
  projectId: string;
  connections: Connection[];
  canManage: boolean;
}) {
  const { run, busy, error } = useAction();
  // A GitHub Actions secret is shown once, right after it's made.
  const [shown, setShown] = useState<{ id: string; secret: string } | null>(
    null,
  );
  const missing = (["vercel", "github"] as const).filter(
    (p) => !connections.some((c) => c.provider === p),
  );

  async function connect(provider: "vercel" | "github") {
    const made = await run(() =>
      api<{ id: string; secret: string | null }>(
        `/projects/${encodeURIComponent(projectId)}/hosting`,
        { body: { provider } },
      ),
    );
    if (made?.secret) setShown({ id: made.id, secret: made.secret });
  }

  if (!canManage && connections.length === 0) return null;

  return (
    <section
      className={`${ui.card} ${styles.card}`}
      aria-labelledby="hosting-heading"
    >
      <h2 id="hosting-heading" className={ui.cardTitle}>
        Hosting
      </h2>
      {connections.length === 0 ? (
        <p className={f.hint}>
          Connect where this project is hosted, and its deploys and build errors
          show up here by themselves.
        </p>
      ) : null}
      {connections.map((c) => (
        <div key={c.provider} className={styles.connection}>
          <div className={styles.connectionHead}>
            <span className={styles.provider}>{c.label}</span>
            <span
              className={`${styles.state} ${c.ready ? ui.success : ui.warning}`}
            >
              {c.ready ? "Connected" : "Needs the secret"}
            </span>
          </div>
          <span className={f.hint}>{c.lastReport}</span>
          {canManage && c.id && c.webhookUrl ? (
            c.provider === "vercel" ? (
              <VercelSetup connection={c} />
            ) : (
              <GithubSetup
                connection={c}
                secret={shown?.id === c.id ? shown.secret : null}
                onSecret={(secret) => setShown({ id: c.id!, secret })}
              />
            )
          ) : null}
        </div>
      ))}
      {canManage && missing.length ? (
        <span className={f.row}>
          {missing.map((p) => (
            <button
              key={p}
              type="button"
              className={f.small}
              disabled={busy}
              onClick={() => void connect(p)}
            >
              {p === "vercel" ? "Connect Vercel" : "Connect GitHub Actions"}
            </button>
          ))}
        </span>
      ) : null}
      {error ? <span className={f.error}>{error}</span> : null}
    </section>
  );
}

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={f.small}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Copied" : label}
    </button>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <span className={styles.copy}>
      <code className={styles.code} aria-label={label}>
        {value}
      </code>
      <CopyButton value={value} />
    </span>
  );
}

function Disconnect({ connection }: { connection: Connection }) {
  const { run, busy, error } = useAction();
  return (
    <>
      <button
        type="button"
        className={f.danger}
        disabled={busy}
        onClick={() => {
          if (
            window.confirm(
              `Disconnect ${connection.label}? Its deploys stop showing up here; past ones stay.`,
            )
          )
            void run(() =>
              api(`/hosting/${connection.id}/remove`, { method: "POST" }),
            );
        }}
      >
        Disconnect
      </button>
      {error ? <span className={f.error}>{error}</span> : null}
    </>
  );
}

function VercelSetup({ connection }: { connection: Connection }) {
  const { run, busy, error, setError } = useAction();
  const [secret, setSecret] = useState("");
  const [accessKey, setAccessKey] = useState("");
  const [saved, setSaved] = useState(false);

  async function save() {
    if (!secret.trim() && !accessKey.trim())
      return setError("Paste the secret or an access key first.");
    const body: Record<string, string> = {};
    if (secret.trim()) body.secret = secret.trim();
    if (accessKey.trim()) body.accessKey = accessKey.trim();
    if (await run(() => api(`/hosting/${connection.id}/keys`, { body }))) {
      setSecret("");
      setAccessKey("");
      setSaved(true);
    }
  }

  return (
    <details className={styles.setup} open={!connection.ready}>
      <summary>{connection.ready ? "Settings" : "Finish setting up"}</summary>
      <ol className={styles.steps}>
        <li>
          In Vercel, open your team’s <b>Settings</b>, then <b>Webhooks</b>, and
          create a webhook.
        </li>
        <li>
          Choose the events <b>Deployment Succeeded</b> and{" "}
          <b>Deployment Error</b>, pick only this project, and use this link:
          <CopyField label="Webhook link" value={connection.webhookUrl!} />
        </li>
        <li>Vercel shows a secret once. Paste it here.</li>
      </ol>
      <form
        className={styles.keys}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className={styles.field}>
          <span>
            Webhook secret
            {connection.ready ? " (saved; paste a new one to replace it)" : ""}
          </span>
          <input
            type="password"
            autoComplete="off"
            className={f.select}
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>
            Access key for build logs, optional
            {connection.hasAccessKey
              ? " (saved; paste a new one to replace it)"
              : ""}
          </span>
          <input
            type="password"
            autoComplete="off"
            className={f.select}
            value={accessKey}
            onChange={(e) => setAccessKey(e.target.value)}
          />
          <span className={f.hint}>
            Make one in Vercel under <b>Account Settings</b>, then <b>Tokens</b>
            , limited to this team. Labs stores it encrypted and only uses it to
            read a failed deploy’s log.
          </span>
        </label>
        <span className={f.row}>
          <button type="submit" className={f.small} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
          {connection.hasAccessKey ? (
            <button
              type="button"
              className={f.small}
              disabled={busy}
              onClick={() =>
                void run(() =>
                  api(`/hosting/${connection.id}/keys`, {
                    body: { accessKey: "" },
                  }),
                )
              }
            >
              Remove access key
            </button>
          ) : null}
          <Disconnect connection={connection} />
        </span>
        {saved ? <span className={f.hint}>Saved.</span> : null}
        {error ? <span className={f.error}>{error}</span> : null}
      </form>
    </details>
  );
}

function workflowStep(url: string) {
  return `      # Put this last in your deploy job, and send your deploy command's
      # output to deploy.log, for example: npm run deploy 2>&1 | tee deploy.log
      - name: Report to Legend Labs
        if: always()
        env:
          LABS_DEPLOY_SECRET: \${{ secrets.LABS_DEPLOY_SECRET }}
          RESULT: \${{ job.status == 'success' && 'succeeded' || 'failed' }}
        run: |
          jq -n --arg result "$RESULT" \\
            --arg log "$(tail -n 200 deploy.log 2>/dev/null)" \\
            --arg runId "$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT" \\
            --arg url "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID" \\
            '{environment: "production", result: $result, runId: $runId, url: $url, log: $log}' |
          curl -fsS -X POST "${url}" \\
            -H "Authorization: Bearer $LABS_DEPLOY_SECRET" \\
            -H "Content-Type: application/json" --data-binary @-`;
}

function GithubSetup({
  connection,
  secret,
  onSecret,
}: {
  connection: Connection;
  secret: string | null;
  onSecret: (s: string) => void;
}) {
  const { run, busy, error } = useAction();
  return (
    <details
      className={styles.setup}
      open={Boolean(secret) || !connection.lastReportAt}
    >
      <summary>
        {connection.lastReportAt ? "Settings" : "Finish setting up"}
      </summary>
      {secret ? (
        <div className={styles.secret}>
          <span className={f.hint}>
            Copy this secret now. Labs won’t show it again.
          </span>
          <CopyField label="GitHub Actions secret" value={secret} />
        </div>
      ) : null}
      <ol className={styles.steps}>
        <li>
          In the GitHub repository, open <b>Settings</b>, then{" "}
          <b>Secrets and variables</b>, then <b>Actions</b>, and add a secret
          named <code className={styles.inlineCode}>LABS_DEPLOY_SECRET</code>{" "}
          holding the secret{secret ? " above" : " Labs gave you"}.
        </li>
        <li>
          Add this step to the end of the workflow that deploys. Use{" "}
          <code className={styles.inlineCode}>&quot;staging&quot;</code> instead
          of <code className={styles.inlineCode}>&quot;production&quot;</code>{" "}
          in a staging workflow.
          <pre className={styles.snippet}>
            {workflowStep(connection.webhookUrl!)}
          </pre>
          <span className={styles.copy}>
            <CopyButton value={workflowStep(connection.webhookUrl!)} label="Copy step" />
          </span>
        </li>
      </ol>
      <span className={f.row}>
        <button
          type="button"
          className={f.small}
          disabled={busy}
          onClick={async () => {
            if (
              !window.confirm(
                "Make a new secret? The old one stops working at once, so update it in GitHub too.",
              )
            )
              return;
            const made = await run(
              () =>
                api<{ secret: string }>(
                  `/hosting/${connection.id}/new-secret`,
                  { method: "POST" },
                ),
              { refresh: false },
            );
            if (made) onSecret(made.secret);
          }}
        >
          Make a new secret
        </button>
        <Disconnect connection={connection} />
      </span>
      {error ? <span className={f.error}>{error}</span> : null}
    </details>
  );
}
