import { MessagesSquare as PageIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Bell, MessageCircle, Search, Send, Trash2, Users } from "lucide-react";
import { useAppContext } from "@/lib/role";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  deleteDirectChat,
  getChatMessages,
  getChatOverview,
  markChatRead,
  sendChatMessage,
  startDirectChat,
  type ChatConversation,
  type ChatMessage,
  type ChatPerson,
} from "@/lib/chat-api";
import { showErrorToast, showToast } from "@/lib/toast";

export const Route = createFileRoute("/_app/chat")({ component: ChatPage });

type Selection =
  | { kind: "general" }
  | { kind: "site" }
  | { kind: "dm"; roomId: number; peerId: string; peerName: string };
type Overview = Awaited<ReturnType<typeof getChatOverview>>;
type MentionTrigger = { start: number; end: number; query: string };

function ChatPage() {
  const app = useAppContext();
  const siteCode = app.active?.kode ?? "";
  const [onlineSite, setOnlineSite] = useState(siteCode);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [selection, setSelection] = useState<Selection>({ kind: "general" });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [mentionIds, setMentionIds] = useState<string[]>([]);
  const [activeMention, setActiveMention] = useState<MentionTrigger | null>(null);
  const [activeMentionIndex, setActiveMentionIndex] = useState(0);
  const [contactFilter, setContactFilter] = useState("");
  const [mobileRoomOpen, setMobileRoomOpen] = useState(false);
  const [activeList, setActiveList] = useState<"chats" | "people">("chats");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingConversation, setDeletingConversation] = useState(false);
  const [problem, setProblem] = useState("");
  const messageBox = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const refreshOverview = useCallback(async () => {
    if (!siteCode) return;
    try {
      const next = await getChatOverview({ data: { site: siteCode, onlineSite } });
      setOverview(next);
      setProblem("");
    } catch {
      setProblem("Chat belum bisa dimuat. Coba buka lagi sebentar lagi.");
    }
  }, [onlineSite, siteCode]);

  useEffect(() => {
    setOnlineSite(siteCode);
    setOverview(null);
    setSelection({ kind: "general" });
    setMobileRoomOpen(false);
    setActiveList("chats");
    setMessages([]);
    messagesRef.current = [];
    setDeleteDialogOpen(false);
  }, [siteCode]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    void getChatOverview({ data: { site: siteCode, onlineSite } })
      .then((next) => {
        if (!live) return;
        setOverview(next);
        setProblem("");
      })
      .catch(() => {
        if (live) setProblem("Chat belum bisa dimuat. Coba buka lagi sebentar lagi.");
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshOverview();
    }, 12000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [refreshOverview, siteCode, onlineSite]);

  const roomId = useMemo(() => {
    if (!overview) return null;
    if (selection.kind === "general") return overview.generalRoomId;
    if (selection.kind === "site") return overview.siteRoomId;
    return selection.roomId;
  }, [overview, selection]);

  useEffect(() => {
    if (!siteCode || !roomId) return;
    let live = true;
    setMessagesLoading(true);
    setMessages([]);
    messagesRef.current = [];
    setDraft("");
    setMentionIds([]);
    setActiveMention(null);
    setActiveMentionIndex(0);
    const recoverDeletedDm = async () => {
      if (selection.kind !== "dm") return false;
      try {
        const latest = await getChatOverview({ data: { site: siteCode, onlineSite } });
        if (!live) return false;
        setOverview(latest);
        if (latest.conversations.some((conversation) => conversation.roomId === roomId)) return false;
        messagesRef.current = [];
        setMessages([]);
        setSelection({ kind: "general" });
        setDraft("");
        setMentionIds([]);
        setActiveMention(null);
        setActiveMentionIndex(0);
        showToast("Percakapan DM ini sudah dihapus untuk kedua pihak.");
        return true;
      } catch {
        return false;
      }
    };
    const load = async () => {
      try {
        const result = await getChatMessages({ data: { site: siteCode, roomId } });
        if (!live) return;
        messagesRef.current = result.messages;
        setMessages(result.messages);
        await markChatRead({ data: { site: siteCode, roomId } }).catch(() => undefined);
        document.dispatchEvent(new Event("mektek:chat-read"));
        await refreshOverview();
      } catch {
        if (live && !(await recoverDeletedDm())) showErrorToast("Pesan tidak dapat dimuat. Periksa kembali akses site.");
      } finally {
        if (live) setMessagesLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(async () => {
      if (!live || document.visibilityState !== "visible") return;
      try {
        const result = await getChatMessages({ data: { site: siteCode, roomId } });
        if (!live) return;
        const sameSnapshot = messagesRef.current.length === result.messages.length
          && messagesRef.current.every((message, index) => message.id === result.messages[index]?.id);
        if (sameSnapshot) return;
        messagesRef.current = result.messages;
        setMessages(result.messages);
        await markChatRead({ data: { site: siteCode, roomId } }).catch(() => undefined);
        document.dispatchEvent(new Event("mektek:chat-read"));
        await refreshOverview();
      } catch {
        await recoverDeletedDm();
      }
    }, 7000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [onlineSite, refreshOverview, selection.kind, siteCode, roomId]);

  useEffect(() => {
    const box = messageBox.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages.length, roomId]);

  const unread = (id: number) => overview?.unreadByRoom[String(id)] ?? 0;
  const isSelectedRoom = (kind: Selection["kind"], id?: number) => selection.kind === kind && (id === undefined || (selection.kind === "dm" && selection.roomId === id));
  const conversations = overview?.conversations ?? [];
  const selectedConversation = selection.kind === "dm" ? conversations.find((item) => item.roomId === selection.roomId) : undefined;
  const roomTitle = selection.kind === "general" ? "Umum" : selection.kind === "site" ? (overview?.site.nama ?? "Site") : (selectedConversation?.peerName ?? selection.peerName);
  const selectedPeerName = selection.kind === "dm" ? selection.peerName : "";
  const retentionNote = selection.kind === "dm"
    ? "Setiap pesan baru di DM ini terhapus otomatis 30 hari setelah dikirim."
    : "Pesan baru di ruang ini terhapus otomatis setelah 24 jam; riwayat lama tetap ada.";
  const mentionPeople = useMemo<ChatPerson[]>(() => selection.kind === "general" ? (overview?.generalPeople ?? []) : selection.kind === "site" ? (overview?.sitePeople ?? []) : [], [overview, selection]);
  const filteredPeople = useMemo(() => {
    const query = contactFilter.trim().toLocaleLowerCase("id-ID");
    return (overview?.sitePeople ?? []).filter((person) => !query || person.name.toLocaleLowerCase("id-ID").includes(query));
  }, [contactFilter, overview]);
  const mentionMenuOpen = Boolean(activeMention && mentionPeople.length > 0);
  const mentionSuggestions = useMemo(() => {
    if (!activeMention) return [];
    const query = activeMention.query.toLocaleLowerCase("id-ID");
    const matching = mentionPeople.filter((person) => person.name.toLocaleLowerCase("id-ID").includes(query));
    const withinLimit = mentionIds.length >= 12 ? matching.filter((person) => mentionIds.includes(person.id)) : matching;
    return withinLimit.slice(0, 8);
  }, [activeMention, mentionIds, mentionPeople]);

  function selectRoom(next: Selection) {
    if (window.matchMedia("(max-width: 1023px)").matches) window.scrollTo({ top: 0, behavior: "smooth" });
    setMobileRoomOpen(true);
    if (selection.kind === next.kind && (selection.kind !== "dm" || (next.kind === "dm" && selection.roomId === next.roomId))) return;
    setMessagesLoading(true);
    setDraft("");
    setMentionIds([]);
    setActiveMention(null);
    setActiveMentionIndex(0);
    setSelection(next);
    setProblem("");
  }

  async function openDirectChat(person: ChatPerson) {
    const existing = conversations.find((item) => item.peerId === person.id);
    if (existing) {
      selectRoom({ kind: "dm", roomId: existing.roomId, peerId: person.id, peerName: person.name });
      return;
    }
    try {
      const result = await startDirectChat({ data: { site: siteCode, targetUserId: person.id } });
      selectRoom({ kind: "dm", roomId: result.roomId, peerId: person.id, peerName: person.name });
      await refreshOverview();
    } catch {
      showErrorToast("Chat langsung tidak dapat dimulai.");
    }
  }

  async function deleteConversationForBoth() {
    if (selection.kind !== "dm" || !siteCode || deletingConversation) return;
    const deletedRoomId = selection.roomId;
    setDeletingConversation(true);
    try {
      await deleteDirectChat({ data: { site: siteCode, roomId: deletedRoomId } });
      setDeleteDialogOpen(false);
      setSelection({ kind: "general" });
      setMobileRoomOpen(false);
      messagesRef.current = [];
      setMessages([]);
      setDraft("");
      setMentionIds([]);
      setActiveMention(null);
      setActiveMentionIndex(0);
      showToast(`Riwayat DM dengan ${selectedPeerName} dihapus untuk kedua pihak.`);
      await refreshOverview();
    } catch {
      showErrorToast("Percakapan tidak dapat dihapus. Periksa kembali akses dan coba lagi.");
    } finally {
      setDeletingConversation(false);
    }
  }

  function handleDraftChange(value: string, caret: number) {
    setDraft(value);
    setMentionIds((current) => current.filter((id) => {
      const person = mentionPeople.find((entry) => entry.id === id);
      return Boolean(person && value.includes(`@${person.name}`));
    }));
    setActiveMention(mentionPeople.length ? findMentionTrigger(value, caret) : null);
    setActiveMentionIndex(0);
  }

  function chooseMention(person: ChatPerson) {
    if (!activeMention || !mentionPeople.some((entry) => entry.id === person.id)) return;
    if (mentionIds.length >= 12 && !mentionIds.includes(person.id)) return;
    const inserted = `@${person.name} `;
    const nextDraft = `${draft.slice(0, activeMention.start)}${inserted}${draft.slice(activeMention.end)}`;
    const nextCaret = activeMention.start + inserted.length;
    setDraft(nextDraft);
    setMentionIds((current) => current.includes(person.id) ? current : [...current, person.id]);
    setActiveMention(null);
    setActiveMentionIndex(0);
    window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(nextCaret, nextCaret);
    });
  }

  function handleDraftKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    if (!mentionMenuOpen && event.key === "Enter" && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
      return;
    }
    if (!mentionMenuOpen) return;
    if (event.key === "ArrowDown" && mentionSuggestions.length > 0) {
      event.preventDefault();
      setActiveMentionIndex((index) => (index + 1) % mentionSuggestions.length);
    } else if (event.key === "ArrowUp" && mentionSuggestions.length > 0) {
      event.preventDefault();
      setActiveMentionIndex((index) => (index - 1 + mentionSuggestions.length) % mentionSuggestions.length);
    } else if (event.key === "Enter" && !event.shiftKey && mentionSuggestions.length > 0) {
      event.preventDefault();
      const person = mentionSuggestions[activeMentionIndex];
      if (person) chooseMention(person);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setActiveMention(null);
      setActiveMentionIndex(0);
    }
  }

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roomId || !draft.trim() || sending) return;
    const body = draft.trim();
    const roomMentions = mentionIds.filter((id) => {
      const person = mentionPeople.find((entry) => entry.id === id);
      return person && body.includes(`@${person.name}`);
    });
    setSending(true);
    try {
      await sendChatMessage({ data: { site: siteCode, roomId, body, mentionUserIds: roomMentions } });
      setDraft("");
      setMentionIds([]);
      setActiveMention(null);
      setActiveMentionIndex(0);
      const result = await getChatMessages({ data: { site: siteCode, roomId } });
      messagesRef.current = result.messages;
      setMessages(result.messages);
      await markChatRead({ data: { site: siteCode, roomId } }).catch(() => undefined);
      document.dispatchEvent(new Event("mektek:chat-read"));
      await refreshOverview();
    } catch {
      showErrorToast("Pesan belum terkirim. Isian tetap bisa dicoba lagi.");
    } finally {
      setSending(false);
    }
  }

  if (!siteCode) return <p className="text-sm text-muted">Pilih site untuk membuka chat.</p>;
  const totalUnread = overview ? Object.values(overview.unreadByRoom).reduce((sum, count) => sum + count, 0) : 0;

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-steel"><PageIcon className="h-3.5 w-3.5" aria-hidden="true" /> Kolaborasi / Chat</p>
          <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">Chat tim</h1>
          <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">Koordinasi dengan tim, site, atau melalui pesan pribadi.</p>
        </div>
        <div className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-line bg-card px-3 text-xs text-muted shadow-sm" aria-live="polite">
          <Bell className="h-4 w-4 text-steel" aria-hidden="true" />
          {totalUnread > 0 ? <span className="font-bold tabular-nums text-steel">{totalUnread > 99 ? "99+" : totalUnread} pesan baru</span> : <span>Semua pesan terbaca</span>}
        </div>
      </header>

      {problem ? <p role="alert" className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{problem}</p> : null}

      <div className="chat-content-grid grid min-w-0 gap-3 lg:grid-cols-[minmax(17rem,0.95fr)_minmax(0,2.05fr)] lg:items-stretch">
        <section className={`chat-conversation-panel min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-sm lg:col-start-2 lg:row-start-1 lg:flex ${mobileRoomOpen ? "flex" : "hidden"}`} aria-label="Percakapan">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2 sm:px-4 sm:py-3">
            <button type="button" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-steel hover:bg-soft lg:hidden" aria-label="Kembali ke daftar chat" onClick={() => setMobileRoomOpen(false)}><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-semibold">{roomTitle}</h2>
              <p className="text-xs text-muted">
                {selection.kind === "general" ? "Semua site" : selection.kind === "site" ? overview?.site.nama : "Pesan pribadi"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {overview ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-ok-bg px-2 py-1 text-xs font-medium text-ok" aria-label={`${overview.onlineUsers.length} pengguna online di ${overview.onlineSite.nama}`}>
                  <span className="h-2 w-2 rounded-full bg-ok" aria-hidden="true" />
                  {overview.onlineUsers.length} online
                </span>
              ) : null}
              {selection.kind === "dm" ? <span className="rounded-md bg-soft px-2.5 py-1 text-xs text-muted">Pribadi</span> : null}
              {selection.kind === "dm" ? (
                <Button type="button" variant="dangerText" onClick={() => setDeleteDialogOpen(true)} className="inline-flex min-h-11 items-center gap-2 px-2" aria-label={`Hapus percakapan dengan ${selectedPeerName}`}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Hapus obrolan</span>
                </Button>
              ) : null}
            </div>
          </div>


          <div ref={messageBox} className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto bg-soft/20 px-3 py-4 sm:gap-3 sm:px-4" aria-live="polite" aria-label="Riwayat pesan">
            {(loading && !overview) || messagesLoading ? <p className="m-auto text-sm text-muted">Memuat chat…</p> : null}
            {!((loading && !overview) || messagesLoading) && messages.length === 0 ? (
              <div className="m-auto max-w-xs text-center">
                <MessageCircle className="mx-auto h-8 w-8 text-muted/70" aria-hidden="true" />
                <p className="mt-2 font-medium">Belum ada pesan</p>
                <p className="mt-1 text-sm text-muted">Mulai percakapan dengan mengirim pesan pertama.</p>
              </div>
            ) : null}
            {messages.map((message) => {
              const mine = message.senderId === overview?.selfId;
              return (
                <article key={message.id} className={`max-w-[85%] rounded-2xl border px-3 py-2 shadow-sm sm:max-w-[75%] ${mine ? "ml-auto rounded-br-md border-steel bg-steel text-steel-ink" : "mr-auto rounded-bl-md border-line bg-card text-ink"}`}>
                  <div className={`mb-1 flex items-center justify-between gap-4 text-xs ${mine ? "text-steel-ink/75" : "text-muted"}`}>
                    <span className="font-semibold">{mine ? "Anda" : message.senderName}</span>
                    <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>
                </article>
              );
            })}
          </div>

          <form onSubmit={submitMessage} className="shrink-0 border-t border-line bg-card p-2.5 sm:p-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="chat-message" className="text-xs font-medium text-muted">Pesan</label>
              {draft.length > 0 ? <span className="text-xs text-muted">{draft.length}/2000</span> : mentionPeople.length > 0 ? <span className="text-xs text-muted">Ketik @ untuk mention</span> : null}
            </div>
            <div className="flex items-end gap-2">
              <div className="relative min-w-0 flex-1">
                <textarea
                  ref={textareaRef}
                  id="chat-message"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-haspopup="listbox"
                  aria-expanded={mentionMenuOpen}
                  aria-controls={mentionMenuOpen ? "chat-mention-listbox" : undefined}
                  aria-activedescendant={mentionMenuOpen && mentionSuggestions[activeMentionIndex] ? `chat-mention-option-${activeMentionIndex}` : undefined}
                  rows={1}
                  className="min-h-11 max-h-28 w-full min-w-0 resize-none rounded-2xl border border-field bg-soft/40 px-3 py-2.5 text-sm leading-relaxed placeholder:text-muted focus-visible:outline-2 focus-visible:outline-steel"
                  maxLength={2000}
                  disabled={!overview || loading || messagesLoading}
                  placeholder="Tulis pesan… (Enter kirim, Shift+Enter baris baru)"
                  value={draft}
                  onChange={(event) => handleDraftChange(event.target.value, event.currentTarget.selectionStart ?? event.target.value.length)}
                  onKeyDown={handleDraftKeyDown}
                  onBlur={() => window.setTimeout(() => {
                    setActiveMention(null);
                    setActiveMentionIndex(0);
                  }, 150)}
                />
                {mentionMenuOpen ? (
                  <div id="chat-mention-listbox" role="listbox" aria-label="Saran mention" className="absolute bottom-full left-0 z-50 mb-2 max-h-40 w-full overflow-y-auto rounded-lg border border-line bg-card p-1">
                    {mentionSuggestions.length > 0 ? mentionSuggestions.map((person, index) => (
                      <button
                        key={person.id}
                        id={`chat-mention-option-${index}`}
                        type="button"
                        role="option"
                        aria-selected={index === activeMentionIndex}
                        tabIndex={-1}
                        onPointerDown={(event) => { if (event.pointerType === "mouse") event.preventDefault(); }}
                        onClick={() => chooseMention(person)}
                        className={`flex min-h-11 w-full items-center rounded-md px-2 text-left ${index === activeMentionIndex ? "bg-soft" : "hover:bg-soft"}`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{person.name}</span>
                          <span className="block truncate text-xs text-muted">{person.role}</span>
                        </span>
                      </button>
                    )) : (
                      <div role="option" aria-selected="false" aria-disabled="true" className="px-2 py-3 text-sm text-muted">
                        {mentionIds.length >= 12 ? "Maksimal 12 mention per pesan." : "Tidak ada orang yang cocok."}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
              <button type="submit" aria-label={sending ? "Mengirim pesan" : "Kirim pesan"} disabled={!draft.trim() || sending || !overview || loading || messagesLoading} className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg bg-steel px-3 text-sm font-semibold text-steel-ink disabled:opacity-50 sm:min-w-24">
                <Send className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{sending ? "Mengirim…" : "Kirim"}</span>
              </button>
            </div>
          </form>
        </section>

        <aside className={`min-w-0 space-y-3 lg:col-start-1 lg:row-start-1 lg:block ${mobileRoomOpen ? "hidden" : "block"}`} aria-label="Daftar percakapan dan kontak">
          <div className="rounded-2xl border border-line bg-card p-3 shadow-sm lg:hidden">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink">Pesan dan kontak</h2>
              {totalUnread > 0 ? <UnreadBadge count={totalUnread} /> : null}
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-soft p-1" role="group" aria-label="Pilih daftar chat">
              <button type="button" aria-pressed={activeList === "chats"} onClick={() => setActiveList("chats")} className={`min-h-10 rounded-lg text-xs font-semibold ${activeList === "chats" ? "bg-card text-steel shadow-sm" : "text-muted"}`}>Percakapan</button>
              <button type="button" aria-pressed={activeList === "people"} onClick={() => setActiveList("people")} className={`min-h-10 rounded-lg text-xs font-semibold ${activeList === "people" ? "bg-card text-steel shadow-sm" : "text-muted"}`}>Kontak</button>
            </div>
          </div>
          <section className={`rounded-2xl border border-line bg-card p-3 shadow-sm ${activeList === "people" ? "hidden lg:block" : ""}`} aria-label="Ruang chat">
            <h2 className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-muted">Ruang chat</h2>
            <div className="space-y-1">
              <button type="button" onClick={() => selectRoom({ kind: "general" })} aria-pressed={isSelectedRoom("general")} className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm ${isSelectedRoom("general") ? "bg-soft font-semibold" : "hover:bg-soft"}`}>
                <MessageCircle className="h-4 w-4 text-steel" aria-hidden="true" />
                <span className="flex-1">Umum · semua site</span>
                {overview?.generalRoomId && unread(overview.generalRoomId) > 0 ? <UnreadBadge count={unread(overview.generalRoomId)} /> : null}
              </button>
              <button type="button" onClick={() => selectRoom({ kind: "site" })} aria-pressed={isSelectedRoom("site")} className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm ${isSelectedRoom("site") ? "bg-soft font-semibold" : "hover:bg-soft"}`}>
                <Users className="h-4 w-4 text-steel" aria-hidden="true" />
                <span className="flex-1">Site · {overview?.site.nama ?? "aktif"}</span>
                {overview?.siteRoomId && unread(overview.siteRoomId) > 0 ? <UnreadBadge count={unread(overview.siteRoomId)} /> : null}
              </button>
            </div>
          </section>

          <section className="hidden rounded-2xl border border-line bg-card p-3 shadow-sm lg:block" aria-label="Sedang online">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Sedang online</h2>
              <span className="rounded-md bg-ok-bg px-2 py-0.5 text-xs font-medium text-ok">{overview?.onlineUsers.length ?? 0}</span>
            </div>
            {overview?.mayChooseOnlineSite ? (
              <label className="mt-2 block">
                <span className="sr-only">Pilih site untuk melihat pengguna aktif</span>
                <select value={onlineSite} onChange={(event) => setOnlineSite(event.target.value)} className="min-h-11 w-full rounded-lg border border-field bg-card px-3 text-sm">
                  {app.sites.map((site) => <option key={site.kode} value={site.kode}>{site.nama}</option>)}
                </select>
              </label>
            ) : null}
            <p className="mt-1 text-xs text-muted">{overview?.onlineSite.nama ?? overview?.site.nama}</p>
            {overview?.onlineUsers.length ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {overview.onlineUsers.map((person) => (
                  <li key={person.id} className="inline-flex max-w-full items-center gap-2 rounded-md bg-soft px-2.5 py-1.5 text-sm">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-ok" aria-hidden="true" />
                    <span className="max-w-40 truncate">{person.id === overview.selfId ? "Anda" : person.name}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-muted">Belum ada pengguna aktif dalam 75 detik terakhir.</p>}
          </section>

          <section className={`rounded-2xl border border-line bg-card p-3 shadow-sm ${activeList === "people" ? "hidden lg:block" : ""}`} aria-label="Pesan langsung">
            <div className="flex items-center justify-between gap-2 px-1 pb-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Pesan langsung</h2>
              <span className="text-xs text-muted">{conversations.length}</span>
            </div>
            {conversations.length ? (
              <ul className="space-y-1">
                {conversations.map((conversation) => (
                  <li key={conversation.roomId}>
                    <ConversationButton
                      conversation={conversation}
                      active={isSelectedRoom("dm", conversation.roomId)}
                      onClick={() => selectRoom({ kind: "dm", roomId: conversation.roomId, peerId: conversation.peerId, peerName: conversation.peerName })}
                    />
                  </li>
                ))}
              </ul>
            ) : <p className="px-1 py-2 text-sm text-muted">Belum ada percakapan langsung.</p>}
          </section>

          <section className={`rounded-2xl border border-line bg-card p-3 shadow-sm ${activeList === "chats" ? "hidden lg:block" : ""}`} aria-label="Orang di site ini">
            <div className="flex items-center gap-2 px-1 pb-2">
              <Users className="h-4 w-4 text-steel" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Orang di {overview?.site.nama ?? "site ini"}</h2>
            </div>
            <label className="sr-only" htmlFor="chat-contact-search">Cari orang</label>
            <input id="chat-contact-search" type="search" value={contactFilter} onChange={(event) => setContactFilter(event.target.value)} placeholder="Cari orang…" className="min-h-11 w-full rounded-lg border border-field bg-bg px-3 text-sm placeholder:text-muted" />
            <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
              {filteredPeople.map((person) => {
                const activeDm = conversations.find((item) => item.peerId === person.id);
                return (
                  <li key={person.id} className="flex min-h-12 items-center gap-2 rounded-lg px-2 hover:bg-soft">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-soft text-xs font-semibold text-steel" aria-hidden="true">{initials(person.name)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{person.name}</span>
                      <span className="block truncate text-xs text-muted">{person.role}</span>
                    </span>
                    <button type="button" onClick={() => void openDirectChat(person)} aria-label={`Pesan langsung ke ${person.name}`} title="Pesan langsung" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-steel hover:bg-bg">
                      {activeDm?.unread ? <UnreadBadge count={activeDm.unread} /> : <MessageCircle className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
              {filteredPeople.length === 0 ? <li className="px-2 py-3 text-sm text-muted">Tidak ada orang yang cocok.</li> : null}
            </ul>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={deleteDialogOpen}
        title={`Hapus obrolan dengan ${selectedPeerName} untuk kedua pihak?`}
        description={`Seluruh riwayat DM, mention, dan notifikasi dengan ${selectedPeerName} akan dihapus untuk Anda berdua. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus untuk keduanya"
        busy={deletingConversation}
        loadingText="Menghapus…"
        onOpenChange={setDeleteDialogOpen}
        onConfirm={() => { void deleteConversationForBoth(); }}
      />
    </div>
  );
}

function ConversationButton({ conversation, active, onClick }: { conversation: ChatConversation; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left ${active ? "bg-soft" : "hover:bg-soft"}`}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-soft text-xs font-semibold text-steel" aria-hidden="true">{initials(conversation.peerName)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{conversation.peerName}</span>
        <span className="block truncate text-xs text-muted">{conversation.lastMessage ?? "Mulai percakapan"}</span>
      </span>
      {conversation.unread > 0 ? <UnreadBadge count={conversation.unread} /> : null}
    </button>
  );
}

function UnreadBadge({ count }: { count: number }) {
  return <span className="inline-flex min-h-5 min-w-5 items-center justify-center rounded-md bg-steel px-1.5 text-xs font-semibold text-steel-ink" aria-label={`${count} pesan belum dibaca`}>{count > 99 ? "99+" : count}</span>;
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase("id-ID") ?? "").join("") || "?";
}

function findMentionTrigger(value: string, caret: number): MentionTrigger | null {
  const before = value.slice(0, caret);
  const match = /(^|[^\p{L}\p{N}_.@-])@([^\s@]*)$/u.exec(before);
  if (!match) return null;
  const query = match[2] ?? "";
  const start = caret - query.length - 1;
  let end = caret;
  while (end < value.length && !/[\s@]/u.test(value[end] ?? "")) end += 1;
  return { start, end, query };
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(date);
}
