import { NextResponse } from 'next/server';
import { readCollection } from '@/lib/server-db';
import { requireSession } from '@/lib/session';
import { isInternalStaff } from '@/lib/permissions-server';
import { apiError } from '@/lib/api-error';
import type { Application, Startup } from '@/lib/incubation/types';

export type DirectoryCategory = 'leads' | 'founders' | 'employees' | 'guests' | 'mentors';

export interface DirectoryEntry {
  id: string;
  sourceId: string;
  category: DirectoryCategory;
  name: string;
  email?: string;
  phone?: string;
  organization?: string;
  roleOrTitle?: string;
  status?: string;
  tags?: string[];
  notes?: string;
  sourceType: 'crm_lead' | 'application' | 'member' | 'guest' | 'mentor_register';
  editable?: boolean;
  href?: string;
  meta?: Record<string, string | boolean | undefined>;
}

function extractStartupName(app: Application): string {
  const s = app.sections || {};
  return (s.startupName || s['B.startupName'] || s.B_startupName || '').trim();
}

function extractSector(app: Application): string {
  const s = app.sections || {};
  return (s.sector || s['B.sector'] || s.B_sector || '').trim();
}

export async function GET(request: Request) {
  try {
    const actor = await requireSession(request, { allowNonSuperUser: true });
    const staff = isInternalStaff(actor);

    const { searchParams } = new URL(request.url);
    const categoryParam = (searchParams.get('category') || 'all').toLowerCase();
    const q = (searchParams.get('q') || '').trim().toLowerCase();

    const [members, startups, applications, guests, leads, incubationRecords] = await Promise.all([
      readCollection<any>('members'),
      readCollection<Startup>('startups'),
      staff ? readCollection<Application>('applications') : Promise.resolve([]),
      readCollection<any>('guests'),
      staff ? readCollection<any>('leads') : Promise.resolve([]),
      staff ? readCollection<any>('incubationRecords') : Promise.resolve([]),
    ]);

    const startupById = new Map<string, Startup>((startups || []).map((s) => [s.id, s]));
    const startupByFounderId = new Map<string, Startup>();
    for (const s of startups || []) {
      for (const fid of s.founderMemberIds || []) {
        startupByFounderId.set(fid, s);
      }
    }

    const allEntries: DirectoryEntry[] = [];

    // 1. Leads (CRM leads + active applications) — staff only
    if (staff) {
      for (const l of leads || []) {
        allEntries.push({
          id: `lead:${l.id}`,
          sourceId: l.id,
          category: 'leads',
          name: l.name || 'Unnamed Lead',
          email: l.email || undefined,
          phone: l.phone || undefined,
          organization: l.organization || undefined,
          roleOrTitle: l.stage || l.sector || 'Prospective Lead',
          status: l.status || 'New',
          tags: [l.sector, l.source || 'CRM Lead'].filter(Boolean),
          notes: l.notes || undefined,
          sourceType: 'crm_lead',
          editable: true,
          meta: {
            sector: l.sector,
            stage: l.stage,
            source: l.source || 'CRM Lead',
          },
        });
      }

      for (const app of applications || []) {
        const startupName = extractStartupName(app);
        const sector = extractSector(app);
        allEntries.push({
          id: `app:${app.id}`,
          sourceId: app.id,
          category: 'leads',
          name: app.applicantName || app.applicantEmail || 'Applicant',
          email: app.applicantEmail || undefined,
          organization: startupName || undefined,
          roleOrTitle: sector ? `Applicant · ${sector}` : 'Incubation Applicant',
          status: app.status || 'Received',
          tags: ['Application', sector].filter(Boolean),
          sourceType: 'application',
          editable: false,
          href: `/dashboard/incubation/applications`,
          meta: {
            source: 'Application',
            sector,
          },
        });
      }
    }

    // 2. Founders (Tier-4 members + linked startups)
    for (const m of members || []) {
      if (m?.tier !== 4) continue;
      const linkedStartup = startupByFounderId.get(m.id) || (m.startupId ? startupById.get(m.startupId) : undefined);
      allEntries.push({
        id: `founder:${m.id}`,
        sourceId: m.id,
        category: 'founders',
        name: m.name || m.email || 'Founder',
        email: m.email || undefined,
        phone: m.phone || m.mobile || undefined,
        organization: linkedStartup?.name || m.companyName || m.department || 'Unassigned Startup',
        roleOrTitle: m.role || 'Founder',
        status: linkedStartup?.status || m.status || 'Active',
        tags: [linkedStartup?.pathway, linkedStartup?.sector].filter(Boolean) as string[],
        sourceType: 'member',
        editable: false,
        href: '/dashboard/incubation',
        meta: {
          startupId: linkedStartup?.id,
          pathway: linkedStartup?.pathway,
        },
      });
    }

    // 3. Employees (Tiers 1–3) — staff only
    if (staff) {
      const tierNames: Record<number, string> = { 1: 'Super User', 2: 'CEO', 3: 'Employee' };
      for (const m of members || []) {
        if (typeof m?.tier !== 'number' || m.tier > 3) continue;
        allEntries.push({
          id: `emp:${m.id}`,
          sourceId: m.id,
          category: 'employees',
          name: m.name || m.email || 'Team Member',
          email: m.email || undefined,
          phone: m.phone || m.mobile || undefined,
          organization: m.department || 'RTBI',
          roleOrTitle: m.role || tierNames[m.tier] || 'Staff',
          status: m.status || 'Active',
          tags: [tierNames[m.tier], m.employeeId].filter(Boolean),
          sourceType: 'member',
          editable: false,
          href: '/dashboard/users',
          meta: {
            employeeId: m.employeeId,
            tierLabel: tierNames[m.tier],
          },
        });
      }
    }

    // 4. Guests
    for (const g of guests || []) {
      allEntries.push({
        id: `guest:${g.id}`,
        sourceId: g.id,
        category: 'guests',
        name: g.name || 'Guest',
        email: g.email || undefined,
        phone: g.phone || g.telephone || undefined,
        organization: g.organization || undefined,
        roleOrTitle: g.designation || 'Guest Contact',
        status: g.visitingCardFrontUrl || g.visitingCardUrl ? 'Card on file' : 'Contact',
        tags: [g.organization, g.designation].filter(Boolean),
        notes: g.notes || undefined,
        sourceType: 'guest',
        editable: false,
        href: '/dashboard/guest-directory',
        meta: {
          website: g.website,
          linkedin: g.linkedin,
          address: g.address,
        },
      });
    }

    // 5. Mentors (Incubation Mentor Register + Tier-5 Mentor users) — staff only
    if (staff) {
      for (const m of members || []) {
        if (m?.tier !== 5) continue;
        allEntries.push({
          id: `mentor-user:${m.id}`,
          sourceId: m.id,
          category: 'mentors',
          name: m.name || m.email || 'Mentor',
          email: m.email || undefined,
          phone: m.phone || m.mobile || undefined,
          organization: m.department || m.companyName || 'RTBI Mentor Network',
          roleOrTitle: m.role || 'Mentor',
          status: m.status || 'Active',
          tags: ['Mentor Account'],
          sourceType: 'member',
          editable: false,
          href: '/dashboard/users',
        });
      }
      for (const rec of incubationRecords || []) {
        if (rec?.kind !== 'mentor') continue;
        const mentee = rec.menteeStartupId ? startupById.get(rec.menteeStartupId) : undefined;
        allEntries.push({
          id: `mentor:${rec.id}`,
          sourceId: rec.id,
          category: 'mentors',
          name: rec.name || 'Mentor',
          email: rec.email || undefined,
          phone: rec.phone || undefined,
          organization: mentee?.name ? `Mentoring ${mentee.name}` : rec.organization || 'RTBI Mentor Network',
          roleOrTitle: rec.expertise || rec.mentorType || 'Mentor',
          status: rec.status || 'Active',
          tags: [rec.mentorType, rec.coiDeclared ? 'COI Declared' : undefined].filter(Boolean) as string[],
          sourceType: 'mentor_register',
          editable: false,
          href: '/dashboard/incubation/records/mentor',
          meta: {
            mentorType: rec.mentorType,
            expertise: rec.expertise,
            coiDeclared: Boolean(rec.coiDeclared),
          },
        });
      }
    }

    const counts: Record<DirectoryCategory | 'all', number> = {
      all: allEntries.length,
      leads: allEntries.filter((e) => e.category === 'leads').length,
      founders: allEntries.filter((e) => e.category === 'founders').length,
      employees: allEntries.filter((e) => e.category === 'employees').length,
      guests: allEntries.filter((e) => e.category === 'guests').length,
      mentors: allEntries.filter((e) => e.category === 'mentors').length,
    };

    const filtered = allEntries.filter((entry) => {
      if (categoryParam !== 'all' && entry.category !== categoryParam) return false;
      if (!q) return true;
      const haystack = [
        entry.name,
        entry.email,
        entry.phone,
        entry.organization,
        entry.roleOrTitle,
        entry.status,
        ...(entry.tags || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    filtered.sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({
      isStaff: staff,
      counts,
      entries: filtered,
    });
  } catch (err) {
    return apiError(err, 'directory-api-get', 500);
  }
}
