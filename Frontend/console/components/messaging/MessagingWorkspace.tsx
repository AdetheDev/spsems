"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import { formatRelativeTime } from "@/lib/notifications";
import styles from "./MessagingWorkspace.module.css";

type Pipeline = "support" | "team" | "cross_team" | "direct";

type ChannelSummary = {
  id: string;
  pipeline: Pipeline;
  title: string;
  status: "open" | "resolved";
  teamId: string | null;
  createdByName: string;
  lastMessageAt: string;
  unreadCount: number;
  participants: { id: string; name: string; isYou: boolean }[];
  lastMessage: {
    id: number;
    senderName: string;
    senderTeam: string | null;
    body: string;
    sentAt: string;
  } | null;
};

type ChatMessage = {
  id: number;
  senderId: string | null;
  senderName: string;
  senderTeam: string | null;
  isMine: boolean;
  body: string;
  sentAt: string;
};

type DirectoryPerson = {
  id: string;
  name: string;
  role: string;
  teamLabel: string;
  isYou: boolean;
};

type TeamGroup = {
  id: string;
  name: string;
  projectName: string;
  memberIds: string[];
};

const PIPELINE_LABEL: Record<Pipeline, string> = {
  support: "Support",
  team: "Team",
  cross_team: "Cross-team",
  direct: "Direct",
};

/**
 * Shared live messaging workspace for all consoles:
 * - mode="all": unified Support + Team + Cross-team + Direct pipeline in one workspace
 * - mode="team": Team, Cross-team & Direct messaging between teammates across teams
 * - mode="support": Support threads notifying all related parties on phone & desktop
 */
