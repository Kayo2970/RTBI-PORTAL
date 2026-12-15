import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { requireSession } from '@/lib/session';
import { isInternalStaff } from '@/lib/permissions-server';
import { apiError } from '@/lib/api-error';
import { recordInboundFounderReply } from '@/lib/team-messages-server';

function matchesWebhookSecret(request: Request): boolean {
  const configured = process.env.INBOUND_EMAIL_WEBHOOK_SECRET;
  if (!configured) return false;
  const provided =
    request.headers.get('x-webhook-secret') ||
    request.headers.get('x-inbound-secret') ||
    '';
  if (!provided) return false;
  const a = Buffer.from(configured);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  try {
    if (!matchesWebhookSecret(request)) {
      const actor = await requireSession(request);
      if (!isInternalStaff(actor)) {
        return NextResponse.json({ error: 'You do not have permission to record inbound messages.' }, { status: 403 });
      }
    }

    const body = await request.json();
    const message = await recordInboundFounderReply({
      fromEmail: body?.fromEmail,
      fromName: body?.fromName,
      subject: body?.subject,
      body: body?.body,
      receivedAt: body?.receivedAt,
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return apiError(err, 'communications-messages-inbound-post', 400);
  }
}

