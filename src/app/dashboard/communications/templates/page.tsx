'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  LayoutTemplate,
  Upload,
  Trash2,
  Save,
  RotateCcw,
  Eye,
  Sparkles,
  MessageSquare,
  RefreshCw,
  AlertCircle,
  Image as ImageIcon,
  ShieldCheck,
} from 'lucide-react';
import { authHeaders } from '@/lib/local-data';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';

type CommunicationTriggerKey =
  | 'task_assigned'
  | 'deadline_reminder'
  | 'task_reviewed'
  | 'application_received'
  | 'application_status'
  | 'selection_round_started'
  | 'selection_round_completed'
  | 'selection_enrolled'
  | 'founder_invite'
  | 'announcement';

type CommunicationVariableKey =
  | 'founder_name'
  | 'programme_name'
  | 'organisation_name'
  | 'task_title'
  | 'link'
  | 'status'
  | 'announcement_title'
  | 'round_title'
  | 'next_step'
  | 'round_note'
  | 'deadline'
  | 'meeting_time'
  | 'meeting_link';

interface CommunicationTemplateView {
  key: CommunicationTriggerKey;
  label: string;
  description: string;
  subject: string;
  body: string;
  defaultSubject: string;
  defaultBody: string;
  isCustom: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

interface CommunicationVariableDefinition {
  key: CommunicationVariableKey;
  token: string;
  label: string;
  description: string;
}

const FALLBACK_VARIABLES: CommunicationVariableDefinition[] = [
  { key: 'founder_name', token: '{{founder_name}}', label: 'Founder name', description: 'Recipient founder or applicant name' },
  { key: 'programme_name', token: '{{programme_name}}', label: 'Programme name', description: 'Incubation programme or cohort name' },
  { key: 'organisation_name', token: '{{organisation_name}}', label: 'Organisation name', description: 'Incubator / portal organisation name' },
  { key: 'task_title', token: '{{task_title}}', label: 'Task title', description: 'Title of the assigned or reviewed task' },
  { key: 'link', token: '{{link}}', label: 'Link', description: 'Relevant portal action or detail URL' },
  { key: 'status', token: '{{status}}', label: 'Status', description: 'Current application or task status' },
  { key: 'announcement_title', token: '{{announcement_title}}', label: 'Announcement title', description: 'Subject or headline of an announcement' },
  { key: 'round_title', token: '{{round_title}}', label: 'Round title', description: 'Selection round name or stage' },
  { key: 'next_step', token: '{{next_step}}', label: 'Next step', description: 'Expected next action for the founder' },
  { key: 'round_note', token: '{{round_note}}', label: 'Round note', description: 'Reviewer or committee note for the round' },
  { key: 'deadline', token: '{{deadline}}', label: 'Deadline', description: 'Formatted due date or deadline' },
  { key: 'meeting_time', token: '{{meeting_time}}', label: 'Meeting time', description: 'Scheduled interview or review meeting time' },
  { key: 'meeting_link', token: '{{meeting_link}}', label: 'Meeting link', description: 'Video call or meeting join URL' },
];

/**
 * Mirrors backend `escapeHtml` in `src/lib/communication-templates.ts`.
 * Used to guarantee template wording and sample values are escaped consistently.
 */
function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function substituteSampleTokens(
  template: string,
  sampleData: Record<string, string>,
): string {
  return String(template ?? '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_match, rawKey: string) => {
    const key = rawKey.toLowerCase();
    return sampleData[key] ?? '';
  });
}