export function MessagingWorkspace({
  mode = "all",
  initialTab,
}: {
  mode?: "all" | "support" | "team";
  initialTab?: "all" | "support" | "cross_team" | "team" | "direct";
}) {
  const searchParams = useSearchParams();
  const requestedChannel = searchParams.get("channel");
  const requestedTab = searchParams.get("tab");

  const defaultFilter = (): "all" | "support" | "cross_team" | "team" | "direct" => {
    const candidate = requestedTab || initialTab || "all";
    if (
      candidate === "support" ||
      candidate === "cross_team" ||
      candidate === "team" ||
      candidate === "direct"
    ) {
      return candidate;
    }
    return "all";
  };

  const [channels, setChannels] = useState<ChannelSummary[]>([]);
  const [directory, setDirectory] = useState<DirectoryPerson[]>([]);
  const [teams, setTeams] = useState<TeamGroup[]>([]);
  const [activeId, setActiveId] = useState<string | null>(requestedChannel);
  const [activeChannel, setActiveChannel] = useState<ChannelSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [filter, setFilter] = useState<"all" | "support" | "cross_team" | "team" | "direct">(defaultFilter);
  const [loadingList, setLoadingList] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(requestedChannel));

  // New conversation modal
  const [creating, setCreating] = useState(false);
  const [newPipeline, setNewPipeline] = useState<Pipeline>(mode === "support" ? "support" : "cross_team");
  const [newTitle, setNewTitle] = useState("");
  const [newParticipants, setNewParticipants] = useState<string[]>([]);
  const [newBody, setNewBody] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Sync deep-link channel/tab changes when navigating between notifications while mounted.
  useEffect(() => {
    if (!requestedChannel) return;
    const id = window.setTimeout(() => {
      setActiveId(requestedChannel);
      setMobileShowThread(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, [requestedChannel]);

  useEffect(() => {
    if (!creating) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setCreating(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [creating]);

  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const fetchChannels = useCallback(async () => {
    try {
      const res = await api<{
        channels: ChannelSummary[];
        directory: DirectoryPerson[];
        teams: TeamGroup[];
      }>(`/messages?pipeline=${mode}`);
      setChannels(res.channels);
      setDirectory(res.directory);
      setTeams(res.teams);
      setActiveId((prev) => {
        if (prev && res.channels.some((c) => c.id === prev)) return prev;
        if (requestedChannel && res.channels.some((c) => c.id === requestedChannel)) return requestedChannel;
        return res.channels[0]?.id ?? null;
      });
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't load conversations.");
      }
    } finally {
      setLoadingList(false);
    }
  }, [mode, requestedChannel]);

  const fetchThread = useCallback(async (channelId: string) => {
    try {
      const res = await api<{ channel: ChannelSummary; messages: ChatMessage[] }>(
        `/messages/channels/${encodeURIComponent(channelId)}`,
      );
      setActiveChannel(res.channel);
      setMessages(res.messages);
      setChannels((prev) => prev.map((c) => (c.id === channelId ? { ...c, unreadCount: 0 } : c)));
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't load messages.");
      }
    }
  }, []);

  // Load channels & poll every 8s while visible.
  useEffect(() => {
    const kick = window.setTimeout(() => void fetchChannels(), 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchChannels();
    }, 8_000);
    return () => {
      window.clearTimeout(kick);
      window.clearInterval(timer);
    };
  }, [fetchChannels]);

  // Load active thread & poll every 5s while visible.
  useEffect(() => {
    if (!activeId) return;
    const kick = window.setTimeout(() => void fetchThread(activeId), 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchThread(activeId);
    }, 5_000);
    return () => {
      window.clearTimeout(kick);
      window.clearInterval(timer);
    };
  }, [activeId, fetchThread]);

  // Auto-scroll to latest message.
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, activeId]);

  const visibleChannels = useMemo(() => {
    if (mode === "support" || filter === "all") return channels;
    return channels.filter((c) => c.pipeline === filter);
  }, [channels, filter, mode]);

  const otherMembers = useMemo(() => directory.filter((p) => !p.isYou), [directory]);

  async function handleSend(event?: FormEvent) {
    event?.preventDefault();
    if (!activeId || !draft.trim() || sending) return;
    setSending(true);
    setError(null);
    const text = draft.trim();
    try {
      const { message } = await api<{ message: ChatMessage }>(
        `/messages/channels/${encodeURIComponent(activeId)}/send`,
        { body: { body: text } },
      );
      setMessages((prev) => [...prev, message]);
      setDraft("");
      void fetchChannels();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Message didn't send. Try again.");
      }
    } finally {
      setSending(false);
    }
  }

  function handleComposerKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  }

  const handleCreatePipeline: Pipeline = mode === "support" ? "support" : newPipeline;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const pipe = handleCreatePipeline;
    let title = newTitle.trim();
    if (pipe === "direct") {
      const target = otherMembers.find((m) => m.id === newParticipants[0]);
      if (!target) {
        setCreateError("Select a teammate to message.");
        return;
      }
      title = target.name;
    }
    if (!title) {
      setCreateError("Enter a title for this conversation.");
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    try {
      const res = await api<{ id: string }>("/messages/channels", {
        body: {
          pipeline: pipe,
          title,
          participantIds: newParticipants,
          body: newBody.trim(),
        },
      });
      setCreating(false);
      setNewTitle("");
      setNewBody("");
      setNewParticipants([]);
      await fetchChannels();
      setActiveId(res.id);
      setMobileShowThread(true);
      await fetchThread(res.id);
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setCreateError(err instanceof Error ? err.message : "Couldn't create conversation.");
      }
    } finally {
      setCreateBusy(false);
    }
  }

  async function toggleSupportStatus() {
    if (!activeChannel) return;
    const next = activeChannel.status === "resolved" ? "open" : "resolved";
    try {
      await api(`/messages/channels/${encodeURIComponent(activeChannel.id)}/status`, {
        body: { status: next },
      });
      setActiveChannel((prev) => (prev ? { ...prev, status: next } : prev));
      void fetchChannels();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't update status.");
      }
    }
  }

  function toggleParticipant(id: string) {
    if (newPipeline === "direct" && mode !== "support") {
      setNewParticipants([id]);
      return;
    }
    setNewParticipants((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function applyTeamPreset(team: TeamGroup) {
    setNewTitle(`${team.name} · ${team.projectName}`);
    setNewParticipants(team.memberIds);
  }

  return (
    <>
      <div className={styles.shell}>
        <aside className={`${styles.rail} ${mobileShowThread ? styles.mobileHide : ""}`} aria-label="Conversations">
          <div className={styles.railHead}>
            <h2 className={styles.railTitle}>
              {mode === "support"
                ? "Support pipeline"
                : mode === "team"
                  ? "Team & cross-team"
                  : "Support & messages"}
            </h2>
            <button
              type="button"
              className={styles.newBtn}
              onClick={() => {
                setNewPipeline(
                  mode === "support" || filter === "support"
                    ? "support"
                    : filter === "team" || filter === "direct"
                      ? filter
                      : "cross_team",
                );
                setNewParticipants([]);
                setNewTitle("");
                setNewBody("");
                setError(null);
                setCreating(true);
              }}
            >
              {mode === "support" ? "+ New thread" : "+ New"}
            </button>
          </div>

          {mode !== "support" ? (
            <div className={styles.filterTabs} role="tablist" aria-label="Filter conversations">
              {(mode === "all"
                ? ([
                    ["all", "All"],
                    ["support", "Support"],
                    ["cross_team", "Cross-team"],
                    ["team", "Teams"],
                    ["direct", "Direct"],
                  ] as const)
                : ([
                    ["all", "All"],
                    ["cross_team", "Cross-team"],
                    ["team", "Teams"],
                    ["direct", "Direct"],
                  ] as const)
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filter === key}
                  className={filter === key ? styles.tabOn : styles.tab}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          <div className={styles.channelList}>
            {loadingList ? (
              <p className={styles.empty}>Loading conversations…</p>
            ) : visibleChannels.length === 0 ? (
              <div className={styles.empty}>
                <p>
                  {mode === "support"
                    ? "No support threads yet. Start one to alert all related parties."
                    : "No conversations in this filter yet."}
                </p>
              </div>
            ) : (
              visibleChannels.map((ch) => {
                const selected = ch.id === activeId;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={selected ? styles.channelItemActive : styles.channelItem}
                    onClick={() => {
                      setActiveId(ch.id);
                      setMobileShowThread(true);
                    }}
                  >
                    <div className={styles.channelTop}>
                      <span className={styles.channelName}>{ch.title}</span>
                      {ch.unreadCount > 0 ? <span className={styles.unreadBadge}>{ch.unreadCount}</span> : null}
                    </div>
                    <div className={styles.channelMeta}>
                      <span
                        className={`${styles.pipeTag} ${
                          ch.pipeline === "support"
                            ? ch.status === "resolved"
                              ? styles.pipeSupportResolved
                              : styles.pipeSupportOpen
                            : ""
                        }`}
                      >
                        {ch.pipeline === "support"
                          ? ch.status === "resolved"
                            ? "Resolved"
                            : "Open"
                          : PIPELINE_LABEL[ch.pipeline]}
                      </span>
                      <span>{formatRelativeTime(ch.lastMessageAt)}</span>
                    </div>
                    {ch.lastMessage ? (
                      <span className={styles.channelPreview}>
                        {ch.lastMessage.senderName}: {ch.lastMessage.body}
                      </span>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <section className={`${styles.stage} ${!mobileShowThread ? styles.mobileHide : ""}`} aria-label="Active thread">
          {error ? (
            <p className={styles.errorBanner} role="alert">
              {error}
            </p>
          ) : null}

          {activeChannel ? (
            <>
              <header className={styles.stageHead}>
                <div className={styles.stageHeadLeft}>
                  <button type="button" className={styles.backBtn} onClick={() => setMobileShowThread(false)}>
                    ← Back
                  </button>
                  <div style={{ minWidth: 0 }}>
                    <h2 className={styles.stageTitle}>{activeChannel.title}</h2>
                    <p className={styles.stageSub}>
                      {PIPELINE_LABEL[activeChannel.pipeline]} · {activeChannel.participants.length} participant
                      {activeChannel.participants.length === 1 ? "" : "s"} · notifies all related parties
                    </p>
                  </div>
                </div>
                {activeChannel.pipeline === "support" ? (
                  <button type="button" className={styles.ghostBtn} onClick={() => void toggleSupportStatus()}>
                    {activeChannel.status === "resolved" ? "Reopen" : "Mark resolved"}
                  </button>
                ) : null}
              </header>

              <div className={styles.messageFeed}>
                {messages.length === 0 ? (
                  <div className={styles.empty}>
                    <h3>Start the conversation</h3>
                    <p>
                      Messages sent here notify all related participants on their phone and desktop automatically.
                    </p>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className={`${styles.msgRow} ${m.isMine ? styles.msgRowMine : ""}`}>
                      <div className={styles.msgHeader}>
                        <span className={styles.msgSender}>{m.isMine ? "You" : m.senderName}</span>
                        {m.senderTeam ? <span className={styles.msgTeam}>{m.senderTeam}</span> : null}
                        <span className={styles.msgTime}>{formatRelativeTime(m.sentAt)}</span>
                      </div>
                      <div className={`${styles.bubble} ${m.isMine ? styles.bubbleMine : ""}`}>{m.body}</div>
                    </div>
                  ))
                )}
                <div ref={feedEndRef} />
              </div>

              <form className={styles.composer} onSubmit={handleSend}>
                <textarea
                  className={styles.composerInput}
                  rows={1}
                  maxLength={4000}
                  placeholder={
                    mode === "support"
                      ? "Send an update to all related support parties… (Enter to send)"
                      : "Write a message… (Enter to send)"
                  }
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleComposerKey}
                />
                <button type="submit" className={styles.sendBtn} disabled={sending || !draft.trim()}>
                  {sending ? "Sending…" : "Send"}
                </button>
              </form>
            </>
          ) : (
            <div className={styles.empty}>
              <h3>{mode === "support" ? "Support messaging pipeline" : "Team & cross-team messaging"}</h3>
              <p>
                {mode === "support"
                  ? "Select a support thread or start a new one. Every message notifies all related parties on their phone."
                  : "Pick a room on the left or start a new team, cross-team, or direct conversation."}
              </p>
            </div>
          )}
        </section>
      </div>

      {creating ? (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="New conversation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreating(false);
          }}
        >
          <form className={styles.modal} onSubmit={handleCreate}>
            <div className={styles.modalHead}>
              <h3>{mode === "support" ? "New support thread" : "New conversation"}</h3>
              <button type="button" className={styles.ghostBtn} onClick={() => setCreating(false)}>
                ✕
              </button>
            </div>
            <div className={styles.modalBody}>
              {createError ? (
                <p className={styles.error} role="alert">
                  {createError}
                </p>
              ) : null}
              {mode !== "support" ? (
                <label className={styles.field}>
                  <span>Channel type</span>
                  <select
                    value={newPipeline}
                    onChange={(e) => {
                      setNewPipeline(e.target.value as Pipeline);
                      setNewParticipants([]);
                    }}
                  >
                    {mode === "all" ? <option value="support">Support thread (notifies leads &amp; related parties)</option> : null}
                    <option value="cross_team">Cross-team channel (across teams)</option>
                    <option value="team">Team room</option>
                    <option value="direct">Direct message (1:1)</option>
                  </select>
                </label>
              ) : null}

              {mode !== "support" && newPipeline === "team" && teams.length > 0 ? (
                <div className={styles.field}>
                  <span>Quick-fill from existing team</span>
                  <div className={styles.memberPicker}>
                    {teams.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={styles.memberChip}
                        onClick={() => applyTeamPreset(t)}
                      >
                        {t.name} ({t.projectName})
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {newPipeline !== "direct" ? (
                <label className={styles.field}>
                  <span>{mode === "support" ? "Support topic" : "Channel name"}</span>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    placeholder={
                      mode === "support"
                        ? "e.g. Production deploy alert or institution login issue"
                        : "e.g. Backend × Frontend sync"
                    }
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    autoFocus
                  />
                </label>
              ) : null}

              <div className={styles.field}>
                <span>
                  {mode === "support"
                    ? "Tag related teammates (leads/admins are included automatically)"
                    : newPipeline === "direct"
                      ? "Choose teammate"
                      : "Select teammates (leave empty on Cross-team to include everyone)"}
                </span>
                <div className={styles.memberPicker}>
                  {otherMembers.map((m) => {
                    const active = newParticipants.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={active}
                        className={active ? styles.memberChipOn : styles.memberChip}
                        onClick={() => toggleParticipant(m.id)}
                      >
                        {active ? "✓ " : ""}
                        {m.name}
                        {m.teamLabel ? ` · ${m.teamLabel}` : ""}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className={styles.field}>
                <span>First message</span>
                <textarea
                  maxLength={4000}
                  placeholder="Write your opening message (notifies all related parties)…"
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                />
              </label>
            </div>
            <div className={styles.modalFoot}>
              <button type="button" className={styles.ghostBtn} onClick={() => setCreating(false)}>
                Cancel
              </button>
              <button type="submit" className={styles.newBtn} disabled={createBusy}>
                {createBusy ? "Creating…" : mode === "support" ? "Start support thread" : "Create"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
