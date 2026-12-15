'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Sparkles,
  Rocket,
  ShieldCheck,
  Contact,
  BookOpen,
  Search,
  Plus,
  Download,
  Mail,
  Phone,
  Building2,
  ExternalLink,
  Edit2,
  Trash2,
  X,
  Loader2,
  RefreshCw,
  type LucideIcon,
} from 'lucide-react';
import { authHeaders } from '@/lib/local-data';
import { downloadCsv, toCsvRow } from '@/lib/csv';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Badge, statusTone } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { toast } from '@/components/ui/toast';

export type DirectoryCategory = 'leads' | 'founders' | 'employees' | 'guests' | 'mentors';
export type DirectoryFilter = 'all' | DirectoryCategory;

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

interface CategoryMeta {
  key: DirectoryFilter;
  label: string;
  plural: string;
  description: string;
  href: string;
  icon: LucideIcon;
  badgeClass: string;
  staffOnly?: boolean;
}

const CATEGORIES: CategoryMeta[] = [
  {
    key: 'all',
    label: 'All',
    plural: 'All Directory',
    description: 'Unified view across leads, founders, employees, guests, and mentors.',
    href: '/dashboard/directory',
    icon: Users,
    badgeClass: 'bg-theme-border/30 text-theme-text-primary border-theme-border',
  },
  {
    key: 'leads',
    label: 'Leads',
    plural: 'Leads',
    description: 'Prospective startups, CRM leads, and incubation applicants.',
    href: '/dashboard/directory/leads',
    icon: Sparkles,
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    staffOnly: true,
  },
  {
    key: 'founders',
    label: 'Founders',
    plural: 'Founders',
    description: 'Incubated startup founders and cohort entrepreneurs.',
    href: '/dashboard/directory/founders',
    icon: Rocket,
    badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  },
  {
    key: 'employees',
    label: 'Employees',
    plural: 'Employees',
    description: 'RTBI leadership, staff, and internal operations team.',
    href: '/dashboard/directory/employees',
    icon: ShieldCheck,
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    staffOnly: true,
  },
  {
    key: 'guests',
    label: 'Guests',
    plural: 'Guests',
    description: 'External visitors, partners, and business card contacts.',
    href: '/dashboard/directory/guests',
    icon: Contact,
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  {
    key: 'mentors',
    label: 'Mentors',
    plural: 'Mentors',
    description: 'Technical and business mentors supporting cohort startups.',
    href: '/dashboard/directory/mentors',
    icon: BookOpen,
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    staffOnly: true,
  },
];

const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.key, c]));

const LEAD_STATUSES = ['New', 'Contacted', 'Qualified', 'Converted', 'Archived'] as const;

interface LeadFormState {
  id?: string;
  name: string;
  email: string;
  phone: string;
  organization: string;
  sector: string;
  stage: string;
  status: string;
  notes: string;
}

const EMPTY_LEAD_FORM: LeadFormState = {
  name: '',
  email: '',
  phone: '',
  organization: '',
  sector: '',
  stage: '',
  status: 'New',
  notes: '',
};

