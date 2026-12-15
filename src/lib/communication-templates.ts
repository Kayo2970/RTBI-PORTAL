import { mutateCollection, readCollection } from './server-db';
import { deleteStoredFilesForRecord, parseDataUrl, readStoredFile, saveBase64File } from './file-storage';

export type CommunicationTriggerKey =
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

export type CommunicationVariableKey =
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

export interface CommunicationVariableDefinition {
  key: CommunicationVariableKey;
  token: string;
  label: string;
  description: string;
}

export const COMMUNICATION_VARIABLES: CommunicationVariableDefinition[] = [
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

export interface CommunicationTriggerDefinition {
  key: CommunicationTriggerKey;
  label: string;
  description: string;
  defaultSubject: string;
  defaultBody: string;
}

export const COMMUNICATION_TRIGGERS: CommunicationTriggerDefinition[] = [
  {
    key: 'task_assigned',
    label: 'Task assigned',
    description: 'Sent when a new task is assigned to a founder or team member.',
    defaultSubject: 'Task assigned: {{task_title}}',
    defaultBody:
      'Hello {{founder_name}},\n\n' +
      'A new task has been assigned to you on {{organisation_name}}:\n\n' +
      'Task: {{task_title}}\n' +
      'Due: {{deadline}}\n\n' +
      'Open your task in the portal:\n{{link}}\n\n' +
      'Regards,\n{{organisation_name}}',
  },
  {
    key: 'deadline_reminder',
    label: 'Deadline reminder',
    description: 'Sent when a task deadline is within 24 hours.',
    defaultSubject: 'Deadline reminder: {{task_title}} due {{deadline}}',
    defaultBody:
      'Hello {{founder_name}},\n\n' +
      'This is a reminder that your task "{{task_title}}" is due within 24 hours ({{deadline}}).\n\n' +
      'Please review and submit your update here:\n{{link}}\n\n' +
      'Regards,\n{{organisation_name}}',
  },
  {
    key: 'task_reviewed',
    label: 'Task reviewed',
    description: 'Sent when a submitted task has been reviewed by the team.',
    defaultSubject: 'Task reviewed: {{task_title}} ({{status}})',
    defaultBody:
      'Hello {{founder_name}},\n\n' +
      'Your task "{{task_title}}" has been reviewed.\n' +
      'Status: {{status}}\n' +
      'Next step: {{next_step}}\n\n' +
      'View details in the portal:\n{{link}}\n\n' +
      'Regards,\n{{organisation_name}}',
  },
  {
    key: 'application_received',
    label: 'Application received',
    description: 'Sent immediately when an incubation application is submitted.',
    defaultSubject: 'Application received — {{programme_name}}',
    defaultBody:
      'Hello {{founder_name}},\n\n' +
      'Thank you for applying to {{programme_name}} at {{organisation_name}}.\n\n' +
      'Your application has been received and is currently marked as: {{status}}.\n' +
      'Next step: {{next_step}}\n\n' +
      'Reference link: {{link}}\n\n' +
      'Regards,\n{{organisation_name}}',
  },
  {
    key: 'application_status',
    label: 'Application status',
    description: 'Fires on any application status change.',
    defaultSubject: 'Application status update: {{status}}',
    defaultBody:
      'Hello {{founder_name}},\n\n' +
      'Your application status for {{programme_name}} has been updated to: {{status}}.\n\n' +
      'Notes: {{round_note}}\n' +
      'Next step: {{next_step}}\n\n' +
      'View details: {{link}}\n\n' +
      'Regards,\n{{organisation_name}}',
  },
  {
    key: 'selection_round_started',
    label: 'Selection round started',
    description: 'Sent when an applicant moves into a selection / evaluation round.',
    defaultSubject: 'Selection round started: {{round_title}}',
    defaultBody:
      'Hello {{founder_name}},\n\n' +
      'Your application for {{programme_name}} has entered the {{round_title}} stage.\n\n' +
      'Notes: {{round_note}}\n' +
      'Next step: {{next_step}}\n\n' +
      'Portal link: {{link}}\n\n' +
      'Regards,\n{{organisation_name}}',
  },
  {
    key: 'selection_round_completed',
    label: 'Selection round completed',
    description: 'Sent when a selection round is completed or an interview/meeting is scheduled (includes meeting time and join link).',
    defaultSubject: '{{round_title}} update — {{programme_name}}',
    defaultBody:
      'Hello {{founder_name}},\n\n' +
      'The {{round_title}} stage for {{programme_name}} has an update.\n\n' +
      'Meeting time: {{meeting_time}}\n' +
      'Join link: {{meeting_link}}\n' +
      'Notes: {{round_note}}\n' +
      'Next step: {{next_step}}\n\n' +
      'Regards,\n{{organisation_name}}',
  },
  {
    key: 'selection_enrolled',
    label: 'Selection',
    description: 'Sent when an applicant is selected and enrolled into the incubator.',
    defaultSubject: 'Welcome to {{programme_name}} — Selected & Enrolled',
    defaultBody:
      'Hello {{founder_name}},\n\n' +
      'Congratulations! Your startup has been selected and enrolled in {{programme_name}} at {{organisation_name}}.\n\n' +
      'Status: {{status}}\n' +
      'Next step: {{next_step}}\n\n' +
      'Access your onboarding portal:\n{{link}}\n\n' +
      'Regards,\n{{organisation_name}}',
  },
  {
    key: 'founder_invite',
    label: 'Founder invite',
    description: 'Sent when a founder account is created and invited to activate portal access.',
    defaultSubject: 'Founder invite: Activate your {{organisation_name}} account',
    defaultBody:
      'Hello {{founder_name}},\n\n' +
      'You have been invited to join {{programme_name}} on {{organisation_name}}.\n\n' +
      'Set up your password and activate your account here:\n{{link}}\n\n' +
      'Regards,\n{{organisation_name}}',
  },
  {
    key: 'announcement',
    label: 'Announcement',
    description: 'Sent when a portal announcement is broadcast to founders or members.',
    defaultSubject: '{{announcement_title}}',
    defaultBody:
      'Hello {{founder_name}},\n\n' +
      '{{announcement_title}}\n\n' +
      '{{round_note}}\n\n' +
      'Read more in the portal:\n{{link}}\n\n' +
      'Regards,\n{{organisation_name}}',
  },
];

export const COMMUNICATION_SAMPLE_DATA: Record<CommunicationVariableKey, string> = {
  founder_name: 'Aarav Nair',
  programme_name: 'RTBI Incubation Cohort 2026',
  organisation_name: 'Ramaiah Technology Business Incubator',
  task_title: 'Submit Q2 Milestone & Runway Update',
  link: 'https://portal.rtbi.in/dashboard/tasks',
  status: 'Evaluation',
  announcement_title: 'Founder Demo Day — Schedule & Pitch Deck Guidelines',
  round_title: 'Technical & Jury Evaluation',
  next_step: 'Join the jury pitch call and keep your 8-slide deck ready.',
  round_note: 'Panel appreciated the clinical pilot traction and IP filing status.',
  deadline: 'Tomorrow, 5:00 PM IST',
  meeting_time: 'Friday, 20 Dec 2026 at 11:00 AM IST',
  meeting_link: 'https://meet.google.com/rtbi-jury-pitch',
};

export interface StoredEmailTemplate {
  id: CommunicationTriggerKey;
  subject: string;
  body: string;
  updatedAt: string;
  updatedBy: string;
}

export interface StoredEmailBranding {
  id: 'default';
  storageKey?: string;
  url?: string;
  mime?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CommunicationTemplateView {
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

export interface RenderedCommunicationTemplate {
  subject: string;
  bodyHtml: string;
  bodyText: string;
  logoDataUrl: string | null;
}

const TRIGGER_MAP = new Map<CommunicationTriggerKey, CommunicationTriggerDefinition>(
  COMMUNICATION_TRIGGERS.map((t) => [t.key, t])
);

export function isValidTriggerKey(key: string): key is CommunicationTriggerKey {
  return TRIGGER_MAP.has(key as CommunicationTriggerKey);
}

/**
 * Escapes HTML special characters so user-authored template wording and
 * dynamic variable values can never inject raw HTML or scripts.
 */
export function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function substituteTokens(
  template: string,
  vars: Partial<Record<CommunicationVariableKey, string>>,
  escapeValues: boolean
): string {
  return template.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_match, rawKey: string) => {
    const key = rawKey.toLowerCase() as CommunicationVariableKey;
    const rawVal = vars[key] ?? '';
    return escapeValues ? escapeHtml(rawVal) : String(rawVal);
  });
}

function buildSafeVars(vars: Partial<Record<CommunicationVariableKey, string>>): Record<CommunicationVariableKey, string> {
  return {
    founder_name: vars.founder_name ?? 'Founder',
    programme_name: vars.programme_name ?? 'RTBI Incubation Programme',
    organisation_name: vars.organisation_name ?? 'Ramaiah Technology Business Incubator Portal',
    task_title: vars.task_title ?? '',
    link: vars.link ?? '',
    status: vars.status ?? '',
    announcement_title: vars.announcement_title ?? '',
    round_title: vars.round_title ?? '',
    next_step: vars.next_step ?? '',
    round_note: vars.round_note ?? '',
    deadline: vars.deadline ?? '',
    meeting_time: vars.meeting_time ?? '',
    meeting_link: vars.meeting_link ?? '',
  };
}

export async function getCommunicationLogo(): Promise<{
  logoDataUrl: string | null;
  logoUrl: string | null;
  updatedAt?: string;
  updatedBy?: string;
}> {
  try {
    const rows = await readCollection<StoredEmailBranding>('emailBranding');
    const branding = rows?.find((r) => r.id === 'default') || rows?.[0];
    if (!branding?.storageKey) {
      return { logoDataUrl: null, logoUrl: null };
    }
    const buf = await readStoredFile(branding.storageKey);
    if (!buf) {
      return { logoDataUrl: null, logoUrl: branding.url || null, updatedAt: branding.updatedAt, updatedBy: branding.updatedBy };
    }
    const mime = branding.mime || 'image/png';
    return {
      logoDataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      logoUrl: branding.url || `/api/files/${branding.storageKey}`,
      updatedAt: branding.updatedAt,
      updatedBy: branding.updatedBy,
    };
  } catch (err) {
    console.error('[communication-templates] Failed to read branding logo:', err);
    return { logoDataUrl: null, logoUrl: null };
  }
}

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

export async function saveCommunicationLogo(
  logoDataUrl: string | null,
  actorName = 'Staff'
): Promise<{ logoDataUrl: string | null; logoUrl: string | null; updatedAt?: string; updatedBy?: string }> {
  if (!logoDataUrl) {
    await deleteStoredFilesForRecord('branding', 'default').catch(() => {});
    await mutateCollection<StoredEmailBranding>('emailBranding', () => []);
    return { logoDataUrl: null, logoUrl: null };
  }

  const { mime, buffer } = parseDataUrl(logoDataUrl);
  const ext = ALLOWED_IMAGE_MIMES[mime.toLowerCase()];
  if (!ext || buffer.length === 0) {
    throw new Error('Please upload a valid PNG, JPG, WebP, GIF, or SVG image.');
  }
  if (buffer.length > 2 * 1024 * 1024) {
    throw new Error('Organisation logo must be 2 MB or smaller.');
  }

  await deleteStoredFilesForRecord('branding', 'default').catch(() => {});
  const stored = await saveBase64File('branding', 'default', 0, `logo.${ext}`, logoDataUrl);
  const now = new Date().toISOString();
  const record: StoredEmailBranding = {
    id: 'default',
    storageKey: stored.storageKey,
    url: stored.url,
    mime,
    updatedAt: now,
    updatedBy: actorName,
  };
  await mutateCollection<StoredEmailBranding>('emailBranding', () => [record]);

  return {
    logoDataUrl: `data:${mime};base64,${buffer.toString('base64')}`,
    logoUrl: stored.url,
    updatedAt: now,
    updatedBy: actorName,
  };
}

export async function getCommunicationTemplates(): Promise<CommunicationTemplateView[]> {
  const stored = await readCollection<StoredEmailTemplate>('emailTemplates');
  const storedMap = new Map((stored || []).map((t) => [t.id, t]));

  return COMMUNICATION_TRIGGERS.map((def) => {
    const custom = storedMap.get(def.key);
    return {
      key: def.key,
      label: def.label,
      description: def.description,
      subject: custom?.subject ?? def.defaultSubject,
      body: custom?.body ?? def.defaultBody,
      defaultSubject: def.defaultSubject,
      defaultBody: def.defaultBody,
      isCustom: Boolean(custom),
      updatedAt: custom?.updatedAt,
      updatedBy: custom?.updatedBy,
    };
  });
}

export async function saveCommunicationTemplate(
  triggerKey: CommunicationTriggerKey,
  subject: string,
  body: string,
  actorName = 'Staff'
): Promise<CommunicationTemplateView> {
  const def = TRIGGER_MAP.get(triggerKey);
  if (!def) {
    throw new Error(`Unknown communication trigger: ${triggerKey}`);
  }
  const cleanSubject = String(subject ?? '').trim();
  const cleanBody = String(body ?? '').trim();
  if (!cleanSubject) throw new Error('Template subject cannot be empty.');
  if (!cleanBody) throw new Error('Template body cannot be empty.');

  const now = new Date().toISOString();
  const record: StoredEmailTemplate = {
    id: triggerKey,
    subject: cleanSubject,
    body: cleanBody,
    updatedAt: now,
    updatedBy: actorName,
  };

  await mutateCollection<StoredEmailTemplate>('emailTemplates', (current) => [
    ...(current || []).filter((t) => t.id !== triggerKey),
    record,
  ]);

  return {
    key: def.key,
    label: def.label,
    description: def.description,
    subject: cleanSubject,
    body: cleanBody,
    defaultSubject: def.defaultSubject,
    defaultBody: def.defaultBody,
    isCustom: true,
    updatedAt: now,
    updatedBy: actorName,
  };
}

export async function resetCommunicationTemplate(
  triggerKey: CommunicationTriggerKey
): Promise<CommunicationTemplateView> {
  const def = TRIGGER_MAP.get(triggerKey);
  if (!def) {
    throw new Error(`Unknown communication trigger: ${triggerKey}`);
  }

  await mutateCollection<StoredEmailTemplate>('emailTemplates', (current) =>
    (current || []).filter((t) => t.id !== triggerKey)
  );

  return {
    key: def.key,
    label: def.label,
    description: def.description,
    subject: def.defaultSubject,
    body: def.defaultBody,
    defaultSubject: def.defaultSubject,
    defaultBody: def.defaultBody,
    isCustom: false,
  };
}

/**
 * Renders a communication template with HTML-escaped user wording and
 * variable values (newlines converted to <br/> in HTML body, plain text
 * for subject and bodyText).
 */
export async function renderCommunicationTemplate(
  triggerKey: CommunicationTriggerKey,
  vars: Partial<Record<CommunicationVariableKey, string>>,
  override?: { subject?: string; body?: string; logoDataUrl?: string | null }
): Promise<RenderedCommunicationTemplate> {
  const def = TRIGGER_MAP.get(triggerKey);
  if (!def) {
    throw new Error(`Unknown communication trigger: ${triggerKey}`);
  }

  let subjectTemplate = override?.subject;
  let bodyTemplate = override?.body;

  if (subjectTemplate === undefined || bodyTemplate === undefined) {
    const stored = await readCollection<StoredEmailTemplate>('emailTemplates');
    const custom = (stored || []).find((t) => t.id === triggerKey);
    if (subjectTemplate === undefined) subjectTemplate = custom?.subject ?? def.defaultSubject;
    if (bodyTemplate === undefined) bodyTemplate = custom?.body ?? def.defaultBody;
  }

  let logoDataUrl: string | null;
  if (override && 'logoDataUrl' in override) {
    logoDataUrl = override.logoDataUrl ?? null;
  } else {
    const branding = await getCommunicationLogo();
    logoDataUrl = branding.logoDataUrl;
  }

  const safeVars = buildSafeVars(vars);
  const subject = substituteTokens(subjectTemplate, safeVars, false).replace(/[\r\n]+/g, ' ').trim();
  const bodyText = substituteTokens(bodyTemplate, safeVars, false);

  // Escape user wording FIRST, then substitute HTML-escaped variable values, then convert newlines to <br/>
  const escapedTemplate = escapeHtml(bodyTemplate);
  const substitutedHtml = substituteTokens(escapedTemplate, safeVars, true).replace(/\r?\n/g, '<br/>');
  const bodyHtml = `<div style="font-size: 14px; line-height: 1.65; color: #422C5C;">${substitutedHtml}</div>`;

  return {
    subject,
    bodyHtml,
    bodyText,
    logoDataUrl,
  };
}

