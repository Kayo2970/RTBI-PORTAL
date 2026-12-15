import { mutateCollection, readCollection } from './server-db';

export interface ChatRoomRecord {
  id: string;
  kind: 'channel';
  name: string;
  description?: string;
  staffOnly?: boolean;
  createdAt: string;
  createdBy?: string;
}

export interface ChatReadStateRecord {
  id: string; // `${memberId}::${roomId}`
  memberId: string;
  roomId: string;
  lastReadAt: string;
}

export type MessageDeliveryStatus = 'sent' | 'received' | 'viewed';

export interface ChatMessageRecord {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole?: string;
  senderTier?: number;
  body: string;
  createdAt: string;
  deliveryStatus?: MessageDeliveryStatus;
}

export type PresenceStatus = 'online' | 'inactive' | 'offline';

export interface ChatMemberDirectoryItem {
  id: string;
  name: string;
  email: string;
  role: string;
  tier: number;
  avatarUrl?: string;
  presenceStatus: PresenceStatus;
  lastSeenAt?: string;
}

export interface ChatRoomSummary {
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

export interface ChatActor {
  id: string;
  name?: string;
  email?: string;
  role?: string;
  tier?: number;
}

export interface TeamMessageRecord {
  id: string;
  founderKey: string;
  founderEmail: string;
  founderName: string;
  direction: 'outbound' | 'inbound';
  subject: string;
  body: string;
  createdAt: string;
  actorName?: string;
  actorId?: string;
}

const ONLINE_THRESHOLD_MS = 2 * 60 * 1000;   // <= 2 min: online
const INACTIVE_THRESHOLD_MS = 10 * 60 * 1000; // 2-10 min (or explicit idle): inactive

interface PresenceEntry {
  lastSeenMs: number;
  idle: boolean;
}

const globalForPresence = globalThis as unknown as {
  __rtbiChatPresence?: Map<string, PresenceEntry>;
  __rtbiChatDelivery?: Map<string, number>;
};
const presenceMap: Map<string, PresenceEntry> = (globalForPresence.__rtbiChatPresence ??= new Map());
const deliveryMap: Map<string, number> = (globalForPresence.__rtbiChatDelivery ??= new Map());

function touchRoomDelivery(memberId: string, roomIds: string[]): void {
  if (!memberId) return;
  const now = Date.now();
  for (const rid of roomIds) {
    deliveryMap.set(`${memberId}::${rid}`, now);
  }
}

export function touchMemberPresence(memberId: string, idle = false): void {
  if (!memberId) return;
  presenceMap.set(String(memberId), { lastSeenMs: Date.now(), idle });
}

function resolveMemberPresence(
  member: any,
  sessionLastSeenByMember: Map<string, number>
): { presenceStatus: PresenceStatus; lastSeenAt?: string } {
  const id = String(member?.id ?? '');
  const live = presenceMap.get(id);
  const sessionMs = sessionLastSeenByMember.get(id) ?? 0;
  const lastSeenMs = Math.max(live?.lastSeenMs ?? 0, sessionMs);

  if (!lastSeenMs) {
    return { presenceStatus: 'offline', lastSeenAt: undefined };
  }

  const age = Date.now() - lastSeenMs;
  const lastSeenAt = new Date(lastSeenMs).toISOString();

  if (age <= ONLINE_THRESHOLD_MS) {
    return {
      presenceStatus: live?.idle ? 'inactive' : 'online',
      lastSeenAt,
    };
  }
  if (age <= INACTIVE_THRESHOLD_MS) {
    return { presenceStatus: 'inactive', lastSeenAt };
  }
  return { presenceStatus: 'offline', lastSeenAt };
}

function isStaffActor(actor: ChatActor | null | undefined): boolean {
  return typeof actor?.tier === 'number' && actor.tier <= 3;
}

function toDirectoryItem(
  member: any,
  sessionLastSeenByMember: Map<string, number> = new Map()
): ChatMemberDirectoryItem {
  const tier = typeof member?.tier === 'number' ? member.tier : 4;
  const { presenceStatus, lastSeenAt } = resolveMemberPresence(member, sessionLastSeenByMember);
  return {
    id: String(member.id),
    name: String(member.name || member.email || 'Member'),
    email: String(member.email || ''),
    role: String(member.role || (tier === 5 ? 'Mentor' : tier === 4 ? 'Founder' : 'Staff')),
    tier,
    avatarUrl: member.avatarUrl || undefined,
    presenceStatus,
    lastSeenAt,
  };
}

export function makeDmRoomId(idA: string, idB: string): string {
  const [a, b] = [String(idA), String(idB)].sort();
  return `dm:${a}:${b}`;
}

export function parseDmRoomId(roomId: string): [string, string] | null {
  if (!roomId || !roomId.startsWith('dm:')) return null;
  const parts = roomId.split(':');
  if (parts.length !== 3 || !parts[1] || !parts[2]) return null;
  return [parts[1], parts[2]];
}

async function ensureDefaultChannels(): Promise<ChatRoomRecord[]> {
  const existing = await readCollection<ChatRoomRecord>('chatRooms');
  if (existing && existing.length > 0) return existing;

  const now = new Date().toISOString();
  const defaults: ChatRoomRecord[] = [
    {
      id: 'general',
      kind: 'channel',
      name: 'General',
      description: 'Open workspace for founders and the RTBI team.',
      staffOnly: false,
      createdAt: now,
      createdBy: 'system',
    },
    {
      id: 'programme-updates',
      kind: 'channel',
      name: 'Programme Updates',
      description: 'Cohort milestones, demo days, and programme notices.',
      staffOnly: false,
      createdAt: now,
      createdBy: 'system',
    },
    {
      id: 'staff-lounge',
      kind: 'channel',
      name: 'Staff Lounge',
      description: 'Internal RTBI staff coordination.',
      staffOnly: true,
      createdAt: now,
      createdBy: 'system',
    },
  ];

  return mutateCollection<ChatRoomRecord>('chatRooms', (current) =>
    current && current.length > 0 ? current : defaults
  );
}

async function markRoomRead(memberId: string, roomId: string): Promise<void> {
  const id = `${memberId}::${roomId}`;
  const now = new Date().toISOString();
  await mutateCollection<ChatReadStateRecord>('chatReadState', (current) => {
    const rest = (current || []).filter((r) => r.id !== id);
    return [...rest, { id, memberId, roomId, lastReadAt: now }];
  });
}

function isValidChatMessage(m: any): m is ChatMessageRecord {
  return Boolean(m && typeof m.roomId === 'string' && typeof m.body === 'string' && typeof m.createdAt === 'string');
}

function buildUnreadCount(
  roomMessages: ChatMessageRecord[],
  actorId: string,
  lastReadAt?: string
): number {
  const lastReadMs = lastReadAt ? new Date(lastReadAt).getTime() : 0;
  let count = 0;
  for (const msg of roomMessages) {
    if (msg.senderId === actorId) continue;
    const msgMs = new Date(msg.createdAt).getTime();
    if (!lastReadAt || msgMs > lastReadMs) count += 1;
  }
  return count;
}

function toPreview(body: string | undefined): string {
  return String(body ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

export async function listChatWorkspace(actor: ChatActor): Promise<{
  currentUserId: string;
  rooms: ChatRoomSummary[];
  directory: ChatMemberDirectoryItem[];
}> {
  const [channels, members, rawMessages, readStates, sessions] = await Promise.all([
    ensureDefaultChannels(),
    readCollection<any>('members'),
    readCollection<any>('teamMessages'),
    readCollection<ChatReadStateRecord>('chatReadState'),
    readCollection<any>('sessions'),
  ]);

  const sessionLastSeenByMember = new Map<string, number>();
  for (const s of sessions || []) {
    if (!s?.memberId) continue;
    const ms = s.lastSeenAt ? new Date(s.lastSeenAt).getTime() : 0;
    if (ms > (sessionLastSeenByMember.get(String(s.memberId)) ?? 0)) {
      sessionLastSeenByMember.set(String(s.memberId), ms);
    }
  }

  const isStaff = isStaffActor(actor);
  const activeMembers = (members || []).filter((m) => m && m.id && m.status !== 'Terminated');
  const memberById = new Map<string, any>(activeMembers.map((m) => [String(m.id), m]));

  const directory = activeMembers
    .filter((m) => String(m.id) !== String(actor.id))
    .map((m) => toDirectoryItem(m, sessionLastSeenByMember))
    .sort((a, b) => a.name.localeCompare(b.name));

  const readMap = new Map<string, string>();
  for (const rs of readStates || []) {
    if (rs?.memberId === actor.id && rs?.roomId) {
      readMap.set(rs.roomId, rs.lastReadAt);
    }
  }

  const messagesByRoom = new Map<string, ChatMessageRecord[]>();
  for (const msg of rawMessages || []) {
    if (!isValidChatMessage(msg)) continue;
    const list = messagesByRoom.get(msg.roomId);
    if (list) list.push(msg);
    else messagesByRoom.set(msg.roomId, [msg]);
  }
  for (const list of messagesByRoom.values()) {
    list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  const rooms: ChatRoomSummary[] = [];

  for (const ch of channels) {
    if (ch.staffOnly && !isStaff) continue;
    const msgs = messagesByRoom.get(ch.id) || [];
    const last = msgs[msgs.length - 1];
    rooms.push({
      id: ch.id,
      kind: 'channel',
      name: ch.name,
      description: ch.description,
      staffOnly: Boolean(ch.staffOnly),
      lastMessagePreview: last ? toPreview(last.body) : undefined,
      lastMessageAt: last?.createdAt,
      lastMessageId: last?.id,
      lastMessageSenderId: last?.senderId,
      lastMessageSenderName: last?.senderName,
      unreadCount: buildUnreadCount(msgs, actor.id, readMap.get(ch.id)),
    });
  }

  for (const [roomId, msgs] of messagesByRoom.entries()) {
    const pair = parseDmRoomId(roomId);
    if (!pair) continue;
    const [idA, idB] = pair;
    if (idA !== actor.id && idB !== actor.id) continue;
    const peerId = idA === actor.id ? idB : idA;
    const peerRaw = memberById.get(peerId);
    if (!peerRaw) continue;
    const peer = toDirectoryItem(peerRaw, sessionLastSeenByMember);
    const last = msgs[msgs.length - 1];
    rooms.push({
      id: roomId,
      kind: 'dm',
      name: peer.name,
      staffOnly: false,
      peer,
      lastMessagePreview: last ? toPreview(last.body) : undefined,
      lastMessageAt: last?.createdAt,
      lastMessageId: last?.id,
      lastMessageSenderId: last?.senderId,
      lastMessageSenderName: last?.senderName,
      unreadCount: buildUnreadCount(msgs, actor.id, readMap.get(roomId)),
    });
  }

  rooms.sort((a, b) => {
    const ta = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const tb = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    if (tb !== ta) return tb - ta;
    if (a.kind !== b.kind) return a.kind === 'channel' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  touchRoomDelivery(actor.id, rooms.map((r) => r.id));

  return {
    currentUserId: actor.id,
    rooms,
    directory,
  };
}

async function resolveRoomForActor(
  actor: ChatActor,
  roomId: string
): Promise<ChatRoomSummary | null> {
  const dmPair = parseDmRoomId(roomId);
  if (dmPair) {
    const [idA, idB] = dmPair;
    if (idA !== actor.id && idB !== actor.id) return null;
    const peerId = idA === actor.id ? idB : idA;
    const [members, sessions] = await Promise.all([
      readCollection<any>('members'),
      readCollection<any>('sessions'),
    ]);
    const sessionLastSeenByMember = new Map<string, number>();
    for (const s of sessions || []) {
      if (s?.memberId === peerId && s.lastSeenAt) {
        const ms = new Date(s.lastSeenAt).getTime();
        if (ms > (sessionLastSeenByMember.get(peerId) ?? 0)) sessionLastSeenByMember.set(peerId, ms);
      }
    }
    const peerRaw = (members || []).find((m) => String(m?.id) === peerId && m?.status !== 'Terminated');
    if (!peerRaw) return null;
    const peer = toDirectoryItem(peerRaw, sessionLastSeenByMember);
    return {
      id: roomId,
      kind: 'dm',
      name: peer.name,
      staffOnly: false,
      peer,
      unreadCount: 0,
    };
  }

  const channels = await ensureDefaultChannels();
  const ch = channels.find((c) => c.id === roomId);
  if (!ch) return null;
  if (ch.staffOnly && !isStaffActor(actor)) return null;
  return {
    id: ch.id,
    kind: 'channel',
    name: ch.name,
    description: ch.description,
    staffOnly: Boolean(ch.staffOnly),
    unreadCount: 0,
  };
}

export async function getChatRoomMessages(
  actor: ChatActor,
  roomId: string
): Promise<{ room: ChatRoomSummary; messages: ChatMessageRecord[] } | null> {
  const room = await resolveRoomForActor(actor, roomId);
  if (!room) return null;

  const [rawMessages, readStates] = await Promise.all([
    readCollection<any>('teamMessages'),
    readCollection<ChatReadStateRecord>('chatReadState'),
  ]);
  const rawSorted = (rawMessages || [])
    .filter((m): m is ChatMessageRecord => isValidChatMessage(m) && m.roomId === roomId)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  await markRoomRead(actor.id, roomId);
  touchRoomDelivery(actor.id, [roomId]);

  const peerId = room.kind === 'dm' ? room.peer?.id : undefined;

  // Compute sent / received / viewed receipts for messages sent by the current actor
  const otherReadTimes: number[] = [];
  for (const rs of readStates || []) {
    if (!rs || rs.roomId !== roomId || rs.memberId === actor.id) continue;
    if (peerId && rs.memberId !== peerId) continue;
    const ms = new Date(rs.lastReadAt).getTime();
    if (!Number.isNaN(ms)) otherReadTimes.push(ms);
  }

  const otherDeliveryTimes: number[] = [];
  if (peerId) {
    const dMs = deliveryMap.get(`${peerId}::${roomId}`) ?? 0;
    const pMs = presenceMap.get(peerId)?.lastSeenMs ?? 0;
    const best = Math.max(dMs, pMs);
    if (best > 0) otherDeliveryTimes.push(best);
  } else {
    for (const [key, ms] of deliveryMap.entries()) {
      const [mid, rid] = key.split('::');
      if (rid === roomId && mid !== actor.id) otherDeliveryTimes.push(ms);
    }
    for (const [mid, entry] of presenceMap.entries()) {
      if (mid !== actor.id) otherDeliveryTimes.push(entry.lastSeenMs);
    }
  }

  const maxOtherReadMs = otherReadTimes.length > 0 ? Math.max(...otherReadTimes) : 0;
  const maxOtherDeliveryMs = otherDeliveryTimes.length > 0 ? Math.max(...otherDeliveryTimes) : 0;

  const messages: ChatMessageRecord[] = rawSorted.map((m) => {
    if (m.senderId !== actor.id) return m;
    const msgMs = new Date(m.createdAt).getTime();
    let deliveryStatus: MessageDeliveryStatus = 'sent';
    if (maxOtherReadMs >= msgMs) {
      deliveryStatus = 'viewed';
    } else if (maxOtherDeliveryMs >= msgMs) {
      deliveryStatus = 'received';
    }
    return { ...m, deliveryStatus };
  });

  const last = messages[messages.length - 1];
  return {
    room: {
      ...room,
      lastMessagePreview: last ? toPreview(last.body) : undefined,
      lastMessageAt: last?.createdAt,
      unreadCount: 0,
    },
    messages,
  };
}

export async function sendChatMessage(
  actor: ChatActor,
  input: { roomId?: string; recipientId?: string; body: string }
): Promise<{ message: ChatMessageRecord; room: ChatRoomSummary }> {
  const body = String(input.body ?? '').trim();
  if (!body) {
    throw new Error('Message body cannot be empty.');
  }

  let targetRoomId = String(input.roomId ?? '').trim();
  if (input.recipientId) {
    const recipientId = String(input.recipientId).trim();
    if (!recipientId || recipientId === actor.id) {
      throw new Error('A valid recipient member is required.');
    }
    targetRoomId = makeDmRoomId(actor.id, recipientId);
  }

  if (!targetRoomId) {
    throw new Error('Either roomId or recipientId is required.');
  }

  const room = await resolveRoomForActor(actor, targetRoomId);
  if (!room) {
    throw new Error('Chat room not found or access denied.');
  }

  const now = new Date().toISOString();
  const message: ChatMessageRecord = {
    id: `cmsg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    roomId: targetRoomId,
    senderId: actor.id,
    senderName: actor.name || actor.email || 'Member',
    senderRole: actor.role || (actor.tier === 4 ? 'Founder' : 'Staff'),
    senderTier: actor.tier,
    body,
    createdAt: now,
  };

  await mutateCollection<any>('teamMessages', (current) => [...(current || []), message]);
  await markRoomRead(actor.id, targetRoomId);

  return {
    message: { ...message, deliveryStatus: 'sent' },
    room: {
      ...room,
      lastMessagePreview: toPreview(body),
      lastMessageAt: now,
      unreadCount: 0,
    },
  };
}

function slugifyChannelName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'channel';
}

export async function createChatChannel(
  actor: ChatActor,
  input: { name: string; description?: string; staffOnly?: boolean }
): Promise<{ room: ChatRoomSummary }> {
  const name = String(input.name ?? '').trim();
  if (!name) {
    throw new Error('Channel name is required.');
  }

  const channels = await ensureDefaultChannels();
  const baseSlug = slugifyChannelName(name);
  let id = baseSlug;
  let suffix = 2;
  const existingIds = new Set(channels.map((c) => c.id));
  while (existingIds.has(id)) {
    id = `${baseSlug}-${suffix++}`;
  }

  const staffOnly = isStaffActor(actor) ? Boolean(input.staffOnly) : false;
  const description = String(input.description ?? '').trim() || undefined;
  const now = new Date().toISOString();

  const record: ChatRoomRecord = {
    id,
    kind: 'channel',
    name,
    description,
    staffOnly,
    createdAt: now,
    createdBy: actor.id,
  };

  await mutateCollection<ChatRoomRecord>('chatRooms', (current) => [...(current || []), record]);

  return {
    room: {
      id: record.id,
      kind: 'channel',
      name: record.name,
      description: record.description,
      staffOnly,
      unreadCount: 0,
    },
  };
}

/**
 * Kept for compatibility with `/api/communications/messages/inbound`.
 */
export async function recordInboundFounderReply(input: {
  fromEmail: string;
  fromName?: string;
  subject?: string;
  body: string;
  receivedAt?: string;
}): Promise<TeamMessageRecord> {
  const fromEmail = String(input.fromEmail ?? '').trim();
  const founderKey = fromEmail.toLowerCase();
  if (!founderKey || !founderKey.includes('@')) {
    throw new Error('A valid sender email address (fromEmail) is required.');
  }

  const body = String(input.body ?? '').trim();
  if (!body) {
    throw new Error('Inbound message body cannot be empty.');
  }

  const subject = String(input.subject ?? '').trim() || 'Re: RTBI Portal';
  const fromName = String(input.fromName ?? '').trim() || fromEmail;
  const createdAt =
    input.receivedAt && !Number.isNaN(new Date(input.receivedAt).getTime())
      ? new Date(input.receivedAt).toISOString()
      : new Date().toISOString();

  const record: TeamMessageRecord = {
    id: `tmsg-in-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    founderKey,
    founderEmail: fromEmail,
    founderName: fromName,
    direction: 'inbound',
    subject,
    body,
    createdAt,
    actorName: fromName,
  };

  await mutateCollection<any>('teamMessages', (current) => [...(current || []), record]);

  return record;
}
