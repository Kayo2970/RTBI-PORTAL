import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/session';
import { apiError } from '@/lib/api-error';
import {
  createChatChannel,
  getChatRoomMessages,
  listChatWorkspace,
  sendChatMessage,
  touchMemberPresence,
} from '@/lib/team-messages-server';

export async function GET(request: Request) {
  try {
    const actor = await requireSession(request, { allowNonSuperUser: true });
    const { searchParams } = new URL(request.url);
    const roomId = searchParams.get('room');
    const isIdle = searchParams.get('idle') === '1';

    touchMemberPresence(actor.id, isIdle);

    if (roomId) {
      const detail = await getChatRoomMessages(actor, roomId);
      if (!detail) {
        return NextResponse.json({ error: 'Chat room not found or access denied.' }, { status: 404 });
      }
      return NextResponse.json(detail);
    }

    const workspace = await listChatWorkspace(actor);
    return NextResponse.json(workspace);
  } catch (err) {
    return apiError(err, 'communications-messages-get', 500);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireSession(request, { allowNonSuperUser: true });
    const body = await request.json();

    if (body?.action === 'heartbeat') {
      touchMemberPresence(actor.id, Boolean(body?.idle));
      return NextResponse.json({ ok: true });
    }

    if (body?.action === 'create_channel') {
      const result = await createChatChannel(actor, {
        name: body?.name,
        description: body?.description,
        staffOnly: body?.staffOnly,
      });
      return NextResponse.json(result, { status: 201 });
    }

    const result = await sendChatMessage(actor, {
      roomId: body?.roomId,
      recipientId: body?.recipientId,
      body: body?.body,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return apiError(err, 'communications-messages-post', 400);
  }
}
