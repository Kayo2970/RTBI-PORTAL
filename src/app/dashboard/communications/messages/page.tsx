'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare,
  Send,
  Search,
  Hash,
  Lock,
  Plus,
  X,
  Users,
  AlertCircle,
  Sparkles,
  Check,
  CheckCheck,
} from 'lucide-react';
import { authHeaders } from '@/lib/local-data';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';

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

interface ChatRoomSummary {
  id: string;
  kind: 'channel' | 'dm';
  name: string;
  description?: string;
  staffOnly: boolean;
  peer?: ChatMemberDirectoryItem;
  lastMessagePreview?: string;
  lastMessageAt?: string;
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

function renderReceiptIcon(status?: 'sent' | 'received' | 'viewed') {
  if (status === 'viewed') {
    return (
      <span className="inline-flex items-center gap-0.5 text-sky-500 dark:text-sky-400" title="Viewed">
        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Viewed</span>
      </span>
    );
  }
  if (status === 'received') {
    return (
      <span className="inline-flex items-center gap-0.5 text-theme-text-secondary" title="Received">
        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Received</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-theme-text-secondary" title="Sent">
      <Check className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Sent</span>
    </span>
  );
}

function makeDmRoomId(userA: string, userB: string): string {
  return `dm:${[userA, userB].sort().join(':')}`;
}

function formatTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function formatShortTimestamp(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return formatTime(iso);
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
}

function formatDateDivider(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today.getTime() - msgDay.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function calendarDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function roleLabel(tier?: number, role?: string): string {
  if (role && role.trim()) return role;
  if (tier === 1) return 'Super User';
  if (tier === 2) return 'CEO';
  if (tier === 3) return 'Staff';
  if (tier === 4) return 'Founder';
  if (tier === 5) return 'Mentor';
  return 'Member';
}

export default function TeamChatPage() {
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [directory, setDirectory] = useState<ChatMemberDirectoryItem[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<ChatRoomSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);

  const [loadingSidebar, setLoadingSidebar] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  // Create channel inline modal/form
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelDesc, setNewChannelDesc] = useState('');
  const [newChannelStaffOnly, setNewChannelStaffOnly] = useState(false);
  const [creatingChannel, setCreatingChannel] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const shouldScrollRef = useRef(false);
  const prevRoomRef = useRef<string | null>(null);
  const prevMsgCountRef = useRef(0);

  const fetchOverview = useCallback(async (silent = false) => {
    if (!silent) setLoadingSidebar(true);
    try {
      const res = await fetch('/api/communications/messages', {
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load chat rooms.');
      }
      if (data.currentUserId) setCurrentUserId(data.currentUserId);
      const nextRooms: ChatRoomSummary[] = Array.isArray(data.rooms) ? data.rooms : [];
      const nextDir: ChatMemberDirectoryItem[] = Array.isArray(data.directory) ? data.directory : [];
      setRooms(nextRooms);
      setDirectory(nextDir);
      setError('');

      setSelectedRoomId((prev) => {
        if (prev) return prev;
        const general = nextRooms.find((r) => r.id === 'general') || nextRooms[0];
        return general ? general.id : null;
      });
    } catch (err: any) {
      if (!silent) setError(err.message || 'Could not load Team Chat.');
    } finally {
      if (!silent) setLoadingSidebar(false);
    }
  }, []);

  const fetchRoomMessages = useCallback(async (roomId: string, silent = false) => {
    if (!silent) setLoadingMessages(true);
    try {
      const res = await fetch(`/api/communications/messages?room=${encodeURIComponent(roomId)}`, {
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load messages.');
      }
      if (data.room) setActiveRoom(data.room);
      const nextMessages: ChatMessageRecord[] = Array.isArray(data.messages) ? data.messages : [];
      setMessages(nextMessages);

      // Clear unread count locally for the active room
      setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r)));
    } catch (err: any) {
      if (!silent) toast.error(err.message || 'Could not load room messages.');
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchOverview(false);
  }, [fetchOverview]);

  // Load messages when selectedRoomId changes
  useEffect(() => {
    if (!selectedRoomId) {
      setActiveRoom(null);
      setMessages([]);
      return;
    }
    shouldScrollRef.current = true;
    fetchRoomMessages(selectedRoomId, false);
  }, [selectedRoomId, fetchRoomMessages]);

  // Auto-scroll on room switch or new incoming/outgoing messages
  useEffect(() => {
    const roomChanged = prevRoomRef.current !== selectedRoomId;
    const countIncreased = messages.length > prevMsgCountRef.current;
    if (roomChanged || countIncreased || shouldScrollRef.current) {
      shouldScrollRef.current = false;
      messagesEndRef.current?.scrollIntoView({ behavior: roomChanged ? 'auto' : 'smooth' });
    }
    prevRoomRef.current = selectedRoomId;
    prevMsgCountRef.current = messages.length;
  }, [messages, selectedRoomId]);

  // Live polling every 4 seconds while tab is visible
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      fetchOverview(true);
      if (selectedRoomId) {
        fetchRoomMessages(selectedRoomId, true);
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [fetchOverview, fetchRoomMessages, selectedRoomId]);

  // Auto-grow composer textarea
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);

  const isStaffUser = useMemo(
    () => rooms.some((r) => r.staffOnly),
    [rooms]
  );

  const channels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rooms
      .filter((r) => r.kind === 'channel')
      .filter((r) => !q || r.name.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q));
  }, [rooms, query]);

  const dmRooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rooms
      .filter((r) => r.kind === 'dm')
      .filter((r) => {
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          (r.peer?.email || '').toLowerCase().includes(q) ||
          (r.peer?.role || '').toLowerCase().includes(q)
        );
      });
  }, [rooms, query]);

  const peopleList = useMemo(() => {
    const q = query.trim().toLowerCase();
    const existingPeerIds = new Set(
      rooms.filter((r) => r.kind === 'dm' && r.peer?.id).map((r) => r.peer!.id)
    );
    return directory
      .filter((m) => !existingPeerIds.has(m.id))
      .filter((m) => {
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          m.role.toLowerCase().includes(q)
        );
      });
  }, [directory, rooms, query]);

  async function handleSendMessage(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!selectedRoomId) return;
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setSending(true);
    try {
      const res = await fetch('/api/communications/messages', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          roomId: selectedRoomId,
          body: trimmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send message.');
      }
      setDraft('');
      shouldScrollRef.current = true;
      await Promise.all([
        fetchRoomMessages(selectedRoomId, true),
        fetchOverview(true),
      ]);
      composerRef.current?.focus();
    } catch (err: any) {
      toast.error(err.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  }

  async function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    const name = newChannelName.trim();
    if (!name) {
      toast.error('Please enter a channel name.');
      return;
    }
    setCreatingChannel(true);
    try {
      const res = await fetch('/api/communications/messages', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          action: 'create_channel',
          name,
          description: newChannelDesc.trim() || undefined,
          staffOnly: newChannelStaffOnly,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create channel.');
      }
      toast.success(`Channel #${data.room?.name || name} created`);
      setNewChannelName('');
      setNewChannelDesc('');
      setNewChannelStaffOnly(false);
      setShowCreateChannel(false);
      await fetchOverview(true);
      if (data.room?.id) {
        setSelectedRoomId(data.room.id);
      }
    } catch (err: any) {
      toast.error(err.message || 'Could not create channel.');
    } finally {
      setCreatingChannel(false);
    }
  }

  function openDmWithMember(member: ChatMemberDirectoryItem) {
    if (!currentUserId) return;
    const dmId = makeDmRoomId(currentUserId, member.id);
    setSelectedRoomId(dmId);
  }

  // Group messages with date dividers
  const messageRows = useMemo(() => {
    const out: Array<{ type: 'divider'; key: string; label: string } | { type: 'msg'; msg: ChatMessageRecord }> = [];
    let lastDay = '';
    for (const msg of messages) {
      const day = calendarDayKey(msg.createdAt);
      if (day !== lastDay) {
        out.push({ type: 'divider', key: `div-${day}-${msg.id}`, label: formatDateDivider(msg.createdAt) });
        lastDay = day;
      }
      out.push({ type: 'msg', msg });
    }
    return out;
  }, [messages]);

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto">
      <PageHeader
        icon={<MessageSquare className="h-6 w-6 text-primary" aria-hidden="true" />}
        title="Team Chat"
        description="Real-time channels and direct messages across RTBI staff and founders."
      />

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-4 items-stretch">
        {/* Left Sidebar: Channels, Direct Messages, People */}
        <aside
          aria-label="Channels and direct messages"
          className="bg-theme-card border border-theme-border rounded-2xl overflow-hidden flex flex-col lg:h-[calc(100vh-210px)] lg:min-h-[560px]"
        >
          {/* Search */}
          <div className="p-3 border-b border-theme-border">
            <div className="relative">
              <Search
                className="h-4 w-4 text-theme-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search channels & people…"
                aria-label="Search channels and people"
                className="w-full min-h-10 pl-9 pr-3 py-1.5 text-sm bg-theme-card border border-theme-border rounded-xl text-theme-text-primary placeholder:text-theme-text-secondary focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-5">
            {loadingSidebar ? (
              <div className="p-2 space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            ) : (
              <>
                {/* Channels */}
                <div>
                  <div className="flex items-center justify-between px-2 mb-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-theme-text-secondary">
                      Channels
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCreateChannel((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded px-1.5 py-0.5"
                    >
                      {showCreateChannel ? (
                        <>
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          New Channel
                        </>
                      )}
                    </button>
                  </div>

                  {showCreateChannel && (
                    <form
                      onSubmit={handleCreateChannel}
                      className="mb-2.5 p-3 rounded-xl border border-theme-border bg-theme-border/10 space-y-2"
                    >
                      <input
                        type="text"
                        value={newChannelName}
                        onChange={(e) => setNewChannelName(e.target.value)}
                        placeholder="Channel name (e.g. demo-day)"
                        aria-label="New channel name"
                        className="w-full min-h-9 px-2.5 py-1 text-xs bg-theme-card border border-theme-border rounded-lg text-theme-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                      />
                      <input
                        type="text"
                        value={newChannelDesc}
                        onChange={(e) => setNewChannelDesc(e.target.value)}
                        placeholder="Short description (optional)"
                        aria-label="Channel description"
                        className="w-full min-h-9 px-2.5 py-1 text-xs bg-theme-card border border-theme-border rounded-lg text-theme-text-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                      />
                      {isStaffUser && (
                        <label className="flex items-center gap-2 text-xs text-theme-text-secondary cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={newChannelStaffOnly}
                            onChange={(e) => setNewChannelStaffOnly(e.target.checked)}
                            className="rounded border-theme-border text-primary focus:ring-primary"
                          />
                          <span>Staff-only channel</span>
                        </label>
                      )}
                      <Button
                        type="submit"
                        color="primary"
                        size="sm"
                        fullWidth
                        isLoading={creatingChannel}
                        disabled={!newChannelName.trim() || creatingChannel}
                      >
                        Create Channel
                      </Button>
                    </form>
                  )}

                  <div className="space-y-0.5">
                    {channels.map((ch) => {
                      const active = ch.id === selectedRoomId;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => setSelectedRoomId(ch.id)}
                          aria-current={active ? 'true' : undefined}
                          className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            active
                              ? 'bg-primary text-white font-semibold'
                              : 'text-theme-text-primary hover:bg-theme-border/20'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {ch.staffOnly ? (
                              <Lock className={`h-4 w-4 shrink-0 ${active ? 'text-white/90' : 'text-theme-text-secondary'}`} aria-hidden="true" />
                            ) : (
                              <Hash className={`h-4 w-4 shrink-0 ${active ? 'text-white/90' : 'text-theme-text-secondary'}`} aria-hidden="true" />
                            )}
                            <span className="text-sm truncate">{ch.name}</span>
                          </div>
                          {ch.unreadCount > 0 && !active && (
                            <Badge tone="brand">{ch.unreadCount}</Badge>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Direct Messages */}
                <div>
                  <div className="px-2 mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-theme-text-secondary">
                      Direct Messages ({dmRooms.length})
                    </span>
                  </div>
                  {dmRooms.length === 0 ? (
                    <p className="px-2 text-xs text-theme-text-secondary">
                      Pick anyone below to start a direct message.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {dmRooms.map((dm) => {
                        const active = dm.id === selectedRoomId;
                        return (
                          <button
                            key={dm.id}
                            type="button"
                            onClick={() => setSelectedRoomId(dm.id)}
                            aria-current={active ? 'true' : undefined}
                            className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                              active
                                ? 'bg-primary text-white'
                                : 'hover:bg-theme-border/20 text-theme-text-primary'
                            }`}
                          >
                            <div className="relative shrink-0">
                              <Avatar
                                size="sm"
                                name={dm.name}
                                src={dm.peer?.avatarUrl}
                              />
                              <span
                                title={formatPresenceText(dm.peer?.presenceStatus, dm.peer?.lastSeenAt)}
                                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-theme-card ${presenceDotClass(dm.peer?.presenceStatus)}`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className={`text-sm truncate ${active ? 'font-semibold' : 'font-medium'}`}>
                                  {dm.name}
                                </span>
                                {dm.lastMessageAt && (
                                  <span className={`text-[11px] shrink-0 ${active ? 'text-white/80' : 'text-theme-text-secondary'}`}>
                                    {formatShortTimestamp(dm.lastMessageAt)}
                                  </span>
                                )}
                              </div>
                              {dm.lastMessagePreview && (
                                <p className={`text-xs truncate ${active ? 'text-white/85' : 'text-theme-text-secondary'}`}>
                                  {dm.lastMessagePreview}
                                </p>
                              )}
                            </div>
                            {dm.unreadCount > 0 && !active && (
                              <Badge tone="brand">{dm.unreadCount}</Badge>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* People directory */}
                <div>
                  <div className="px-2 mb-1.5 flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-theme-text-secondary" aria-hidden="true" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-theme-text-secondary">
                      People ({peopleList.length})
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {peopleList.map((person) => {
                      const dmId = currentUserId ? makeDmRoomId(currentUserId, person.id) : '';
                      const active = dmId !== '' && dmId === selectedRoomId;
                      return (
                        <button
                          key={person.id}
                          type="button"
                          onClick={() => openDmWithMember(person)}
                          aria-current={active ? 'true' : undefined}
                          className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            active
                              ? 'bg-primary text-white'
                              : 'hover:bg-theme-border/20 text-theme-text-primary'
                          }`}
                        >
                          <div className="relative shrink-0">
                            <Avatar
                              size="sm"
                              name={person.name}
                              src={person.avatarUrl}
                            />
                            <span
                              title={formatPresenceText(person.presenceStatus, person.lastSeenAt)}
                              className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-theme-card ${presenceDotClass(person.presenceStatus)}`}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className={`text-sm truncate ${active ? 'font-semibold' : 'font-medium'}`}>
                              {person.name}
                            </p>
                            <p className={`text-[11px] truncate ${active ? 'text-white/80' : 'text-theme-text-secondary'}`}>
                              {roleLabel(person.tier, person.role)} · {formatPresenceText(person.presenceStatus, person.lastSeenAt)}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Main Chat Pane */}
        <section
          aria-label="Chat conversation"
          className="bg-theme-card border border-theme-border rounded-2xl overflow-hidden flex flex-col lg:h-[calc(100vh-210px)] lg:min-h-[560px]"
        >
          {!activeRoom ? (
            <div className="flex-1 flex items-center justify-center p-8">
              <EmptyState
                icon={MessageSquare}
                title="Select a channel or person"
                description="Choose a channel or direct message on the left to start chatting."
              />
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <header className="px-5 py-3.5 border-b border-theme-border flex items-center justify-between gap-3 bg-theme-card">
                <div className="flex items-center gap-3 min-w-0">
                  {activeRoom.kind === 'channel' ? (
                    <div className="h-10 w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                      {activeRoom.staffOnly ? (
                        <Lock className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Hash className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                  ) : (
                    <div className="relative shrink-0">
                      <Avatar
                        size="md"
                        name={activeRoom.name}
                        src={activeRoom.peer?.avatarUrl}
                      />
                      <span
                        title={formatPresenceText(activeRoom.peer?.presenceStatus, activeRoom.peer?.lastSeenAt)}
                        className={`absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2 ring-theme-card ${presenceDotClass(activeRoom.peer?.presenceStatus)}`}
                      />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-theme-text-primary truncate">
                        {activeRoom.kind === 'channel' ? `#${activeRoom.name}` : activeRoom.name}
                      </h2>
                      {activeRoom.kind === 'channel' && activeRoom.staffOnly && (
                        <Badge tone="warning">Staff only</Badge>
                      )}
                      {activeRoom.kind === 'dm' && activeRoom.peer && (
                        <Badge tone="info">
                          {roleLabel(activeRoom.peer.tier, activeRoom.peer.role)}
                        </Badge>
                      )}
                    </div>
                    {activeRoom.description && (
                      <p className="text-xs text-theme-text-secondary truncate mt-0.5">
                        {activeRoom.description}
                      </p>
                    )}
                    {activeRoom.kind === 'dm' && activeRoom.peer && (
                      <p className="text-xs text-theme-text-secondary truncate mt-0.5 flex items-center gap-1.5">
                        <span className={`inline-block h-1.5 w-1.5 rounded-full ${presenceDotClass(activeRoom.peer.presenceStatus)}`} />
                        <span>{formatPresenceText(activeRoom.peer.presenceStatus, activeRoom.peer.lastSeenAt)}</span>
                        {activeRoom.peer.email && <span>· {activeRoom.peer.email}</span>}
                      </p>
                    )}
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                  <span>Live</span>
                </div>
              </header>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3">
                {loadingMessages ? (
                  <div className="space-y-4">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex items-start gap-3">
                        <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                        <div className="space-y-1.5 flex-1 max-w-md">
                          <Skeleton className="h-3 w-28" />
                          <Skeleton className="h-12 w-full rounded-2xl" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : messageRows.length === 0 ? (
                  <div className="h-full flex items-center justify-center py-12">
                    <EmptyState
                      icon={Sparkles}
                      title={`Start chatting in ${activeRoom.kind === 'channel' ? `#${activeRoom.name}` : activeRoom.name}`}
                      description="No messages yet. Say hello below!"
                    />
                  </div>
                ) : (
                  messageRows.map((row) => {
                    if (row.type === 'divider') {
                      return (
                        <div key={row.key} className="flex items-center gap-3 py-2" role="separator">
                          <div className="h-px flex-1 bg-theme-border" />
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-theme-text-secondary px-2">
                            {row.label}
                          </span>
                          <div className="h-px flex-1 bg-theme-border" />
                        </div>
                      );
                    }

                    const m = row.msg;
                    const isMine = m.senderId === currentUserId;

                    if (isMine) {
                      return (
                        <div key={m.id} className="flex justify-end">
                          <div className="max-w-[78%] sm:max-w-[68%] flex flex-col items-end">
                            <div className="rounded-2xl rounded-br-sm bg-primary text-white px-4 py-2.5 shadow-sm">
                              <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                                {m.body}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-theme-text-secondary mt-1 px-1">
                              <time dateTime={m.createdAt}>{formatTime(m.createdAt)}</time>
                              <span aria-hidden="true">·</span>
                              {renderReceiptIcon(m.deliveryStatus)}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={m.id} className="flex items-end gap-2.5">
                        <Avatar
                          size="sm"
                          name={m.senderName}
                          className="shrink-0 mb-5"
                        />
                        <div className="max-w-[78%] sm:max-w-[68%] flex flex-col items-start">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1 px-1">
                            <span className="text-xs font-semibold text-theme-text-primary">
                              {m.senderName}
                            </span>
                            <Badge tone="neutral" className="!py-0 !px-2 text-[10px]">
                              {roleLabel(m.senderTier, m.senderRole)}
                            </Badge>
                          </div>
                          <div className="rounded-2xl rounded-bl-sm bg-theme-card border border-theme-border px-4 py-2.5 shadow-sm">
                            <p className="text-sm text-theme-text-primary whitespace-pre-wrap break-words leading-relaxed">
                              {m.body}
                            </p>
                          </div>
                          <time
                            dateTime={m.createdAt}
                            className="text-[11px] text-theme-text-secondary mt-1 px-1"
                          >
                            {formatTime(m.createdAt)}
                          </time>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Clean bottom chat composer (no Subject field) */}
              <form
                onSubmit={handleSendMessage}
                className="p-3 sm:p-4 border-t border-theme-border bg-theme-card"
              >
                <div className="flex items-end gap-2.5">
                  <textarea
                    ref={composerRef}
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder={
                      activeRoom.kind === 'channel'
                        ? `Message #${activeRoom.name}…`
                        : `Message ${activeRoom.name}…`
                    }
                    aria-label={
                      activeRoom.kind === 'channel'
                        ? `Message #${activeRoom.name}`
                        : `Message ${activeRoom.name}`
                    }
                    className="flex-1 min-h-[44px] max-h-[140px] px-3.5 py-2.5 text-sm bg-theme-card border border-theme-border rounded-xl text-theme-text-primary placeholder:text-theme-text-secondary focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none leading-relaxed"
                  />
                  <Button
                    type="submit"
                    color="primary"
                    size="md"
                    isLoading={sending}
                    disabled={!draft.trim() || sending}
                    startContent={<Send className="h-4 w-4" aria-hidden="true" />}
                  >
                    Send
                  </Button>
                </div>
                <p className="text-[11px] text-theme-text-secondary mt-1.5 px-1">
                  Press <kbd className="font-mono font-semibold">Enter</kbd> to send, <kbd className="font-mono font-semibold">Shift+Enter</kbd> for a new line.
                </p>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
