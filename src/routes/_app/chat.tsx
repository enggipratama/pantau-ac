import { EmptyState } from "@/components/empty-state";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MessagesSquare as PageIcon } from "lucide-react";
import { Message } from "@/components/ui/message";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { ReactionRow } from "@/components/chat-reactions";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/alert";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Bell, ChevronDown, ChevronRight, Copy, CornerUpLeft, Edit3, Ellipsis, MessageCircle, Search, Send, SmilePlus, Trash2, Users, X } from "lucide-react";
import { useAppContext } from "@/lib/role";
import { Button } from "@/components/button";
import { btnSecondary, buttonClass } from "@/lib/button-style";
import { ChipRow, Modal, RoleBadge, Toolbar } from "@/components/ui";
import { HeaderChip, PageHeader } from "@/components/page-header";
import { SelectField } from "@/components/select-field";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { ChatCustomBadgeChip } from "@/components/chat-custom-badge";
import { UserAvatar } from "@/components/profile-editor";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  deleteDirectChat,
  deleteChatMessage,
  editChatMessage,
  toggleChatReaction,
  getChatMessages,
  getChatOverview,
  setActivityLocationSharing,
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
  const [firstUnreadId, setFirstUnreadId] = useState<number | null>(null);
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
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [onlineFilter, setOnlineFilter] = useState("");
  const [activityDetail, setActivityDetail] = useState<string | null>(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [messageSearch, setMessageSearch] = useState("");
  const [messageMenu, setMessageMenu] = useState<number | null>(null);
  const [reactionMenu, setReactionMenu] = useState<number | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [confirmMessageDelete, setConfirmMessageDelete] = useState<{ id: number; scope: "mine" | "all" } | null>(null);
  const [messageBusy, setMessageBusy] = useState(false);
  const [deletingConversation, setDeletingConversation] = useState(false);
  const [problem, setProblem] = useState("");
  const messageBox = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    document.documentElement.classList.toggle("chat-list-scroll", !mobileRoomOpen);
    return () => document.documentElement.classList.remove("chat-list-scroll");
  }, [mobileRoomOpen]);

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
    setFirstUnreadId(null);
    messagesRef.current = [];
    setDeleteDialogOpen(false);
    setOnlineOpen(false);
    setReplyingTo(null);
    setEditing(null);
    setMessageMenu(null);
    setMessageSearch("");
    setSearchOpen(false);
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
    }, 30000);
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
    setFirstUnreadId(null);
    messagesRef.current = [];
    setDraft("");
    setMentionIds([]);
    setActiveMention(null);
    setActiveMentionIndex(0);
    setReplyingTo(null);
    setEditing(null);
    setMessageMenu(null);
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
        setFirstUnreadId(result.messages.find((message) => message.isUnread)?.id ?? null);
        if (mobileRoomOpen || window.matchMedia("(min-width: 1024px)").matches) await markChatRead({ data: { site: siteCode, roomId } }).catch(() => undefined);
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
          && messagesRef.current.every((message, index) => JSON.stringify(message) === JSON.stringify(result.messages[index]));
        if (sameSnapshot) return;
        messagesRef.current = result.messages;
        setMessages(result.messages);
        setFirstUnreadId((previous) => previous ?? result.messages.find((message) => message.isUnread)?.id ?? null);
        if (mobileRoomOpen || window.matchMedia("(min-width: 1024px)").matches) await markChatRead({ data: { site: siteCode, roomId } }).catch(() => undefined);
        document.dispatchEvent(new Event("mektek:chat-read"));
        await refreshOverview();
      } catch {
        await recoverDeletedDm();
      }
    }, 15000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [onlineSite, refreshOverview, selection.kind, siteCode, roomId, mobileRoomOpen]);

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
  const mentionPeople = useMemo<ChatPerson[]>(() => selection.kind === "general" ? (overview?.generalPeople ?? []) : selection.kind === "site" ? (overview?.sitePeople ?? []) : [], [overview, selection]);
  const filteredPeople = useMemo(() => {
    const query = contactFilter.trim().toLocaleLowerCase("id-ID");
    return (overview?.sitePeople ?? []).filter((person) => !query || person.name.toLocaleLowerCase("id-ID").includes(query)).sort((a,b)=>Number(Boolean(b.online))-Number(Boolean(a.online)) || (b.lastSeenAt ?? "").localeCompare(a.lastSeenAt ?? "") || a.name.localeCompare(b.name));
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
    setReplyingTo(null);
    setEditing(null);
    setMessageMenu(null);
    setMessageSearch("");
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

  async function refreshMessages() {
    if (!roomId || !siteCode) return;
    const result = await getChatMessages({ data: { site: siteCode, roomId } });
    messagesRef.current = result.messages;
    setMessages(result.messages);
    await refreshOverview();
  }
  async function messageAction(action: () => Promise<unknown>, message: string, clearDraft = false) {
    if (messageBusy) return;
    setMessageBusy(true);
    try {
      await action();
      await refreshMessages();
      setMessageMenu(null);
      setReactionMenu(null);
      setConfirmMessageDelete(null);
      if (clearDraft) { setDraft(""); setEditing(null); setReplyingTo(null); }
      showToast(message);
    } catch { showErrorToast("Aksi pesan gagal. Silakan coba lagi."); }
    finally { setMessageBusy(false); }
  }

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roomId || !draft.trim() || sending) return;
    const body = draft.trim();
    if (editing) {
      await messageAction(() => editChatMessage({ data: { site: siteCode, roomId, messageId: editing.id, body } }), "Pesan berhasil diedit.", true);
      return;
    }
    const roomMentions = mentionIds.filter((id) => {
      const person = mentionPeople.find((entry) => entry.id === id);
      return person && body.includes(`@${person.name}`);
    });
    setSending(true);
    try {
      await sendChatMessage({ data: { site: siteCode, roomId, body, mentionUserIds: roomMentions, replyToId: replyingTo?.id ?? null } });
      setDraft("");
      setMentionIds([]);
      setActiveMention(null);
      setActiveMentionIndex(0);
      setReplyingTo(null);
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
  const onlineIds = new Set(overview?.onlineUsers.map((p) => p.id) ?? []);
  const onlineOthers = overview ? overview.onlineUsers.filter((person) => person.id !== overview.selfId).length : null;
  const onlineLabel = onlineOthers == null ? "Memuat…" : `Online sekarang: ${onlineOthers.toLocaleString("id-ID")} orang lain`;
  const chatLoading = !overview || loading;
  const filteredMessages = messages.filter((m) => !messageSearch.trim() || `${m.body} ${m.senderName}`.toLocaleLowerCase("id-ID").includes(messageSearch.trim().toLocaleLowerCase("id-ID")));
  const onlineFiltered = (overview?.activityUsers ?? []).filter((p) => !onlineFilter.trim() || p.name.toLocaleLowerCase("id-ID").includes(onlineFilter.trim().toLocaleLowerCase("id-ID")));

  return (
    <div className={`chat-root flex h-full min-h-0 min-w-0 flex-col gap-2 overflow-hidden md:pb-0 ${mobileRoomOpen?"pb-[calc(3.5rem+env(safe-area-inset-bottom))]":"pb-2"}`}>
      <PageHeader
        icon={PageIcon}
        title="Chat tim"
        description="Umum, site, dan pribadi."
        className={`shrink-0 ${mobileRoomOpen ? "hidden lg:flex" : ""}`}
        actions={(
          <span className="flex w-full min-w-0 flex-wrap items-stretch gap-1.5 sm:w-auto">
            <HeaderChip className="min-h-9 justify-center whitespace-nowrap">
              <span className="inline-flex items-center gap-1.5" aria-live="polite">
                <Bell className="h-3.5 w-3.5 shrink-0 text-steel" aria-hidden="true" />
                {!overview ? <span>Memuat…</span> : totalUnread > 0 ? <span className="font-bold tabular-nums text-steel">{totalUnread.toLocaleString("id-ID")} pesan baru</span> : <span>Terbaca</span>}
              </span>
            </HeaderChip>
            <HeaderChip className="min-h-9 justify-center whitespace-normal text-center leading-tight">{overview ? <><span className="font-semibold tabular-nums text-ink">{onlineLabel}</span> · {overview.site.nama}</> : <span className="font-semibold text-ink">Memuat…</span>}</HeaderChip>
          </span>
        )}
      />

      {problem ? <Alert tone="danger" title="Chat belum tersedia" compact>{problem}</Alert> : null}

      <div className={`chat-content-grid flex min-h-0 min-w-0 flex-1 flex-col gap-2 lg:grid lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden ${mobileRoomOpen ? "overflow-hidden" : "overflow-y-auto overscroll-contain"} lg:grid-cols-[minmax(17rem,20rem)_minmax(0,1fr)] lg:items-stretch xl:grid-cols-[minmax(18rem,21rem)_minmax(0,1fr)]`}>
        <Card className={`chat-conversation-panel !h-full !min-h-0 !min-w-0 !p-0 flex-col overflow-hidden lg:col-start-2 lg:row-start-1 lg:flex ${mobileRoomOpen ? "flex" : "hidden"}`} aria-label="Percakapan">
          <div className="flex min-h-12 shrink-0 items-center gap-2 border-b border-line bg-card px-3 py-2">
            <button type="button" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-steel hover:bg-soft lg:hidden" aria-label="Kembali ke daftar chat" onClick={() => setMobileRoomOpen(false)}><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>
            <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-soft text-steel sm:flex" aria-hidden="true">{selection.kind === "dm" ? <MessageCircle className="h-4 w-4" /> : <Users className="h-4 w-4" />}</span>
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-[15px] font-semibold leading-snug text-ink" title={chatLoading ? "Memuat…" : roomTitle}>{chatLoading ? "Memuat…" : roomTitle}</h2>
              <p className="break-words text-[11px] leading-snug text-muted">
                {chatLoading ? "Memuat percakapan…" : selection.kind === "general" ? "Semua site" : selection.kind === "site" ? overview?.site.nama : "Pesan pribadi"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-line bg-soft/60 p-0.5">
              {overview ? <button type="button" onClick={() => setOnlineOpen(true)} aria-label={`Lihat siapa saja. ${onlineLabel}`} title={onlineLabel} className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-lg border border-ok/20 bg-card px-2 text-[11px] font-semibold text-ok hover:bg-ok-bg/70"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ok"/>{onlineOthers ?? "…"}<span className="hidden sm:inline">online</span> <ChevronDown className="h-3 w-3"/></button> : null}
              <button type="button" aria-label="Cari pesan" title="Cari pesan" aria-pressed={searchOpen} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-steel hover:bg-card" onClick={() => setSearchOpen((v) => !v)}><Search className="h-4 w-4" /></button>
              {selection.kind === "dm" ? (
                <Button type="button" variant="dangerText" onClick={() => setDeleteDialogOpen(true)} className="inline-flex !min-h-9 !min-w-9 md:!min-h-8 md:!min-w-8 items-center justify-center gap-1 !px-1.5 hover:bg-card" aria-label={`Hapus percakapan dengan ${selectedPeerName}`}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Hapus</span>
                </Button>
              ) : null}
            </div>
          </div>


          {searchOpen ? (
            <div className="shrink-0 border-b border-line bg-soft/40 px-3 py-2">
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <div className="relative min-w-0">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <Input type="search" value={messageSearch} onChange={(e) => setMessageSearch(e.target.value)} placeholder="Cari pesan" aria-label="Cari di 60 pesan terbaru" className="h-9 min-w-0 w-full rounded-lg border border-field bg-card pl-9 pr-3 text-sm md:h-8" />
                </div>
                <button type="button" aria-label="Tutup pencarian" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-muted hover:bg-soft hover:text-ink md:h-8 md:w-8" onClick={() => { setSearchOpen(false); setMessageSearch(""); }}><X className="h-4 w-4 shrink-0"/></button>
              </div>
              {messageSearch.trim() ? (
                <ChipRow className="mt-2" label="Filter pesan aktif">
                  <span className="inline-flex min-h-9 items-center rounded-lg border border-line bg-card px-2.5 text-xs font-medium text-muted md:min-h-8"><span className="font-bold tabular-nums text-ink">{filteredMessages.length}</span>&nbsp;cocok</span>
                  <button type="button" onClick={() => setMessageSearch("")} className={btnSecondary} aria-label="Hapus kata cari" title="Hapus kata cari">Atur ulang <X className="size-4" aria-hidden="true" /></button>
                </ChipRow>
              ) : null}
            </div>
          ) : null}
          <div ref={messageBox} className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain bg-bg px-3 py-2.5" aria-live="polite" aria-label="Riwayat pesan">
            {(loading && !overview) || messagesLoading ? (
              <div role="status" aria-label="Memuat chat" className="mx-auto grid w-full max-w-3xl gap-4 py-3 lg:max-w-4xl">
                <p className="text-center text-xs font-medium text-muted">Memuat percakapan…</p>
                <div className="flex items-start gap-2"><Skeleton className="h-8 w-8 rounded-full" /><div className="space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-14 w-48 rounded-2xl sm:w-64" /></div></div>
                <div className="ml-auto space-y-2"><Skeleton className="ml-auto h-3 w-16" /><Skeleton className="h-12 w-40 rounded-2xl sm:w-56" /></div>
                <div className="flex items-start gap-2"><Skeleton className="h-8 w-8 rounded-full" /><div className="space-y-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-12 w-44 rounded-2xl" /></div></div>
              </div>
            ) : null}
            {!messagesLoading && filteredMessages.length === 0 ? (
              <div className="m-auto w-full max-w-md rounded-2xl border border-line bg-card p-3 text-left">
                <p className="text-sm font-semibold text-ink">{messageSearch ? "Tidak ada pesan yang cocok." : "Belum ada pesan di ruang ini."}</p>
                <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-muted">
                  <li>{messageSearch ? "Ubah kata cari, atau tutup pencarian untuk melihat semua pesan." : "Tulis pesan pertama di kotak bawah, lalu tekan Kirim pesan."}</li>
                  <li>Enter untuk kirim · Shift+Enter baris baru · ketik @ untuk menyebut orang.</li>
                  <li>Pesan baru yang belum dibaca ditandai garis pemisah dan angka pesan belum dibaca di menu Chat.</li>
                </ul>
              </div>
            ) : null}
            {!messagesLoading && !chatLoading ? filteredMessages.map((message, index) => {
              const mine = message.senderId === overview?.selfId;
              const prev = filteredMessages[index - 1];
              const showDate = !prev || new Date(prev.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
              const grouped = Boolean(prev && !showDate && prev.senderId === message.senderId
                && new Date(message.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000);
              return <div key={message.id} className="mx-auto w-full min-w-0 max-w-3xl lg:max-w-4xl">
                {showDate ? <div className="my-2 flex items-center gap-2 text-center text-[11px] text-muted"><span className="h-px flex-1 bg-line"/><time className="rounded-md bg-soft px-2 py-0.5 font-medium" dateTime={message.createdAt}>{formatDay(message.createdAt)}</time><span className="h-px flex-1 bg-line"/></div> : null}
                {firstUnreadId === message.id ? <div className="my-2 flex items-center gap-2 text-center text-[11px] font-semibold text-steel"><span className="h-px flex-1 bg-steel/30"/><span className="rounded-md bg-steel/10 px-2 py-0.5">Pesan belum dibaca</span><span className="h-px flex-1 bg-steel/30"/></div> : null}
                <Message own={mine} className={grouped ? "mt-0.5" : "mt-2"}>
                  {!mine ? grouped ? <span className="h-8 w-8 shrink-0" aria-hidden="true" /> : <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-soft text-[11px] font-bold text-steel"><UserAvatar name={message.senderName} image={overview?.generalPeople.find((person) => person.id === message.senderId)?.image ?? null} size="sm"/>{onlineIds.has(message.senderId) ? <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-ok"/> : null}</span> : null}
                  <div className={`flex min-w-0 flex-1 flex-col ${mine ? "items-end" : "items-start"}`}>
                    {!grouped ? <div className={`mb-1 flex min-w-0 max-w-full items-center gap-2 text-[11px] text-muted ${mine ? "justify-end" : ""}`}>
                      <span className="min-w-0 break-words font-semibold text-ink" title={message.senderName}>{`@${message.senderName}`}</span>
                      <time className="shrink-0 text-[11px]" dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                      {message.editedAt ? <span className="shrink-0 text-[11px]">· diedit</span> : null}
                    </div> : null}
                    {!grouped ? <div className={`mb-1.5 flex min-w-0 max-w-full flex-wrap items-center gap-1 ${mine ? "justify-end" : ""}`} aria-label="Label pengguna">
                      <RoleBadge role={normalizeRole(message.senderRole)} className="max-w-[8.5rem]"/>
                      {(message.customBadges ?? []).slice(0, 2).map((badge) => <ChatCustomBadgeChip key={badge.id} badge={badge}/>)}
                    </div> : null}
                    <Bubble align={mine ? "end" : "start"} variant={mine ? "default" : "secondary"} className="min-w-0 max-w-[min(88%,32rem)] lg:max-w-[min(88%,36rem)]" title={grouped ? `${message.senderName} · ${formatTime(message.createdAt)}` : undefined}>
                      <BubbleContent align={mine ? "end" : "start"} variant={mine ? "default" : "secondary"} className={`px-3 py-2 ${grouped ? (mine ? "rounded-tr-md" : "rounded-tl-md") : ""}`}>
                      {message.replyToId ? <div className={`mb-2 rounded-lg border-l-2 p-2 text-[11px] ${mine ? "border-white/70 bg-white/15" : "border-steel bg-soft"}`}><span className="block font-semibold">{message.replyToName ?? "Pesan sebelumnya"}</span><span className="line-clamp-2 break-words opacity-80" title={message.replyToBody ?? undefined}>{message.replyToBody ?? "Pesan tidak tersedia"}</span></div> : null}
                      <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm leading-relaxed"><HighlightedText body={message.body} people={overview?.generalPeople ?? []} ownName={app.user.name}/></p>
                      </BubbleContent>
                    </Bubble>
                      {message.reactions?.length ? <ReactionRow reactions={message.reactions} align={mine ? "end" : "start"} disabled={messageBusy} onToggle={(emoji) => { if (roomId) void messageAction(() => toggleChatReaction({ data: { site: siteCode, roomId, messageId: message.id, emoji } }), "Reaksi diperbarui."); }} /> : null}
                    <div className={`mt-0.5 flex items-center gap-0.5 rounded-lg border border-line bg-card px-0.5 ${mine ? "justify-end" : ""}`}>
                      <button type="button" aria-label="Balas pesan" title="Balas" onClick={() => { setReplyingTo(message); setEditing(null); textareaRef.current?.focus(); }} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-steel"><CornerUpLeft className="h-3.5 w-3.5"/></button>
                      <Popover open={reactionMenu === message.id} onOpenChange={(open) => { setReactionMenu(open ? message.id : null); if (open) setMessageMenu(null); }}>
                        <PopoverTrigger asChild><button type="button" aria-label="Beri reaksi" title="Reaksi" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-steel"><SmilePlus className="h-3.5 w-3.5"/></button></PopoverTrigger>
                        <PopoverContent side="top" align={mine ? "end" : "start"} sideOffset={6} className="grid w-auto max-w-[calc(100vw-2rem)] grid-cols-5 gap-1 rounded-2xl p-2">
                          {(["👍","❤️","👏","✅","😂"] as const).map((emoji) => <button type="button" key={emoji} disabled={messageBusy} aria-label={`Reaksi ${emoji}`} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-soft/40 text-lg hover:bg-soft" onClick={() => { setReactionMenu(null); if (roomId) void messageAction(() => toggleChatReaction({ data: { site: siteCode, roomId, messageId: message.id, emoji } }), "Reaksi diperbarui."); }}>{emoji}</button>)}
                        </PopoverContent>
                      </Popover>
                      <Popover open={messageMenu === message.id} onOpenChange={(open) => { setMessageMenu(open ? message.id : null); if (open) setReactionMenu(null); }}>
                        <PopoverTrigger asChild><button type="button" aria-label="Opsi pesan" title="Opsi pesan" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-steel"><Ellipsis className="h-4 w-4"/></button></PopoverTrigger>
                        <PopoverContent side="top" align={mine ? "end" : "start"} sideOffset={6} className="w-52 max-w-[calc(100vw-2rem)] space-y-1 rounded-2xl p-2 text-[13px]">
                          <button type="button" className="flex min-h-9 md:min-h-8 w-full items-center gap-2 rounded-xl border border-line bg-soft/30 px-2 py-1.5 text-left hover:bg-soft" onClick={() => { void navigator.clipboard.writeText(message.body).then(() => showToast("Pesan disalin.")).catch(() => showErrorToast("Gagal menyalin.")); setMessageMenu(null); }}><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-soft text-steel"><Copy className="h-3.5 w-3.5"/></span><span className="min-w-0 flex-1 font-medium">Salin</span><ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true"/></button>
                          <button type="button" className="flex min-h-9 md:min-h-8 w-full items-center gap-2 rounded-xl border border-line bg-soft/30 px-2 py-1.5 text-left hover:bg-soft" onClick={() => { setReplyingTo(message); setEditing(null); setMessageMenu(null); textareaRef.current?.focus(); }}><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-soft text-steel"><CornerUpLeft className="h-3.5 w-3.5"/></span><span className="min-w-0 flex-1 font-medium">Balas</span><ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true"/></button>
                          {mine ? <button type="button" className="flex min-h-9 md:min-h-8 w-full items-center gap-2 rounded-xl border border-line bg-soft/30 px-2 py-1.5 text-left hover:bg-soft" onClick={() => { setEditing(message); setReplyingTo(null); setDraft(message.body); setMessageMenu(null); textareaRef.current?.focus(); }}><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-soft text-steel"><Edit3 className="h-3.5 w-3.5"/></span><span className="min-w-0 flex-1 font-medium">Ubah</span><ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true"/></button> : null}
                          <button type="button" className="flex min-h-9 md:min-h-8 w-full items-center gap-2 rounded-xl border border-line bg-soft/30 px-2 py-1.5 text-left text-danger hover:bg-danger-bg" aria-label="Hapus untuk saya" onClick={() => { setConfirmMessageDelete({ id: message.id, scope: "mine" }); setMessageMenu(null); }}><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-danger-bg text-danger"><Trash2 className="h-3.5 w-3.5"/></span><span className="min-w-0 flex-1 font-medium">Hapus (saya)</span><ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true"/></button>
                          {(mine || app.user.globalRole === "superadmin") ? <button type="button" className="flex min-h-9 md:min-h-8 w-full items-center gap-2 rounded-xl border border-line bg-soft/30 px-2 py-1.5 text-left text-danger hover:bg-danger-bg" aria-label="Hapus untuk semua" onClick={() => { setConfirmMessageDelete({ id: message.id, scope: "all" }); setMessageMenu(null); }}><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-danger-bg text-danger"><Trash2 className="h-3.5 w-3.5"/></span><span className="min-w-0 flex-1 font-medium">{mine ? "Hapus (semua)" : "Hapus (semua)"}</span><ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true"/></button> : null}
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>
                </Message>
              </div>;
            }) : null}
          </div>

          <form onSubmit={submitMessage} className="sticky bottom-0 z-10 shrink-0 border-t border-line bg-card px-3 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-2.5">
            {replyingTo || editing ? <div className="mx-auto mb-2 flex w-full max-w-3xl lg:max-w-4xl items-center justify-between gap-2 rounded-lg border-l-2 border-steel bg-soft px-3 py-2 text-xs"><span className="min-w-0 truncate" title={editing ? "Mengubah pesan" : `Membalas ${replyingTo?.senderName}: ${replyingTo?.body}`}>{editing ? "Mengubah pesan" : `Membalas ${replyingTo?.senderName}: ${replyingTo?.body}`}</span><button type="button" aria-label="Batalkan" onClick={() => { setEditing(null); setReplyingTo(null); setDraft(""); }} className="-my-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-card hover:text-ink"><X className="h-4 w-4"/></button></div> : null}
            <div aria-busy={chatLoading || messagesLoading} className={`mx-auto flex w-full min-w-0 max-w-3xl lg:max-w-4xl items-end gap-2 rounded-2xl border border-line p-2 ${chatLoading || messagesLoading ? "bg-soft/70" : "bg-soft/40"}`}>
              <div className="relative min-w-0 flex-1">
                <Textarea
                  ref={textareaRef}
                  id="chat-message"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-haspopup="listbox"
                  aria-expanded={mentionMenuOpen}
                  aria-controls={mentionMenuOpen ? "chat-mention-listbox" : undefined}
                  aria-activedescendant={mentionMenuOpen && mentionSuggestions[activeMentionIndex] ? `chat-mention-option-${activeMentionIndex}` : undefined}
                  rows={1}
                  className="block h-9 min-h-9 max-h-24 w-full min-w-0 resize-none overflow-y-auto rounded-xl border border-field bg-card px-3 py-1.5 md:h-8 md:min-h-8 md:py-1 text-[16px] leading-5 placeholder:text-muted focus-visible:outline-2 focus-visible:outline-steel disabled:cursor-not-allowed disabled:border-line disabled:bg-soft disabled:text-muted disabled:opacity-70 sm:text-sm"
                  maxLength={2000}
                  disabled={!overview || loading || messagesLoading}
                  placeholder={chatLoading || messagesLoading ? "Memuat percakapan…" : editing ? "Ubah pesan" : replyingTo ? "Tulis balasan" : "Tulis pesan"}
                  value={draft}
                  onChange={(event) => handleDraftChange(event.target.value, event.currentTarget.selectionStart ?? event.target.value.length)}
                  onKeyDown={handleDraftKeyDown}
                  onBlur={() => window.setTimeout(() => {
                    setActiveMention(null);
                    setActiveMentionIndex(0);
                  }, 150)}
                />
                {mentionMenuOpen ? (
                  <div id="chat-mention-listbox" role="listbox" aria-label="Saran sebutan" className="absolute bottom-full left-0 z-50 mb-2 max-h-56 w-full space-y-1 overflow-y-auto rounded-2xl border border-line bg-card p-2 shadow-lg">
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
                        className={`flex min-h-9 w-full min-w-0 items-center gap-2 rounded-xl border px-2 py-1.5 text-left md:min-h-8 ${index === activeMentionIndex ? "border-steel/30 bg-soft" : "border-line bg-soft/30 hover:bg-soft"}`}
                      >
                        <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-soft text-[11px] font-bold text-steel" aria-hidden="true"><UserAvatar name={person.name} image={person.image} size="sm"/>{person.online ? <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-ok"/> : null}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-[13px] font-medium" title={person.name}>{person.name}</span>
                          <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1 text-[11px] text-muted"><RoleBadge role={normalizeRole(person.role)} className="max-w-[8.5rem]"/><span className="min-w-0 break-words">{person.online ? "Online sekarang" : person.lastSeenAt ? `Terakhir aktif: ${activityTime(person.lastSeenAt)}` : "Terakhir aktif: belum tercatat"}</span></span>
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true"/>
                      </button>
                    )) : (
                      <div role="option" aria-selected="false" aria-disabled="true" className="px-2 py-3 text-sm text-muted">
                        {mentionIds.length >= 12 ? "Maksimal 12 sebutan per pesan." : "Tidak ada orang yang cocok."}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
              <button type="submit" aria-label={sending ? "Mengirim pesan" : "Kirim pesan"} disabled={!draft.trim() || sending || !overview || loading || messagesLoading} className={buttonClass("primary", { className: "h-9 w-9 shrink-0 self-end px-0 disabled:cursor-not-allowed disabled:border-line disabled:bg-soft disabled:text-muted disabled:opacity-100 disabled:hover:brightness-100 sm:w-auto sm:px-3 md:h-8" })}>
                <Send className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{editing ? "Simpan pesan" : sending ? "Mengirim…" : "Kirim pesan"}</span>
              </button>
            </div>
            <div className="mx-auto mt-1.5 hidden w-full max-w-3xl lg:max-w-4xl items-center justify-between gap-2 text-[11px] text-muted sm:flex"><span className="min-w-0 truncate">Enter kirim · Shift+Enter baris baru · @ sebut</span><span className="shrink-0 tabular-nums">Maks. 2.000</span></div>
          </form>
        </Card>

        <aside className={`min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-card max-lg:shrink-0 lg:h-full lg:col-start-1 lg:row-start-1 lg:flex ${mobileRoomOpen ? "hidden" : "flex"}`} aria-label="Daftar percakapan dan kontak">
          <div className="shrink-0 border-b border-line px-3 py-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="break-words text-[15px] font-semibold leading-snug text-ink">Ruang &amp; kontak</h2>
                <p className="break-words text-[11px] leading-snug text-muted" title={overview?.site.nama ?? "Memuat…"}>{overview?.site.nama ?? "Memuat…"}</p>
              </div>
              {totalUnread > 0 ? <UnreadBadge count={totalUnread} /> : null}
            </div>
            <div className="mt-2 grid w-full grid-cols-2 gap-1 rounded-xl bg-soft p-1 lg:hidden" role="group" aria-label="Pilih daftar chat">
              <button type="button" aria-pressed={activeList === "chats"} onClick={() => setActiveList("chats")} className={`min-h-9 min-w-0 truncate rounded-lg px-2 text-[13px] font-semibold ${activeList === "chats" ? "bg-card text-steel" : "text-muted"}`}>Percakapan</button>
              <button type="button" aria-pressed={activeList === "people"} onClick={() => setActiveList("people")} className={`min-h-9 min-w-0 truncate rounded-lg px-2 text-[13px] font-semibold ${activeList === "people" ? "bg-card text-steel" : "text-muted"}`}>Kontak</button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain max-lg:overflow-visible">
            <section className={`border-b border-line px-3 py-2 ${activeList === "people" ? "hidden lg:block" : ""}`} aria-label="Ruang chat">
              <div className="flex items-center justify-between gap-2 pb-2">
                <h2 className="text-[13px] font-semibold text-ink">Ruang chat</h2>
                <span className="rounded-md bg-soft px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted">2 ruang</span>
              </div>
              <div className="space-y-1">
                <button type="button" onClick={() => selectRoom({ kind: "general" })} aria-pressed={isSelectedRoom("general")} className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left ${isSelectedRoom("general") ? "bg-soft" : "hover:bg-soft"}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-steel ${isSelectedRoom("general") ? "bg-card" : "bg-soft"}`} aria-hidden="true"><MessageCircle className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold text-ink" title="Umum">Umum</span>
                    <span className="block break-words text-xs text-muted">Semua site</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    {overview?.generalRoomId && unread(overview.generalRoomId) > 0 ? <UnreadBadge count={unread(overview.generalRoomId)} /> : isSelectedRoom("general") ? <span className="h-2 w-2 rounded-full bg-steel" aria-hidden="true" /> : null}
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/>
                  </span>
                </button>
                <button type="button" onClick={() => selectRoom({ kind: "site" })} aria-pressed={isSelectedRoom("site")} className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left ${isSelectedRoom("site") ? "bg-soft" : "hover:bg-soft"}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-steel ${isSelectedRoom("site") ? "bg-card" : "bg-soft"}`} aria-hidden="true"><Users className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold text-ink" title={overview?.site.nama ?? "Memuat…"}>{overview?.site.nama ?? "Memuat…"}</span>
                    <span className="block break-words text-xs text-muted">Ruang site</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    {overview?.siteRoomId && unread(overview.siteRoomId) > 0 ? <UnreadBadge count={unread(overview.siteRoomId)} /> : isSelectedRoom("site") ? <span className="h-2 w-2 rounded-full bg-steel" aria-hidden="true" /> : null}
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"/>
                  </span>
                </button>
              </div>
            <p className="px-3 pb-2 text-[11px] text-muted lg:hidden">Gulir ke bawah untuk pesan langsung dan kontak.</p>
            </section>

            <button type="button" onClick={() => setOnlineOpen(true)} className="hidden min-h-12 w-full min-w-0 items-center justify-between gap-2 border-b border-line px-3 py-2 text-left hover:bg-soft lg:flex">
              <span className="flex min-w-0 items-center gap-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ok-bg" aria-hidden="true"><span className="h-2 w-2 rounded-full bg-ok"/></span>
                <span className="min-w-0">
                  <span className="block break-words text-sm font-semibold text-ink">{onlineLabel}</span>
                  <span className="block break-words text-xs text-muted">{overview?.onlineSite.nama ?? "Site"}</span>
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-ok-bg px-2 py-1 text-xs font-semibold tabular-nums text-ok" aria-hidden="true"><ChevronDown className="h-3 w-3"/></span>
            </button>
            <section className={`border-b border-line px-3 py-2 ${activeList === "people" ? "hidden lg:block" : ""}`} aria-label="Pesan langsung">
              <div className="flex items-center justify-between gap-2 pb-2">
                <h2 className="text-[13px] font-semibold text-ink">Pesan langsung</h2>
                <span className="rounded-md bg-soft px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted">{overview ? `${conversations.length.toLocaleString("id-ID")} percakapan` : "Memuat…"}</span>
              </div>
              {conversations.length ? (
                <ul className="space-y-1">
                  {conversations.map((conversation) => (
                    <li key={conversation.roomId}>
                      <ConversationButton
                        conversation={conversation}
                         online={onlineIds.has(conversation.peerId)}
                        active={isSelectedRoom("dm", conversation.roomId)}
                        onClick={() => selectRoom({ kind: "dm", roomId: conversation.roomId, peerId: conversation.peerId, peerName: conversation.peerName })}
                      />
                    </li>
                  ))}
                </ul>
              ) : !overview ? <div role="status" aria-label="Memuat pesan langsung" className="space-y-1.5 py-1"><Skeleton className="h-11 w-full"/><Skeleton className="h-11 w-full"/></div> : <p className="rounded-lg bg-soft/50 px-2.5 py-2 text-xs leading-relaxed text-muted">Belum ada percakapan langsung. Pilih orang pada daftar kontak di bawah untuk mulai chat pribadi.</p>}
            </section>

            <section className={`px-3 py-2 ${activeList === "chats" ? "hidden lg:block" : ""}`} aria-label="Orang di site ini">
              <div className="flex items-center justify-between gap-2 pb-2">
                <h2 className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink"><Users className="h-4 w-4 shrink-0 text-steel" aria-hidden="true" /><span className="min-w-0 break-words">{overview ? `Orang di ${overview.site.nama}` : "Orang di site ini"}</span></h2>
                <span className="shrink-0 rounded-md bg-soft px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted">{overview ? `${filteredPeople.length.toLocaleString("id-ID")} orang` : "Memuat…"}</span>
              </div>
              <Toolbar
                search={(
                  <div className="relative min-w-0">
                    <label className="sr-only" htmlFor="chat-contact-search">Cari orang</label>
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                    <Input id="chat-contact-search" type="search" value={contactFilter} onChange={(event) => setContactFilter(event.target.value)} placeholder="Cari orang" className="h-9 w-full rounded-lg border border-field bg-bg pl-9 pr-3 text-sm placeholder:text-muted md:h-8" />
                  </div>
                )}
              />
              {contactFilter.trim() ? (
                <ChipRow className="mt-2" label="Filter kontak aktif">
                  <span className="inline-flex min-h-9 items-center rounded-lg border border-line bg-card px-2.5 text-xs font-medium text-muted md:min-h-8"><span className="font-bold tabular-nums text-ink">{filteredPeople.length}</span>&nbsp;cocok</span>
                  <button type="button" onClick={() => setContactFilter("")} className={btnSecondary} aria-label="Hapus kata cari" title="Hapus kata cari">Atur ulang <X className="size-4" aria-hidden="true" /></button>
                </ChipRow>
              ) : null}
              <ul className="mt-1.5 space-y-0.5">
                {filteredPeople.map((person) => {
                  const activeDm = conversations.find((item) => item.peerId === person.id);
                  return (
                    <li key={person.id} className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-soft">
                      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-soft text-xs font-semibold text-steel" aria-hidden="true"><UserAvatar name={person.name} image={person.image} size="sm"/>{person.online ? <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-ok"/> : null}</span>
                      <button type="button" className="min-h-9 min-w-0 flex-1 py-1 text-left" aria-expanded={activityDetail===person.id} onClick={()=>setActivityDetail(activityDetail===person.id?null:person.id)}>
                        <span className="flex min-w-0 flex-wrap items-center gap-1"><span className="min-w-0 break-words text-sm font-medium text-ink" title={person.name}>{person.name}</span><RoleBadge role={normalizeRole(person.role)} className="max-w-[8.5rem]"/></span>
                        <span className="block break-words text-[11px] leading-snug text-muted">{person.city ? person.city + " · " : ""}{person.online ? "Online sekarang" : person.lastSeenAt ? `Terakhir aktif: ${activityTime(person.lastSeenAt)}` : "Terakhir aktif: belum tercatat"}</span>
                        {activityDetail===person.id ? <span className="block text-[11px] text-muted">Terakhir masuk: {activityTime(person.lastLoginAt)}<br/>Terakhir aktif: {activityTime(person.lastSeenAt)}</span> : null}
                      </button>
                      <button type="button" onClick={() => void openDirectChat(person)} aria-label={`Pesan langsung ke ${person.name}`} title="Pesan langsung" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-steel hover:bg-soft">
                        {activeDm?.unread ? <UnreadBadge count={activeDm.unread} /> : <MessageCircle className="h-4 w-4" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
                {!overview ? <li role="status" aria-label="Memuat daftar orang" className="space-y-1.5 px-2 py-2"><Skeleton className="h-11 w-full"/><Skeleton className="h-11 w-full"/></li> : filteredPeople.length === 0 ? <li className="px-2 py-3 text-sm text-muted">Tidak ada orang yang cocok.</li> : null}
              </ul>
            </section>
          </div>
        </aside>
        {!mobileRoomOpen ? (
          <section className="min-w-0 shrink-0 rounded-2xl border border-line bg-card px-3 py-2.5 lg:hidden" aria-label="Ringkasan dan panduan chat">
            <h2 className="text-[13px] font-semibold text-ink">Ringkasan chat</h2>
            <dl className="mt-2 grid grid-cols-2 items-stretch gap-1.5 text-center">
              {[
                [overview ? `${totalUnread.toLocaleString("id-ID")}` : "…", !overview ? "Memuat pesan baru" : totalUnread > 0 ? "Pesan baru" : "Semua terbaca"],
                [`${onlineOthers ?? "…"}`, "Orang lain online sekarang"],
                ["2", "Ruang chat"],
                [overview ? `${conversations.length.toLocaleString("id-ID")}` : "…", "Pesan langsung"],
              ].map(([value, label]) => (
                <div key={label} className="min-w-0 rounded-xl border border-line bg-soft/40 px-2 py-2">
                  <dd className="text-base font-bold tabular-nums text-ink">{value}</dd>
                  <dt className="text-[11px] leading-snug text-muted">{label}</dt>
                </div>
              ))}
            </dl>
            <ul className="mt-2 space-y-1 text-xs leading-relaxed text-muted">
              <li><strong className="text-ink">Ruang Umum</strong> untuk semua site, <strong className="text-ink">ruang site</strong> untuk {overview ? overview.site.nama : "site yang dipilih"}.</li>
              <li>Chat pribadi: buka tab <strong className="text-ink">Kontak</strong>, lalu pilih orangnya.</li>
              <li>Di dalam percakapan, ketik <strong className="text-ink">@</strong> untuk menyebut orang dan ikon cari untuk mencari pesan.</li>
            </ul>
          </section>
        ) : null}
      </div>

      <Modal open={onlineOpen} title={onlineLabel} description={`${overview?.onlineSite.nama ?? "Site aktif"} · Anda tidak ikut dihitung`} onClose={() => setOnlineOpen(false)}>
        <div className="space-y-2.5">
          {overview?.mayChooseOnlineSite ? <SelectField label="Site" value={onlineSite} onChange={setOnlineSite} options={[{ value: "__all__", label: "Semua site" }, ...app.sites.map((site) => ({ value: site.kode, label: site.nama }))]} /> : null}
          <Toolbar search={(
            <label className="relative block min-w-0"><span className="sr-only">Cari pengguna</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"/><input className="h-9 w-full min-w-0 rounded-lg border border-field bg-card pl-9 pr-3 text-sm md:h-8" placeholder="Cari pengguna" value={onlineFilter} onChange={(e) => setOnlineFilter(e.target.value)} /></label>
          )} />
          {onlineFilter.trim() ? (
            <ChipRow label="Filter pengguna aktif">
              <span className="inline-flex min-h-9 items-center rounded-lg border border-line bg-card px-2.5 text-xs font-medium text-muted md:min-h-8"><span className="font-bold tabular-nums text-ink">{onlineFiltered.length}</span>&nbsp;cocok</span>
              <button type="button" onClick={() => setOnlineFilter("")} className={btnSecondary} aria-label="Hapus kata cari" title="Hapus kata cari">Atur ulang <X className="size-4" aria-hidden="true" /></button>
            </ChipRow>
          ) : null}
          <label className="flex min-h-10 items-center gap-2 rounded-xl border border-line bg-soft/30 px-2.5 py-2 text-xs text-muted"><input type="checkbox" checked={overview?.shareLocation ?? false} disabled={locationBusy || !overview} onChange={async e => { setLocationBusy(true); try { await setActivityLocationSharing({data:{share:e.target.checked}}); await refreshOverview(); } catch { setProblem("Pengaturan lokasi gagal disimpan."); } finally { setLocationBusy(false); } }}/><span className="min-w-0">Bagikan kota saya (dari IP) ke pengguna site.</span></label>
          <ul className="max-h-[42dvh] space-y-1 overflow-y-auto">
            {onlineFiltered.map((person) => <li key={person.id} className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-soft">
              <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-soft text-xs font-semibold text-steel"><UserAvatar name={person.name} image={person.image} size="sm"/>{person.online ? <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-ok"/> : null}</span>
              <button type="button" className="min-h-9 min-w-0 flex-1 text-left" onClick={()=>setActivityDetail(activityDetail===person.id?null:person.id)}><span className="flex min-w-0 flex-wrap items-center gap-1"><span className="min-w-0 break-words text-[13px] font-semibold" title={person.name}>{person.id === overview?.selfId ? "Anda" : `@${person.name}`}</span><RoleBadge role={normalizeRole(person.role)} className="max-w-[8.5rem]"/></span><span className="block break-words text-[11px] leading-snug text-muted">{person.city ? person.city + " · " : ""}{person.online ? "Online sekarang" : person.lastSeenAt ? `Terakhir aktif: ${activityTime(person.lastSeenAt)}` : "Terakhir aktif: belum tercatat"}</span>{activityDetail===person.id ? <span className="block text-[11px] text-muted">Terakhir masuk: {activityTime(person.lastLoginAt)}<br/>Terakhir aktif: {activityTime(person.lastSeenAt)}</span>:null}</button>
              {person.id !== overview?.selfId && onlineSite === siteCode ? <button type="button" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-steel hover:bg-soft" aria-label={`Pesan ke ${person.name}`} onClick={() => { setOnlineOpen(false); void openDirectChat({ id: person.id, name: person.name, image: person.image, role: person.role, online: person.online }); }}><MessageCircle className="h-5 w-5"/></button> : null}
            </li>)}
            {!onlineFiltered.length ? <li className="py-6 text-center text-sm text-muted">Tidak ada pengguna yang cocok.</li> : null}
          </ul>
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmMessageDelete !== null}
        title={confirmMessageDelete?.scope === "all" ? "Hapus pesan untuk semua?" : "Hapus pesan untuk saya?"}
        description={confirmMessageDelete?.scope === "all" ? "Pesan dihapus untuk seluruh peserta percakapan." : "Pesan disembunyikan dari riwayat Anda saja."}
        confirmLabel="Hapus"
        busy={messageBusy}
        onOpenChange={(open) => { if (!open) setConfirmMessageDelete(null); }}
        onConfirm={() => { if (confirmMessageDelete && roomId) void messageAction(() => deleteChatMessage({ data: { site: siteCode, roomId, messageId: confirmMessageDelete.id, scope: confirmMessageDelete.scope } }), "Pesan dihapus."); }}
      />
      <ConfirmDialog
        open={deleteDialogOpen}
        title={`Hapus obrolan dengan ${selectedPeerName}?`}
        description={`Seluruh riwayat DM, mention, dan notifikasi dengan ${selectedPeerName} akan dihapus untuk Anda berdua. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus"
        busy={deletingConversation}
        loadingText="Menghapus…"
        onOpenChange={setDeleteDialogOpen}
        onConfirm={() => { void deleteConversationForBoth(); }}
      />
    </div>
  );
}

function normalizeRole(role: string) {
  const normalized = role.toLowerCase().replace(/[ _-]+/g, "");
  if (normalized === "superadmin") return "superadmin";
  if (normalized === "admin" || normalized === "adminsite") return "admin";
  if (normalized === "viewerall" || normalized === "lihatsemuasite" || normalized === "lihatsemua") return "viewer_all";
  if (normalized === "viewer" || normalized === "lihatsaja") return "viewer";
  return role;
}

function HighlightedText({ body, people, ownName }: { body: string; people: ChatPerson[]; ownName: string }) {
  const names = [...new Set([...people.map((person) => person.name), ownName])].filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length || !body.includes("@")) return <>{body}</>;
  const escaped = names.map((name) => Array.from(name).map((ch) => "\\^$.*+?()[]{}|".includes(ch) ? "\\" + ch : ch).join(""));
  const pattern = new RegExp(`@(${escaped.join("|")})(?=$|[\\s.,!?;:])`, "gi");
  return <>{body.split(pattern).map((part, index) => {
    const matched = names.find((name) => name.toLocaleLowerCase("id-ID") === part.toLocaleLowerCase("id-ID"));
    return index % 2 === 1 && matched ? <mark key={index} className="rounded bg-steel/15 px-0.5 font-semibold text-inherit">@{part}</mark> : <span key={index}>{part}</span>;
  })}</>;
}

function formatDay(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function ConversationButton({ conversation, active, onClick, online }: { conversation: ChatConversation; active: boolean; onClick: () => void; online: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left ${active ? "bg-soft" : "hover:bg-soft"}`}>
      <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-steel ${active ? "bg-card" : "bg-soft"}`} aria-hidden="true"><UserAvatar name={conversation.peerName} image={conversation.peerImage} size="sm"/>{online ? <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-ok"/> : null}</span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-semibold text-ink" title={conversation.peerName}>{conversation.peerName}</span>
        <span className="line-clamp-2 break-words text-xs leading-snug text-muted" title={conversation.lastMessage ?? undefined}>{conversation.lastMessage ?? "Mulai percakapan"}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {conversation.lastAt ? <time className="text-[11px] tabular-nums text-muted" dateTime={conversation.lastAt}>{formatTime(conversation.lastAt)}</time> : null}
        {conversation.unread > 0 ? <UnreadBadge count={conversation.unread} /> : null}
      </span>
    </button>
  );
}

function UnreadBadge({ count }: { count: number }) {
  return <span className="inline-flex min-h-5 min-w-5 shrink-0 items-center justify-center whitespace-nowrap rounded-md bg-steel px-1.5 text-xs font-semibold tabular-nums text-steel-ink" aria-label={`${count.toLocaleString("id-ID")} pesan belum dibaca`}>{count.toLocaleString("id-ID")}</span>;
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

function activityTime(value?:string|null) { return value ? new Intl.DateTimeFormat("id-ID",{timeZone:"Asia/Makassar",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(value))+" WITA" : "—"; }