export function DirectoryView({
  initialCategory = 'all',
  lockedCategory = false,
}: {
  initialCategory?: DirectoryFilter;
  lockedCategory?: boolean;
}) {
  const [activeCategory, setActiveCategory] = useState<DirectoryFilter>(initialCategory);
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [counts, setCounts] = useState<Record<DirectoryFilter, number>>({
    all: 0,
    leads: 0,
    founders: 0,
    employees: 0,
    guests: 0,
    mentors: 0,
  });
  const [isStaff, setIsStaff] = useState(true);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [leadForm, setLeadForm] = useState<LeadFormState>(EMPTY_LEAD_FORM);
  const [savingLead, setSavingLead] = useState(false);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/directory', { headers: authHeaders() });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load directory');
      }
      const data = await res.json();
      setEntries(Array.isArray(data.entries) ? data.entries : []);
      if (data.counts) setCounts(data.counts);
      setIsStaff(Boolean(data.isStaff));
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load directory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const visibleCategories = useMemo(
    () => CATEGORIES.filter((c) => !c.staffOnly || isStaff),
    [isStaff]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (activeCategory !== 'all' && entry.category !== activeCategory) return false;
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
  }, [entries, activeCategory, search]);

  const activeMeta = CATEGORY_MAP.get(activeCategory) ?? CATEGORIES[0];
  const ActiveIcon = activeMeta.icon;

  const handleExportCsv = () => {
    const header = toCsvRow(['Category', 'Name', 'Email', 'Phone', 'Organization', 'Role / Title', 'Status']);
    const rows = filteredEntries.map((e) =>
      toCsvRow([
        e.category,
        e.name,
        e.email || '',
        e.phone || '',
        e.organization || '',
        e.roleOrTitle || '',
        e.status || '',
      ])
    );
    downloadCsv(`rtbi-directory-${activeCategory}.csv`, [header, ...rows].join('\n'));
    toast.success(`Exported ${filteredEntries.length} directory records`);
  };

  const openCreateLead = () => {
    setLeadForm(EMPTY_LEAD_FORM);
    setLeadModalOpen(true);
  };

  const openEditLead = (entry: DirectoryEntry) => {
    setLeadForm({
      id: entry.sourceId,
      name: entry.name,
      email: entry.email || '',
      phone: entry.phone || '',
      organization: entry.organization || '',
      sector: String(entry.meta?.sector || ''),
      stage: String(entry.meta?.stage || ''),
      status: entry.status || 'New',
      notes: entry.notes || '',
    });
    setLeadModalOpen(true);
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadForm.name.trim()) {
      toast.error('Lead name is required');
      return;
    }
    setSavingLead(true);
    try {
      const isEdit = Boolean(leadForm.id);
      const res = await fetch('/api/directory/leads', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(leadForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save lead');
      toast.success(isEdit ? 'Lead updated' : 'Lead added to directory');
      setLeadModalOpen(false);
      await loadDirectory();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save lead');
    } finally {
      setSavingLead(false);
    }
  };

  const handleDeleteLead = async (entry: DirectoryEntry) => {
    try {
      const res = await fetch(`/api/directory/leads?id=${encodeURIComponent(entry.sourceId)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete lead');
      toast.success('Lead removed');
      await loadDirectory();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete lead');
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title={lockedCategory ? `${activeMeta.plural} Directory` : 'Directory'}
        description={activeMeta.description}
        icon={<ActiveIcon className="h-6 w-6 text-accent" />}
        breadcrumb={
          lockedCategory ? (
            <div className="flex items-center gap-1.5">
              <Link href="/dashboard/directory" className="hover:text-theme-text-primary underline-offset-2 hover:underline">
                Directory
              </Link>
              <span>/</span>
              <span className="text-theme-text-primary font-medium">{activeMeta.plural}</span>
            </div>
          ) : undefined
        }
        actions={
          <>
            <Button variant="bordered" size="sm" onClick={loadDirectory} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            <Button variant="bordered" size="sm" onClick={handleExportCsv} disabled={filteredEntries.length === 0}>
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </Button>
            {activeCategory === 'guests' && (
              <Link href="/dashboard/guest-directory">
                <Button variant="bordered" size="sm">
                  <ExternalLink className="h-4 w-4" />
                  <span>Guest Cards &amp; OCR</span>
                </Button>
              </Link>
            )}
            {activeCategory === 'employees' && isStaff && (
              <Link href="/dashboard/users">
                <Button variant="bordered" size="sm">
                  <ExternalLink className="h-4 w-4" />
                  <span>Manage Users</span>
                </Button>
              </Link>
            )}
            {activeCategory === 'mentors' && isStaff && (
              <Link href="/dashboard/incubation/records/mentor">
                <Button variant="bordered" size="sm">
                  <ExternalLink className="h-4 w-4" />
                  <span>Mentor Register</span>
                </Button>
              </Link>
            )}
            {isStaff && (activeCategory === 'all' || activeCategory === 'leads') && (
              <Button variant="solid" color="accent" size="sm" onClick={openCreateLead}>
                <Plus className="h-4 w-4" />
                <span>Add Lead</span>
              </Button>
            )}
          </>
        }
      />

      {/* Unified Overview: Category Cards */}
      {!lockedCategory && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {visibleCategories.map((cat) => {
            const Icon = cat.icon;
            const selected = activeCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveCategory(cat.key)}
                className={`text-left rounded-xl border p-3.5 transition-all ${
                  selected
                    ? 'bg-accent/10 border-accent shadow-sm'
                    : 'bg-theme-card border-theme-border hover:border-accent/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className={`inline-flex p-1.5 rounded-lg border ${cat.badgeClass}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-xl font-bold text-theme-text-primary tabular-nums">
                    {counts[cat.key] ?? 0}
                  </span>
                </div>
                <div className="text-sm font-semibold text-theme-text-primary">{cat.label}</div>
                {cat.key !== 'all' && (
                  <Link
                    href={cat.href}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 text-xs text-accent hover:underline mt-1"
                  >
                    <span>Open view</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Search + Subdirectory Quick Switcher */}
      <div className="bg-theme-card border border-theme-border rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-theme-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${activeMeta.plural.toLowerCase()} by name, email, organization, or role…`}
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-theme-border bg-theme-background text-theme-text-primary placeholder:text-theme-text-secondary focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {visibleCategories.map((cat) => {
            const isCurrent = activeCategory === cat.key;
            if (lockedCategory) {
              return (
                <Link
                  key={cat.key}
                  href={cat.href}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    isCurrent
                      ? 'bg-accent text-white border-accent'
                      : 'bg-theme-background text-theme-text-secondary border-theme-border hover:text-theme-text-primary'
                  }`}
                >
                  {cat.label} ({counts[cat.key] ?? 0})
                </Link>
              );
            }
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveCategory(cat.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  isCurrent
                    ? 'bg-accent text-white border-accent'
                    : 'bg-theme-background text-theme-text-secondary border-theme-border hover:text-theme-text-primary'
                }`}
              >
                {cat.label} ({counts[cat.key] ?? 0})
              </button>
            );
          })}
        </div>
      </div>

      {/* Directory Table / List */}
      <div className="bg-theme-card border border-theme-border rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-theme-text-secondary">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading directory…</span>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={ActiveIcon}
              title={`No ${activeMeta.plural.toLowerCase()} found`}
              description={
                search
                  ? 'Try adjusting your search query or switching categories.'
                  : `No records are currently listed under ${activeMeta.plural}.`
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-theme-border bg-theme-background/50 text-xs font-semibold uppercase tracking-wider text-theme-text-secondary">
                  <th className="py-3 px-4">Name</th>
                  {activeCategory === 'all' && <th className="py-3 px-4">Category</th>}
                  <th className="py-3 px-4">Organization / Startup</th>
                  <th className="py-3 px-4">Role / Focus</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme-border text-sm">
                {filteredEntries.map((entry) => {
                  const catMeta = CATEGORY_MAP.get(entry.category)!;
                  return (
                    <tr key={entry.id} className="hover:bg-theme-background/40 transition-colors">
                      <td className="py-3 px-4 font-semibold text-theme-text-primary">
                        <div>{entry.name}</div>
                        {entry.tags && entry.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {entry.tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="inline-block text-[11px] font-medium px-1.5 py-0.5 rounded bg-theme-border/25 text-theme-text-secondary"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      {activeCategory === 'all' && (
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${catMeta.badgeClass}`}>
                            {catMeta.label}
                          </span>
                        </td>
                      )}
                      <td className="py-3 px-4 text-theme-text-secondary">
                        {entry.organization ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 shrink-0 opacity-70" />
                            <span>{entry.organization}</span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-theme-text-secondary">
                        {entry.roleOrTitle || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-0.5 text-xs text-theme-text-secondary">
                          {entry.email && (
                            <a href={`mailto:${entry.email}`} className="flex items-center gap-1.5 hover:text-accent">
                              <Mail className="h-3.5 w-3.5 shrink-0" />
                              <span>{entry.email}</span>
                            </a>
                          )}
                          {entry.phone && (
                            <div className="flex items-center gap-1.5">
                              <Phone className="h-3.5 w-3.5 shrink-0" />
                              <span>{entry.phone}</span>
                            </div>
                          )}
                          {!entry.email && !entry.phone && <span>—</span>}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {entry.status ? <Badge tone={statusTone(entry.status)}>{entry.status}</Badge> : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          {entry.editable && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditLead(entry)}
                                title="Edit lead"
                                className="p-1.5 rounded-lg text-theme-text-secondary hover:text-theme-text-primary hover:bg-theme-border/25"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLead(entry)}
                                title="Delete lead"
                                className="p-1.5 rounded-lg text-theme-text-secondary hover:text-red-500 hover:bg-red-500/10"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          {entry.href && (
                            <Link
                              href={entry.href}
                              title="Open source module"
                              className="p-1.5 rounded-lg text-theme-text-secondary hover:text-accent hover:bg-accent/10"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Lead Modal */}
      {leadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-theme-card border border-theme-border rounded-2xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-theme-border">
              <h2 className="text-lg font-bold text-theme-text-primary">
                {leadForm.id ? 'Edit Lead' : 'Add New Lead'}
              </h2>
              <button
                type="button"
                onClick={() => setLeadModalOpen(false)}
                className="p-1 rounded-lg text-theme-text-secondary hover:text-theme-text-primary"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveLead} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-theme-text-secondary mb-1">Full Name *</label>
                  <input
                    required
                    value={leadForm.name}
                    onChange={(e) => setLeadForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-theme-border bg-theme-background text-theme-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-theme-text-secondary mb-1">Organization / Startup</label>
                  <input
                    value={leadForm.organization}
                    onChange={(e) => setLeadForm((f) => ({ ...f, organization: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-theme-border bg-theme-background text-theme-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-theme-text-secondary mb-1">Email</label>
                  <input
                    type="email"
                    value={leadForm.email}
                    onChange={(e) => setLeadForm((f) => ({ ...f, email: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-theme-border bg-theme-background text-theme-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-theme-text-secondary mb-1">Phone</label>
                  <input
                    value={leadForm.phone}
                    onChange={(e) => setLeadForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-theme-border bg-theme-background text-theme-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-theme-text-secondary mb-1">Sector</label>
                  <input
                    value={leadForm.sector}
                    onChange={(e) => setLeadForm((f) => ({ ...f, sector: e.target.value }))}
                    placeholder="e.g. HealthTech, AI, CleanTech"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-theme-border bg-theme-background text-theme-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-theme-text-secondary mb-1">Status</label>
                  <select
                    value={leadForm.status}
                    onChange={(e) => setLeadForm((f) => ({ ...f, status: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-theme-border bg-theme-background text-theme-text-primary"
                  >
                    {LEAD_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-theme-text-secondary mb-1">Notes</label>
                <textarea
                  rows={3}
                  value={leadForm.notes}
                  onChange={(e) => setLeadForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-theme-border bg-theme-background text-theme-text-primary"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="bordered" size="sm" onClick={() => setLeadModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="solid" color="accent" size="sm" disabled={savingLead}>
                  {savingLead ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>{leadForm.id ? 'Save Changes' : 'Create Lead'}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
