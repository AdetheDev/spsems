"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { THREAD_EZE, type Thread } from "@/lib/admin";
import styles from "./AdminThread.module.css";

type Message = { from: "me" | "them"; text: string; meta: string };

/**
 * AP16 Admin / Thread: a private thread with one person. A lock note says who
 * can read it; assignments made meanwhile appear as system notes. The paperclip
 * opens "Share a file" (a sheet).
 */
export function AdminThread({ thread }: { thread: Thread }) {
  const sample = thread.id === "eze";
  const [messages, setMessages] = useState<Message[]>(
    sample ? THREAD_EZE.messages : [{ from: "them", text: thread.preview, meta: thread.time }],
  );
  const [draft, setDraft] = useState("");
  const [sharing, setSharing] = useState(false);
  const share = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = share.current;
    if (sharing && d && !d.open) d.showModal();
  }, [sharing]);

  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const now = new Date();
    const meta = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}, sent`;
    setMessages((m) => [...m, { from: "me", text, meta }]);
    setDraft("");
  }

  return (
    <div className={styles.page} data-hide-tabs>
      <header className={styles.bar}>
        <Link href="/admin/messages" className={styles.back} aria-label="Back to messages">
          <Icon name="back" size={22} />
        </Link>
        <span className={styles.avatar} aria-hidden="true">
          {thread.initials}
        </span>
        <span className={styles.who}>
          <span className={styles.name}>{thread.name}</span>
          <span className={styles.caption}>{thread.role}</span>
        </span>
      </header>

      <div className={styles.conversation} aria-live="polite">
        <p className={styles.note}>
          <Icon name="lock" size={14} />
          Only {thread.firstName} and the project office see this thread
        </p>
        <p className={styles.day}>{sample ? THREAD_EZE.day : "Earlier"}</p>
        {messages.map((m, i) => (
          <div key={i} className={m.from === "me" ? styles.sent : styles.received}>
            <p className={styles.bubble}>{m.text}</p>
            <span className={styles.caption}>{m.meta}</span>
          </div>
        ))}
        {sample && (
          <p className={`${styles.note} ${styles.system}`}>
            <Icon name="lock" size={14} />
            <span>{THREAD_EZE.system}</span>
          </p>
        )}
      </div>

      <form className={styles.composer} onSubmit={send}>
        <button type="button" className={styles.attach} aria-label="Share a file" onClick={() => setSharing(true)}>
          <Icon name="attach" size={20} />
        </button>
        <input
          className={styles.input}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Write to ${thread.firstName}`}
          aria-label={`Message to ${thread.name}`}
        />
        <button type="submit" className={styles.send} aria-label="Send">
          <Icon name="send" size={20} />
        </button>
      </form>

      {sharing && (
        <dialog
          ref={share}
          className={styles.sheet}
          aria-labelledby="share-title"
          onClose={() => setSharing(false)}
          onClick={(e) => e.target === share.current && share.current?.close()}
        >
          <div className={styles.sheetBody}>
            <span className={styles.handle} aria-hidden="true" />
            <h2 id="share-title" className={styles.sheetTitle} tabIndex={-1} autoFocus>
              Share a file
            </h2>
            <div className={styles.options}>
              <label className={styles.option}>
                <span className={styles.optionIcon}>
                  <Icon name="file" size={20} />
                </span>
                <span className={styles.who}>
                  <span className={styles.name}>Document or file</span>
                  <span className={styles.caption}>PDF, Word, spreadsheets, data, code, video</span>
                </span>
                <Icon name="chevron" size={18} className={styles.chevron} />
                <input type="file" className="sr-only" />
              </label>
              <label className={styles.option}>
                <span className={styles.optionIcon}>
                  <Icon name="upload" size={20} />
                </span>
                <span className={styles.who}>
                  <span className={styles.name}>Photo or video</span>
                  <span className={styles.caption}>From your gallery or camera</span>
                </span>
                <Icon name="chevron" size={18} className={styles.chevron} />
                <input type="file" accept="image/*,video/*" className="sr-only" />
              </label>
            </div>
            <p className={styles.limit}>
              <Icon name="clock" size={18} />
              Up to 10 GB per file. Large files keep uploading in the background and pick up where they stopped if
              your connection drops. Only you and {thread.firstName} can open it.
            </p>
            <button type="button" className={styles.cancel} onClick={() => share.current?.close()}>
              Cancel
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
