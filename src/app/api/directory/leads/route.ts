import { NextResponse } from 'next/server';
import { mutateCollection } from '@/lib/server-db';
import { requireSession } from '@/lib/session';
import { isInternalStaff } from '@/lib/permissions-server';
import { apiError } from '@/lib/api-error';

export interface LeadRecord {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  organization?: string;
  sector?: string;
  stage?: string;
  source?: string;
  status: 'New' | 'Contacted' | 'Qualified' | 'Converted' | 'Archived';
  notes?: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
}

const VALID_STATUSES = new Set(['New', 'Contacted', 'Qualified', 'Converted', 'Archived']);

export async function POST(request: Request) {
  try {
    const actor = await requireSession(request);
    if (!isInternalStaff(actor)) {
      return NextResponse.json({ error: 'Staff access required to add leads.' }, { status: 403 });
    }

    const body = await request.json();
    const name = String(body?.name ?? '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Lead name is required.' }, { status: 400 });
    }

    const status = VALID_STATUSES.has(body?.status) ? body.status : 'New';
    const now = new Date().toISOString();
    const record: LeadRecord = {
      id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      email: String(body?.email ?? '').trim() || undefined,
      phone: String(body?.phone ?? '').trim() || undefined,
      organization: String(body?.organization ?? '').trim() || undefined,
      sector: String(body?.sector ?? '').trim() || undefined,
      stage: String(body?.stage ?? '').trim() || undefined,
      source: String(body?.source ?? '').trim() || 'Direct',
      status,
      notes: String(body?.notes ?? '').trim() || undefined,
      createdAt: now,
      createdBy: actor.name || actor.email || 'Staff',
      updatedAt: now,
    };

    await mutateCollection<LeadRecord>('leads', (current) => [record, ...(current || [])]);
    return NextResponse.json({ lead: record }, { status: 201 });
  } catch (err) {
    return apiError(err, 'directory-leads-post', 400);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireSession(request);
    if (!isInternalStaff(actor)) {
      return NextResponse.json({ error: 'Staff access required to update leads.' }, { status: 403 });
    }

    const body = await request.json();
    const id = String(body?.id ?? '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Lead id is required.' }, { status: 400 });
    }

    let updatedRecord: LeadRecord | null = null;
    await mutateCollection<LeadRecord>('leads', (current) =>
      (current || []).map((l) => {
        if (l.id !== id) return l;
        const next: LeadRecord = {
          ...l,
          name: body.name !== undefined ? String(body.name).trim() || l.name : l.name,
          email: body.email !== undefined ? String(body.email).trim() || undefined : l.email,
          phone: body.phone !== undefined ? String(body.phone).trim() || undefined : l.phone,
          organization: body.organization !== undefined ? String(body.organization).trim() || undefined : l.organization,
          sector: body.sector !== undefined ? String(body.sector).trim() || undefined : l.sector,
          stage: body.stage !== undefined ? String(body.stage).trim() || undefined : l.stage,
          source: body.source !== undefined ? String(body.source).trim() || undefined : l.source,
          status: VALID_STATUSES.has(body.status) ? body.status : l.status,
          notes: body.notes !== undefined ? String(body.notes).trim() || undefined : l.notes,
          updatedAt: new Date().toISOString(),
        };
        updatedRecord = next;
        return next;
      })
    );

    if (!updatedRecord) {
      return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
    }
    return NextResponse.json({ lead: updatedRecord });
  } catch (err) {
    return apiError(err, 'directory-leads-patch', 400);
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireSession(request);
    if (!isInternalStaff(actor)) {
      return NextResponse.json({ error: 'Staff access required to delete leads.' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get('id') ?? '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Lead id is required.' }, { status: 400 });
    }

    let removed = false;
    await mutateCollection<LeadRecord>('leads', (current) => {
      const next = (current || []).filter((l) => {
        if (l.id === id) {
          removed = true;
          return false;
        }
        return true;
      });
      return next;
    });

    if (!removed) {
      return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err, 'directory-leads-delete', 400);
  }
}
