import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/session';
import { isInternalStaff } from '@/lib/permissions-server';
import { apiError } from '@/lib/api-error';
import {
  COMMUNICATION_SAMPLE_DATA,
  COMMUNICATION_VARIABLES,
  getCommunicationLogo,
  getCommunicationTemplates,
  isValidTriggerKey,
  resetCommunicationTemplate,
  saveCommunicationLogo,
  saveCommunicationTemplate,
} from '@/lib/communication-templates';

export async function GET(request: Request) {
  try {
    const actor = await requireSession(request);
    if (!isInternalStaff(actor)) {
      return NextResponse.json({ error: 'You do not have permission to view communication templates.' }, { status: 403 });
    }

    const [templates, branding] = await Promise.all([
      getCommunicationTemplates(),
      getCommunicationLogo(),
    ]);

    return NextResponse.json({
      templates,
      logoDataUrl: branding.logoDataUrl,
      logoUrl: branding.logoUrl,
      variables: COMMUNICATION_VARIABLES,
      sampleData: COMMUNICATION_SAMPLE_DATA,
    });
  } catch (err) {
    return apiError(err, 'communications-templates-get', 500);
  }
}

export async function PUT(request: Request) {
  try {
    const actor = await requireSession(request);
    if (!isInternalStaff(actor)) {
      return NextResponse.json({ error: 'You do not have permission to update communication templates.' }, { status: 403 });
    }

    const body = await request.json();
    const actorName = actor.name || actor.email || 'Staff';

    if (body?.action === 'reset') {
      const triggerKey = String(body.triggerKey ?? '');
      if (!isValidTriggerKey(triggerKey)) {
        return NextResponse.json({ error: 'Invalid triggerKey.' }, { status: 400 });
      }
      const template = await resetCommunicationTemplate(triggerKey);
      const templates = await getCommunicationTemplates();
      return NextResponse.json({ template, templates });
    }

    if (body && 'logoDataUrl' in body) {
      const branding = await saveCommunicationLogo(body.logoDataUrl ?? null, actorName);
      return NextResponse.json({
        logoDataUrl: branding.logoDataUrl,
        logoUrl: branding.logoUrl,
      });
    }

    const triggerKey = String(body?.triggerKey ?? '');
    if (!isValidTriggerKey(triggerKey)) {
      return NextResponse.json({ error: 'Invalid or missing triggerKey.' }, { status: 400 });
    }

    const template = await saveCommunicationTemplate(
      triggerKey,
      String(body?.subject ?? ''),
      String(body?.body ?? ''),
      actorName
    );
    const templates = await getCommunicationTemplates();
    return NextResponse.json({ template, templates });
  } catch (err) {
    return apiError(err, 'communications-templates-put', 400);
  }
}

