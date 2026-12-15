'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  MessageSquare,
  X,
  Send,
  ArrowLeft,
  Maximize2,
  Hash,
  Lock,
  Search,
  BellRing,
  Check,
  CheckCheck,
} from 'lucide-react';
import { authHeaders } from '@/lib/local-data';
import { Avatar } from '@/components/ui/avatar';

type PresenceStatus = 'online' | 'inactive' | 'offline';

interface ChatMemberDirectoryItem {
  id: string;
  name: string;
  email: string;
  role: string;
  tier: number;
  avatarUrl?: string;
  presenceStatus?: PresenceStatus;
  lastSeenAt?: string;
}

interface ChatRoomSummary {
  id: string;
  kind: 'channel' | 'dm';
  name: string;
  description?: string;
  staffOnly: boolean;
  peer?: ChatMemberDirectoryItem;
  lastMessagePreview?: string;
  lastMessageAt?: string;
  lastMessageSenderId?: string;
  lastMessageSenderName?: string;
  lastMessageId?: string;
  unreadCount: number;
}

interface ChatMessageRecord {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole?: string;
  senderTier?: number;
  body: string;
  createdAt: string;
  deliveryStatus?: 'sent' | 'received' | 'viewed';
}

function renderReceiptBadge(status?: 'sent' | 'received' | 'viewed') {
  if (status === 'viewed') {
    return (
      <span className="inline-flex items-center gap-0.5 text-sky-500 dark:text-sky-400" title="Viewed">
        <CheckCheck className="h-3 w-3" aria-hidden="true" />
        <span>Viewed</span>
      </span>
    );
  }
  if (status === 'received') {
    return (
      <span className="inline-flex items-center gap-0.5 text-theme-text-secondary" title="Received">
        <CheckCheck className="h-3 w-3" aria-hidden="true" />
        <span>Received</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-theme-text-secondary" title="Sent">
      <Check className="h-3 w-3" aria-hidden="true" />
      <span>Sent</span>
    </span>
  );
}

interface IncomingToast {
  roomId: string;
  roomName: string;
  senderName: string;
  preview: string;
  messageId: string;
}

const IDLE_TIMEOUT_MS = 2 * 60 * 1000;
const POLL_INTERVAL_MS = 5000;

function presenceDotClass(status?: PresenceStatus): string {
  if (status === 'online') return 'bg-emerald-500';
  if (status === 'inactive') return 'bg-amber-400';
  return 'bg-slate-400 dark:bg-slate-500';
}

function formatPresenceText(status?: PresenceStatus, lastSeenAt?: string): string {
  if (status === 'online') return 'Online';
  if (status === 'inactive') return 'Inactive';
  if (!lastSeenAt) return 'Offline';
  const ms = Date.now() - new Date(lastSeenAt).getTime();
  if (Number.isNaN(ms) || ms < 0) return 'Offline';
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `Last seen ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Last seen ${hrs}h ago`;
  return `Last seen ${new Date(lastSeenAt).toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}`;
}

function formatTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function FloatingChatWidget() {
  const pathname = usePathname();
  const isFullChatPage = pathname === '/dashboard/communications/messages';

  const [isOpen, setIsOpen] = useState(false);
  const [currentUserId, setCurrentUserId] = useState('');
  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [directory, setDirectory] = useState<ChatMemberDirectoryItem[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<ChatRoomSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState('');
  const [incomingPopup, setIncomingPopup] = useState<IncomingToast | null>(null);

  const lastActivityRef = useRef<number>(Date.now());
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const popupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track user activity for Online vs Inactive presence
  useEffect(() => {
    const bump = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('mousemove', bump, { passive: true });
    window.addEventListener('keydown', bump, { passive: true });
    window.addEventListener('click', bump, { passive: true });
    window.addEventListener('scroll', bump, { passive: true });
    return () => {
      window.removeEventListener('mousemove', bump);
      window.removeEventListener('keydown', bump);
      window.removeEventListener('click', bump);
      window.removeEventListener('scroll', bump);
    };
  }, []);

  const isIdleNow = useCallback(() => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return true;
    return Date.now() - lastActivityRef.current > IDLE_TIMEOUT_MS;
  }, []);

  const fetchWorkspace = useCallback(async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) return;
      const idleParam = isIdleNow() ? '?idle=1' : '';
      const res = await fetch(`/api/communications/messages${idleParam}`, { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      const nextRooms: ChatRoomSummary[] = Array.isArray(data.rooms) ? data.rooms : [];
      const uid = String(data.currentUserId || '');
      setCurrentUserId(uid);
      setRooms(nextRooms);
      setDirectory(Array.isArray(data.directory) ? data.directory : []);

      // Detect newly arrived unread messages to trigger the small notification pop-up
      if (!initializedRef.current) {
        for (const r of nextRooms) {
          if (r.lastMessageId) seenMessageIdsRef.current.add(r.lastMessageId);
        }
        initializedRef.current = true;
      } else {
        for (const r of nextRooms) {
          if (
            r.lastMessageId &&
            !seenMessageIdsRef.current.has(r.lastMessageId) &&
            r.unreadCount > 0 &&
            r.lastMessageSenderId !== uid
          ) {
            seenMessageIdsRef.current.add(r.lastMessageId);
            const viewingThisRoom = isFullChatPage || (isOpen && activeRoomId === r.id);
            if (!viewingThisRoom) {
              setIncomingPopup({
                roomId: r.id,
                roomName: r.kind === 'channel' ? `#${r.name}` : r.name,
                senderName: r.lastMessageSenderName || r.name,
                preview: r.lastMessagePreview || 'New message',
                messageId: r.lastMessageId,
              });
              if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
              popupTimerRef.current = setTimeout(() => setIncomingPopup(null), 10000);
            }
          }
        }
      }
    } catch {
      // silent background poll
    }
  }, [activeRoomId, isFullChatPage, isIdleNow, isOpen]);

  const fetchRoomMessages = useCallback(async (roomId: string) => {
    try {
      const idleParam = isIdleNow() ? '&idle=1' : '';
      const res = await fetch(
        `/api/communications/messages?room=${encodeURIComponent(roomId)}${idleParam}`,
        { headers: authHeaders() }
      );
      if (!res.ok) return;
      const data = await res.json();
      setActiveRoom(data.room || null);
      setMessages(Array.isArray(data.messages) ? data.messages : []);
    } catch {
      // silent
    }
  }, [isIdleNow]);

  useEffect(() => {
    fetchWorkspace();
    const timer = setInterval(() => {
      fetchWorkspace();
      if (isOpen && activeRoomId && !isFullChatPage) {
        fetchRoomMessages(activeRoomId);
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [activeRoomId, fetchRoomMessages, fetchWorkspace, isFullChatPage, isOpen]);

  useEffect(() => {
    if (isOpen && activeRoomId) {
      fetchRoomMessages(activeRoomId);
    }
  }, [activeRoomId, fetchRoomMessages, isOpen]);

  useEffect(() => {
    if (isOpen && activeRoomId) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeRoomId, isOpen, messages.length]);

  const totalUnread = useMemo(
    () => rooms.reduce((sum, r) => sum + (r.unreadCount || 0), 0),
    [rooms]
  );

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((r) => r.name.toLowerCase().includes(q));
  }, [rooms, search]);

  const filteredPeople = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return directory;
    return directory.filter(
      (p) => p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q)
    );
  }, [directory, search]);

  const openRoom = (roomId: string) => {
    setActiveRoomId(roomId);
    setIsOpen(true);
    setIncomingPopup(null);
  };

  const openDmWith = (person: ChatMemberDirectoryItem) => {
    if (!currentUserId) return;
    const dmId = `dm:${[currentUserId, person.id].sort().join(':')}`;
    openRoom(dmId);
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || !activeRoomId || sending) return;
    setSending(true);
    try {
      const res = await fetch('/api/communications/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ roomId: activeRoomId, body: text }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.message?.id) seenMessageIdsRef.current.add(data.message.id);
      setDraft('');
      setMessages((prev) => [...prev, data.message]);
      fetchWorkspace();
    } finally {
      setSending(false);
    }
  };

  if (isFullChatPage) return null;

  return (
    <>
      {/* Small incoming message notification pop-up */}
      {incomingPopup && !isOpen && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-5 z-50 w-80 max-w-[calc(100vw-2.5rem)] bg-theme-card border border-theme-border rounded-2xl shadow-2xl p-3.5 animate-in fade-in slide-in-from-bottom-3"
        >
          <div className="flex items-start gap-2.5">
            <div className="h-8 w-8 rounded-full bg-accent/15 text-accent flex items-center justify-center shrink-0">
              <BellRing className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-theme-text-primary truncate">
                  {incomingPopup.senderName}
                </p>
                <button
                  type="button"
                  onClick={() => setIncomingPopup(null)}
                  aria-label="Dismiss notification"
                  className="text-theme-text-secondary hover:text-theme-text-primary p-0.5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-accent font-medium truncate">{incomingPopup.roomName}</p>
              <p className="text-xs text-theme-text-secondary line-clamp-2 mt-1">
                {incomingPopup.preview}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openRoom(incomingPopup.roomId)}
                  className="px-2.5 py-1 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-90"
                >
                  Reply
                </button>
                <button
                  type="button"
                  onClick={() => setIncomingPopup(null)}
                  className="px-2 py-1 rounded-lg text-xs text-theme-text-secondary hover:text-theme-text-primary"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-right WhatsApp-style pop-up chat window */}
      {isOpen && (
        <section
          aria-label="Live team chat"
          className="fixed bottom-20 right-5 z-50 w-[360px] max-w-[calc(100vw-2rem)] h-[480px] max-h-[75vh] bg-theme-card border border-theme-border rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <header className="px-3.5 py-2.5 border-b border-theme-border bg-theme-card flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {activeRoomId && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoomId(null);
                    setActiveRoom(null);
                  }}
                  aria-label="Back to chats"
                  className="p-1 rounded-lg text-theme-text-secondary hover:text-theme-text-primary hover:bg-theme-border/20"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              {activeRoom ? (
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-theme-text-primary truncate">
                      {activeRoom.kind === 'channel' ? `#${activeRoom.name}` : activeRoom.name}
                    </span>
                  </div>
                  {activeRoom.kind === 'dm' && activeRoom.peer && (
                    <div className="flex items-center gap-1.5 text-[11px] text-theme-text-secondary">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${presenceDotClass(activeRoom.peer.presenceStatus)}`}
                      />
                      <span>
                        {formatPresenceText(activeRoom.peer.presenceStatus, activeRoom.peer.lastSeenAt)}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-accent" />
                  <span className="text-sm font-bold text-theme-text-primary">Team Chat</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Link
                href="/dashboard/communications/messages"
                title="Open full Team Chat"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-theme-text-secondary hover:text-theme-text-primary hover:bg-theme-border/20"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close chat"
                className="p-1.5 rounded-lg text-theme-text-secondary hover:text-theme-text-primary hover:bg-theme-border/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Body: Room List OR Messages */}
          {!activeRoomId ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-theme-text-secondary absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search channels & people…"
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-theme-border bg-theme-background text-theme-text-primary"
                />
              </div>

              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-theme-text-secondary px-1">
                  Conversations
                </p>
                {filteredRooms.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => openRoom(r.id)}
                    className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-theme-border/20 flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {r.kind === 'channel' ? (
                        <div className="h-8 w-8 rounded-lg bg-accent/15 text-accent flex items-center justify-center shrink-0">
                          {r.staffOnly ? <Lock className="h-3.5 w-3.5" /> : <Hash className="h-3.5 w-3.5" />}
                        </div>
                      ) : (
                        <div className="relative shrink-0">
                          <Avatar size="sm" name={r.name} src={r.peer?.avatarUrl} />
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-theme-card ${presenceDotClass(r.peer?.presenceStatus)}`}
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-theme-text-primary truncate">{r.name}</p>
                        <p className="text-[11px] text-theme-text-secondary truncate">
                          {r.lastMessagePreview ||
                            (r.kind === 'dm'
                              ? formatPresenceText(r.peer?.presenceStatus, r.peer?.lastSeenAt)
                              : 'No messages yet')}
                        </p>
                      </div>
                    </div>
                    {r.unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-accent text-white text-[10px] font-bold shrink-0">
                        {r.unreadCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-theme-text-secondary px-1">
                  People
                </p>
                {filteredPeople.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => openDmWith(p)}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-theme-border/20 flex items-center gap-2.5 transition-colors"
                  >
                    <div className="relative shrink-0">
                      <Avatar size="sm" name={p.name} src={p.avatarUrl} />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-theme-card ${presenceDotClass(p.presenceStatus)}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-theme-text-primary truncate">{p.name}</p>
                      <p className="text-[10px] text-theme-text-secondary truncate">
                        {formatPresenceText(p.presenceStatus, p.lastSeenAt)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-theme-background/40">
                {messages.length === 0 ? (
                  <p className="text-xs text-theme-text-secondary text-center py-8">
                    No messages yet. Say hello!
                  </p>
                ) : (
                  messages.map((m) => {
                    const mine = m.senderId === currentUserId;
                    return (
                      <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                        {!mine && (
                          <span className="text-[10px] text-theme-text-secondary mb-0.5 px-1">
                            {m.senderName}
                          </span>
                        )}
                        <div
                          className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs whitespace-pre-wrap break-words ${
                            mine
                              ? 'bg-accent text-white rounded-br-sm'
                              : 'bg-theme-card border border-theme-border text-theme-text-primary rounded-bl-sm'
                          }`}
                        >
                          {m.body}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-theme-text-secondary mt-0.5 px-1">
                          <span>{formatTime(m.createdAt)}</span>
                          {mine && (
                            <>
                              <span aria-hidden="true">·</span>
                              {renderReceiptBadge(m.deliveryStatus)}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <form onSubmit={handleSend} className="p-2.5 border-t border-theme-border bg-theme-card flex items-end gap-2">
                <textarea
                  rows={1}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Write a message…"
                  className="flex-1 resize-none px-3 py-2 text-xs rounded-xl border border-theme-border bg-theme-background text-theme-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  aria-label="Send message"
                  className="p-2 rounded-xl bg-accent text-white disabled:opacity-50 hover:opacity-90 shrink-0"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </section>
      )}

      {/* Bottom-right Launcher Button */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((o) => !o);
          setIncomingPopup(null);
        }}
        aria-label={isOpen ? 'Close team chat' : 'Open team chat'}
        className="fixed bottom-5 right-5 z-40 h-12 w-12 rounded-full bg-accent text-white shadow-lg hover:scale-105 active:scale-95 transition-transform flex items-center justify-center cursor-pointer"
      >
        {isOpen ? <X className="h-5 w-5" /> : <MessageSquare className="h-5 w-5" />}
        {!isOpen && totalUnread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-theme-background">
            {totalUnread > 99 ? '99+' : totalUnread}
          </span>
        )}
      </button>
    </>
  );
}