export default function EmailTemplatesPage() {
  const [templates, setTemplates] = useState<CommunicationTemplateView[]>([]);
  const [variables, setVariables] = useState<CommunicationVariableDefinition[]>(FALLBACK_VARIABLES);
  const [sampleData, setSampleData] = useState<Record<string, string>>({});
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);

  const [selectedKey, setSelectedKey] = useState<CommunicationTriggerKey>('task_assigned');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState('');

  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/communications/templates', {
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load email templates.');
      }
      const list: CommunicationTemplateView[] = Array.isArray(data.templates) ? data.templates : [];
      setTemplates(list);
      if (Array.isArray(data.variables) && data.variables.length > 0) {
        setVariables(data.variables);
      }
      if (data.sampleData && typeof data.sampleData === 'object') {
        setSampleData(data.sampleData);
      }
      setLogoDataUrl(data.logoDataUrl ?? null);
      setError('');

      const active = list.find((t) => t.key === selectedKey) || list[0];
      if (active) {
        setSelectedKey(active.key);
        setDraftSubject(active.subject);
        setDraftBody(active.body);
      }
    } catch (err: any) {
      setError(err.message || 'Could not load email templates.');
    } finally {
      setLoading(false);
    }
  }, [selectedKey]);

  useEffect(() => {
    loadTemplates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.key === selectedKey) || null,
    [templates, selectedKey]
  );

  function selectTrigger(tpl: CommunicationTemplateView) {
    setSelectedKey(tpl.key);
    setDraftSubject(tpl.subject);
    setDraftBody(tpl.body);
  }

  const isDirty = useMemo(() => {
    if (!selectedTemplate) return false;
    return draftSubject !== selectedTemplate.subject || draftBody !== selectedTemplate.body;
  }, [selectedTemplate, draftSubject, draftBody]);

  function insertVariableAtCursor(token: string) {
    const textarea = bodyRef.current;
    if (!textarea) {
      setDraftBody((prev) => `${prev}${token}`);
      return;
    }
    const start = textarea.selectionStart ?? draftBody.length;
    const end = textarea.selectionEnd ?? draftBody.length;
    const nextValue = draftBody.slice(0, start) + token + draftBody.slice(end);
    setDraftBody(nextValue);

    requestAnimationFrame(() => {
      textarea.focus();
      const nextPos = start + token.length;
      textarea.setSelectionRange(nextPos, nextPos);
    });
  }

  async function handleSaveTemplate(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!selectedTemplate) return;
    if (!draftSubject.trim() || !draftBody.trim()) {
      toast.error('Both subject and body are required.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/communications/templates', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          triggerKey: selectedTemplate.key,
          subject: draftSubject,
          body: draftBody,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save template.');
      }
      if (Array.isArray(data.templates)) {
        setTemplates(data.templates);
      }
      toast.success(`Saved "${selectedTemplate.label}" template`);
    } catch (err: any) {
      toast.error(err.message || 'Could not save template.');
    } finally {
      setSaving(false);
    }
  }

  async function handleResetTemplate() {
    if (!selectedTemplate) return;
    setResetting(true);
    try {
      const res = await fetch('/api/communications/templates', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          action: 'reset',
          triggerKey: selectedTemplate.key,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reset template.');
      }
      if (Array.isArray(data.templates)) {
        setTemplates(data.templates);
      }
      if (data.template) {
        setDraftSubject(data.template.subject);
        setDraftBody(data.template.body);
      } else {
        setDraftSubject(selectedTemplate.defaultSubject);
        setDraftBody(selectedTemplate.defaultBody);
      }
      toast.success(`Reset "${selectedTemplate.label}" to default`);
    } catch (err: any) {
      toast.error(err.message || 'Could not reset template.');
    } finally {
      setResetting(false);
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file (PNG, JPG, WebP, SVG, or GIF).');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Logo image must be 2 MB or smaller.');
      return;
    }

    setUploadingLogo(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/communications/templates', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ logoDataUrl: dataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save organisation logo.');
      }
      setLogoDataUrl(data.logoDataUrl ?? dataUrl);
      toast.success('Organisation logo updated');
    } catch (err: any) {
      toast.error(err.message || 'Could not upload logo.');
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  }

  async function handleRemoveLogo() {
    setUploadingLogo(true);
    try {
      const res = await fetch('/api/communications/templates', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ logoDataUrl: null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to remove organisation logo.');
      }
      setLogoDataUrl(null);
      toast.success('Organisation logo removed');
    } catch (err: any) {
      toast.error(err.message || 'Could not remove logo.');
    } finally {
      setUploadingLogo(false);
    }
  }

  // Safe live preview: plain text substitution rendered as React text nodes (no raw HTML injection).
  // Also compute escaped HTML representation check so behaviour matches backend `escapeHtml`.
  const previewSubject = useMemo(
    () => substituteSampleTokens(draftSubject, sampleData),
    [draftSubject, sampleData]
  );

  const previewBodyText = useMemo(
    () => substituteSampleTokens(draftBody, sampleData),
    [draftBody, sampleData]
  );

  const previewBodyEscapedCheck = useMemo(() => {
    const escapedTemplate = escapeHtml(draftBody);
    return escapedTemplate.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_match, rawKey: string) => {
      const key = rawKey.toLowerCase();
      return escapeHtml(sampleData[key] ?? '');
    });
  }, [draftBody, sampleData]);

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <PageHeader
        icon={<LayoutTemplate className="h-6 w-6 text-primary" aria-hidden="true" />}
        title="Email Templates"
        description="Customise your organisation logo and the 10 automated programme email triggers with safe variable placeholders."
        actions={
          <>
            <Link href="/dashboard/communications/messages">
              <Button variant="bordered" size="sm" startContent={<MessageSquare className="h-4 w-4" aria-hidden="true" />}>
                Team Messages
              </Button>
            </Link>
            <Button
              variant="solid"
              size="sm"
              onClick={loadTemplates}
              startContent={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Organisation Logo card */}
      <section
        aria-label="Organisation logo"
        className="bg-theme-card border border-theme-border rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="h-16 w-32 rounded-xl border border-theme-border bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0 p-2">
            {logoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoDataUrl}
                alt="Uploaded organisation logo"
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-theme-text-secondary text-xs gap-1">
                <ImageIcon className="h-5 w-5" aria-hidden="true" />
                <span>Default logo</span>
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-theme-text-primary">Organisation Logo</h2>
            <p className="text-xs text-theme-text-secondary mt-0.5 max-w-xl">
              Shown at the top of programme emails. Upload a PNG, JPG, WebP, or SVG image (max 2 MB). When removed, the default RTBI logo is used.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
            onChange={handleLogoUpload}
            className="sr-only"
            id="org-logo-upload"
            aria-label="Upload organisation logo"
          />
          <Button
            type="button"
            variant="solid"
            color="primary"
            size="sm"
            isLoading={uploadingLogo}
            onClick={() => logoInputRef.current?.click()}
            startContent={<Upload className="h-4 w-4" aria-hidden="true" />}
          >
            {logoDataUrl ? 'Replace logo' : 'Upload logo'}
          </Button>
          {logoDataUrl && (
            <Button
              type="button"
              variant="bordered"
              color="danger"
              size="sm"
              disabled={uploadingLogo}
              onClick={handleRemoveLogo}
              startContent={<Trash2 className="h-4 w-4" aria-hidden="true" />}
            >
              Remove
            </Button>
          )}
        </div>
      </section>

      {/* Main 2-column area: 10 Triggers list + Editor/Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
        {/* Triggers list */}
        <aside
          aria-label="Email triggers"
          className="bg-theme-card border border-theme-border rounded-2xl overflow-hidden"
        >
          <div className="p-4 border-b border-theme-border">
            <h2 className="text-sm font-bold text-theme-text-primary">
              System Triggers ({templates.length || 10})
            </h2>
            <p className="text-xs text-theme-text-secondary mt-0.5">
              Select a trigger to edit its subject and message.
            </p>
          </div>

          <div className="divide-y divide-theme-border">
            {loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (
              templates.map((tpl) => {
                const active = tpl.key === selectedKey;
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => selectTrigger(tpl)}
                    aria-current={active ? 'true' : undefined}
                    className={`w-full text-left p-3.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                      active
                        ? 'bg-primary/10 border-l-4 border-l-primary'
                        : 'hover:bg-theme-border/20 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-theme-text-primary">
                        {tpl.label}
                      </span>
                      <Badge tone={tpl.isCustom ? 'brand' : 'neutral'}>
                        {tpl.isCustom ? 'Custom' : 'Default'}
                      </Badge>
                    </div>
                    <p className="text-xs text-theme-text-secondary mt-1 line-clamp-2">
                      {tpl.description}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Editor + Live preview */}
        <div className="space-y-5">
          <form
            onSubmit={handleSaveTemplate}
            className="bg-theme-card border border-theme-border rounded-2xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-theme-border pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-theme-text-primary">
                    {selectedTemplate?.label || 'Select a trigger'}
                  </h2>
                  {isDirty && <Badge tone="warning">Unsaved changes</Badge>}
                </div>
                {selectedTemplate?.description && (
                  <p className="text-xs text-theme-text-secondary mt-0.5">
                    {selectedTemplate.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="bordered"
                  size="sm"
                  isLoading={resetting}
                  disabled={!selectedTemplate || resetting || saving}
                  onClick={handleResetTemplate}
                  startContent={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
                >
                  Reset to default
                </Button>
                <Button
                  type="submit"
                  color="primary"
                  size="sm"
                  isLoading={saving}
                  disabled={!selectedTemplate || saving || resetting}
                  startContent={<Save className="h-4 w-4" aria-hidden="true" />}
                >
                  Save template
                </Button>
              </div>
            </div>

            <div>
              <label htmlFor="tpl-subject" className="block text-sm font-semibold text-theme-text-primary mb-1.5">
                Subject
              </label>
              <input
                id="tpl-subject"
                type="text"
                value={draftSubject}
                onChange={(e) => setDraftSubject(e.target.value)}
                placeholder="Email subject line..."
                className="w-full min-h-11 px-3.5 py-2 text-sm bg-theme-card border border-theme-border rounded-xl text-theme-text-primary placeholder:text-theme-text-secondary focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>

            {/* Variable pills */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-semibold text-theme-text-secondary flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Click a variable to insert at cursor position in the body
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Template variables">
                {variables.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    title={v.description}
                    onClick={() => insertVariableAtCursor(v.token)}
                    className="inline-flex items-center rounded-lg border border-theme-border bg-theme-border/15 hover:bg-primary/15 hover:border-primary/40 px-2.5 py-1 text-xs font-mono font-medium text-theme-text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {v.token}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="tpl-body" className="block text-sm font-semibold text-theme-text-primary mb-1.5">
                Body
              </label>
              <textarea
                ref={bodyRef}
                id="tpl-body"
                rows={10}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                placeholder="Write the email body..."
                className="w-full px-3.5 py-2.5 text-sm bg-theme-card border border-theme-border rounded-xl text-theme-text-primary placeholder:text-theme-text-secondary focus:outline-none focus:ring-2 focus:ring-primary/40 font-sans leading-relaxed resize-y"
              />
            </div>
          </form>

          {/* Live preview pane */}
          <section
            aria-label="Live email preview"
            className="bg-theme-card border border-theme-border rounded-2xl p-5 space-y-4"
            data-escaped-length={previewBodyEscapedCheck.length}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-bold text-theme-text-primary">
                  Live Preview (Sample Data)
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 text-xs text-theme-text-secondary">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                HTML-escaped wording (no raw HTML injection)
              </span>
            </div>

            <div className="rounded-xl border border-theme-border bg-slate-50 dark:bg-slate-900/60 p-4 sm:p-6">
              <div className="max-w-2xl mx-auto rounded-xl border border-theme-border bg-theme-card shadow-sm overflow-hidden">
                {/* Email header with logo */}
                <div className="px-6 py-4 border-b border-theme-border bg-white dark:bg-slate-950/60 flex items-center justify-between gap-3">
                  {logoDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoDataUrl}
                      alt="Organisation logo preview"
                      className="max-h-10 max-w-[180px] object-contain"
                    />
                  ) : (
                    <span className="text-sm font-bold text-theme-text-primary">
                      {sampleData.organisation_name || 'Ramaiah Technology Business Incubator Portal'}
                    </span>
                  )}
                  <Badge tone="info">{selectedTemplate?.label || 'Preview'}</Badge>
                </div>

                {/* Subject */}
                <div className="px-6 py-3 border-b border-theme-border bg-theme-border/10">
                  <p className="text-xs font-semibold uppercase tracking-wide text-theme-text-secondary">
                    Subject
                  </p>
                  <p className="text-sm font-bold text-theme-text-primary mt-0.5 break-words">
                    {previewSubject || '(No subject)'}
                  </p>
                </div>

                {/* Escaped body rendered safely as React text (never dangerouslySetInnerHTML) */}
                <div className="px-6 py-5 text-sm text-theme-text-primary whitespace-pre-wrap break-words leading-relaxed">
                  {previewBodyText || '(Empty body)'}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
