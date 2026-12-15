import { dispatchEmail, isEmailCategoryEnabled, wrapInMasterEmailTemplate } from './email-service';
import { readCollection, mutateCollection } from './server-db';
import { getAppBaseUrl } from './app-url';
import { renderCommunicationTemplate } from './communication-templates';

export interface TaskEmailRecipient {
  email: string;
  name: string;
}

/**
 * Resolves who should actually be emailed for a task, across every
 * assigneeType — not just 'individual'. A 'group' task carries assigneeIds
 * instead of a single assignee, so every member of the group is emailed.
 */
export function resolveTaskEmailRecipients(
  task: {
    assigneeType?: 'individual' | 'group';
    assignee?: string;
    assigneeId?: string;
    assigneeEmail?: string;
    assigneeIds?: string[];
    eventId?: string;
  },
  members: Array<{ id: string; name: string; email?: string; status?: string }>,
  _events?: Array<{ id: string }>
): TaskEmailRecipient[] {
  const activeMembers = members.filter(m => m.status !== 'Terminated' && m.email);
  const byId = new Map(activeMembers.map(m => [m.id, m]));

  if (task.assigneeType === 'group' && Array.isArray(task.assigneeIds) && task.assigneeIds.length > 0) {
    return task.assigneeIds
      .map(id => byId.get(id))
      .filter((m): m is typeof activeMembers[number] => Boolean(m))
      .map(m => ({ email: m.email!, name: m.name }));
  }


  // Individual, and the fallback for any legacy/unknown shape.
  let email = task.assigneeEmail;
  let name = task.assignee;
  if (!email && task.assigneeId) {
    const match = byId.get(task.assigneeId);
    if (match) {
      email = match.email;
      name = match.name;
    }
  } else if (!email && task.assignee) {
    const match = activeMembers.find(m => m.name.toLowerCase() === String(task.assignee).toLowerCase());
    if (match) {
      email = match.email;
      name = match.name;
    }
  }
  return email ? [{ email, name: name || 'Member' }] : [];
}

interface PendingTaskItem {
  id: string;
  title: string;
  event?: string;
  dueDate?: string;
  creatorName?: string;
  assigneeName: string;
  assignedAt: string;
}

interface RecipientQueue {
  timer: NodeJS.Timeout | null;
  items: PendingTaskItem[];
}

const DEBOUNCE_MS = 10 * 60 * 1000; // 10 minutes quiet period
const pendingQueues: Map<string, RecipientQueue> = new Map();

/**
 * Enqueue a task assignment for debounced email dispatch (10-minute quiet buffer).
 * If multiple tasks are assigned to the same student within 10 minutes, they are
 * aggregated into a single digest email rather than triggering multiple individual emails.
 */
export async function enqueueTaskEmailNotification(task: {
  id: string;
  title: string;
  event?: string;
  eventName?: string;
  dueDate?: string;
  creatorName?: string;
  assigneeEmail: string;
  assigneeName?: string;
}) {
  const email = (task.assigneeEmail || '').toLowerCase().trim();
  if (!email) return;

  const item: PendingTaskItem = {
    id: task.id,
    title: task.title,
    event: task.event || task.eventName || 'RTBI Operations',
    dueDate: task.dueDate || 'Flexible',
    creatorName: task.creatorName || 'Ramaiah Technology Business Incubator Portal',
    assigneeName: task.assigneeName || 'Member',
    assignedAt: new Date().toISOString(),
  };

  let queue = pendingQueues.get(email);
  if (!queue) {
    queue = { timer: null, items: [] };
    pendingQueues.set(email, queue);
  }

  // Clear existing timer to extend the 10-minute buffer window
  if (queue.timer) {
    clearTimeout(queue.timer);
  }

  // Deduplicate item by ID
  const existingIdx = queue.items.findIndex(i => i.id === item.id);
  if (existingIdx >= 0) {
    queue.items[existingIdx] = item;
  } else {
    queue.items.push(item);
  }

  // Set 10-minute debounce timer to flush digest
  queue.timer = setTimeout(() => {
    flushTaskEmailDigest(email).catch(err => {
      console.error(`[task-email-queue] Error flushing digest for ${email}:`, err);
    });
  }, DEBOUNCE_MS);
}

/**
 * Immediately flush and send any queued task email digest for the given email address.
 */
export async function flushTaskEmailDigest(recipientEmail: string) {
  const queue = pendingQueues.get(recipientEmail.toLowerCase());
  if (!queue || queue.items.length === 0) return;

  if (queue.timer) {
    clearTimeout(queue.timer);
    queue.timer = null;
  }

  const itemsToSend = [...queue.items];
  queue.items = [];
  pendingQueues.delete(recipientEmail.toLowerCase());

  const firstItem = itemsToSend[0];
  const assigneeName = firstItem?.assigneeName || 'Member';
  const taskCount = itemsToSend.length;
  const taskIds = itemsToSend.map(i => i.id).join(',');

  const baseUrl = getAppBaseUrl();
  const ackUrl = `${baseUrl}/dashboard/tasks?ack=${encodeURIComponent(taskIds)}&email=${encodeURIComponent(recipientEmail)}`;

  const taskSummaryTitle = taskCount === 1
    ? (firstItem?.title || 'New Task')
    : `${taskCount} New Tasks (${itemsToSend.map(i => i.title).join(', ')})`;

  const rendered = await renderCommunicationTemplate('task_assigned', {
    founder_name: assigneeName,
    programme_name: firstItem?.event || 'RTBI Operations',
    organisation_name: 'RTBI',
    task_title: taskSummaryTitle,
    deadline: firstItem?.dueDate || 'Flexible',
    link: ackUrl,
  });

  const subject = taskCount === 1
    ? rendered.subject
    : `Task Assignment Digest: ${taskCount} New Tasks Assigned`;

  // Build HTML list of tasks for multi-task digests
  const taskListHtml = itemsToSend
    .map(
      (item, idx) => `
      <div style="background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 12px; padding: 16px; margin-bottom: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <strong style="color: #EA7153; font-size: 15px;">#${idx + 1} ${escapeHtml(item.title)}</strong>
          <span style="font-size: 11px; background: rgba(234, 113, 83, 0.15); color: #EA7153; padding: 3px 8px; border-radius: 99px; border: 1px solid rgba(234, 113, 83, 0.3);">
            Due: ${escapeHtml(item.dueDate || 'Flexible')}
          </span>
        </div>
        <div style="font-size: 12px; color: #a1a1aa; line-height: 1.5;">
          <span>📌 <strong>Context:</strong> ${escapeHtml(item.event || 'RTBI Operations')}</span><br/>
          <span>👤 <strong>Assigned By:</strong> ${escapeHtml(item.creatorName || 'Ramaiah Technology Business Incubator Portal')}</span>
        </div>
      </div>
    `
    )
    .join('');

  const bodyText = taskCount === 1
    ? rendered.bodyText
    : `${rendered.bodyText}\n\nAssigned tasks:\n` +
      itemsToSend.map(i => `- ${i.title} (Context: ${i.event}, Due: ${i.dueDate})`).join('\n');

  const bodyHtml = wrapInMasterEmailTemplate({
    pageTitle: subject,
    badgeText: taskCount === 1 ? 'Task Assignment' : `ASSIGNMENT DIGEST (${taskCount} TASKS)`,
    badgeColor: '#EA7153',
    headerTitle: taskCount === 1 ? (firstItem?.title || 'Task Assignment') : 'Task Assignments',
    logoDataUrl: rendered.logoDataUrl,
    bodyContentHtml: taskCount === 1
      ? `
        ${rendered.bodyHtml}
        <div style="text-align: center; margin: 24px 0 12px;">
          <a href="${ackUrl}" target="_blank" style="display: inline-block; background: #EA7153; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 10px; font-weight: 600; font-size: 13px;">
            ✔ View & Acknowledge Task
          </a>
        </div>
      `
      : `
        ${rendered.bodyHtml}
        <div style="margin: 20px 0 24px;">
          ${taskListHtml}
        </div>
        <div style="text-align: center; margin: 24px 0 12px;">
          <a href="${ackUrl}" target="_blank" style="display: inline-block; background: #EA7153; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 12px; font-weight: 600; font-size: 14px;">
            ✔ View & Acknowledge Tasks
          </a>
        </div>
      `,
  });

  await dispatchEmail({
    to: recipientEmail,
    subject,
    bodyText,
    bodyHtml,
    category: 'TASK_ASSIGNMENT',
    immediate: true,
  });

  // Mark task records in DB with emailNotifiedAt timestamp
  try {
    await mutateCollection('tasks', (current: any[]) => {
      const idSet = new Set(itemsToSend.map(i => i.id));
      return current.map(t => {
        if (idSet.has(t.id)) {
          return {
            ...t,
            emailNotifiedAt: new Date().toISOString(),
          };
        }
        return t;
      });
    });
  } catch (err) {
    console.error('[task-email-queue] Failed to mark emailNotifiedAt in tasks collection:', err);
  }
}

function escapeHtml(str: string): string {
  return (str || '').replace(/[&<>"']/g, match => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#CC3D19;',
    };
    return map[match] || match;
  });
}

export function getPendingTaskQueues() {
  const result: { email: string; assigneeName: string; taskCount: number; tasks: PendingTaskItem[] }[] = [];
  pendingQueues.forEach((queue, email) => {
    if (queue.items.length > 0) {
      result.push({
        email,
        assigneeName: queue.items[0]?.assigneeName || 'Member',
        taskCount: queue.items.length,
        tasks: queue.items,
      });
    }
  });
  return result;
}

export function cancelTaskEmailQueue(recipientEmail: string): boolean {
  const key = recipientEmail.toLowerCase();
  const queue = pendingQueues.get(key);
  if (queue) {
    if (queue.timer) clearTimeout(queue.timer);
    pendingQueues.delete(key);
    return true;
  }
  return false;
}

export function cancelAllTaskEmailQueues(): number {
  let count = 0;
  pendingQueues.forEach(queue => {
    if (queue.timer) clearTimeout(queue.timer);
    count++;
  });
  pendingQueues.clear();
  return count;
}

/**
 * Sends a 24-hour deadline reminder email for a task using `deadline_reminder`.
 */
export async function sendTaskDeadlineReminderEmail(params: {
  to: string;
  assigneeName: string;
  taskTitle: string;
  dueDate: string;
  programmeName?: string;
  link?: string;
}) {
  const baseUrl = getAppBaseUrl();
  const rendered = await renderCommunicationTemplate('deadline_reminder', {
    founder_name: params.assigneeName,
    programme_name: params.programmeName || 'RTBI Operations',
    organisation_name: 'RTBI',
    task_title: params.taskTitle,
    deadline: params.dueDate,
    link: params.link || `${baseUrl}/dashboard/tasks`,
  });
  const bodyHtml = wrapInMasterEmailTemplate({
    pageTitle: rendered.subject,
    headerTitle: params.taskTitle,
    headerSubtitle: `Due ${params.dueDate}`,
    badgeText: 'Deadline Reminder',
    badgeColor: '#d97706',
    logoDataUrl: rendered.logoDataUrl,
    bodyContentHtml: rendered.bodyHtml,
  });
  return dispatchEmail({
    to: params.to,
    subject: rendered.subject,
    bodyText: rendered.bodyText,
    bodyHtml,
    category: 'TASK_DEADLINE_REMINDER',
  });
}

/**
 * Checks for tasks due within the next 24 hours (not yet Completed and not yet reminded)
 * and sends `deadline_reminder` emails to all resolved assignees.
 */
export async function checkAndSend24hDeadlineReminders(): Promise<{ checked: number; sent: number }> {
  if (!(await isEmailCategoryEnabled('TASK_DEADLINE_REMINDER'))) return { checked: 0, sent: 0 };

  const tasks = await readCollection<any>('tasks');
  const nowMs = Date.now();
  const in24hMs = nowMs + 24 * 60 * 60 * 1000;
  const todayStr = new Date(nowMs).toISOString().slice(0, 10);
  const tomorrowStr = new Date(in24hMs).toISOString().slice(0, 10);

  const candidates = (tasks || []).filter((t: any) => {
    if (!t?.dueDate || t.status === 'Completed' || t.deadlineReminderSentAt) return false;
    const rawDue = String(t.dueDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDue)) {
      return rawDue === todayStr || rawDue === tomorrowStr;
    }
    const dueMs = new Date(rawDue).getTime();
    return Number.isFinite(dueMs) && dueMs >= nowMs && dueMs <= in24hMs;
  });

  if (candidates.length === 0) {
    return { checked: (tasks || []).length, sent: 0 };
  }

  const [members, events] = await Promise.all([
    readCollection<any>('members'),
    readCollection<any>('events'),
  ]);

  let sentCount = 0;
  const remindedTaskIds = new Set<string>();

  for (const task of candidates) {
    const recipients = resolveTaskEmailRecipients(task, members, events);
    if (recipients.length === 0) continue;

    let anySent = false;
    for (const recipient of recipients) {
      const log = await sendTaskDeadlineReminderEmail({
        to: recipient.email,
        assigneeName: recipient.name,
        taskTitle: task.title,
        dueDate: task.dueDate,
        programmeName: task.event || 'RTBI Operations',
      });
      if (log.status === 'SENT' || log.status === 'BUFFERED') anySent = true;
    }

    if (anySent) {
      sentCount++;
      remindedTaskIds.add(task.id);
    }
  }

  if (remindedTaskIds.size > 0) {
    await mutateCollection<any>('tasks', (current) =>
      (current || []).map((t: any) =>
        remindedTaskIds.has(t.id) ? { ...t, deadlineReminderSentAt: new Date().toISOString() } : t
      )
    );
  }

  return { checked: (tasks || []).length, sent: sentCount };
}

/**
 * Sends a task-reviewed notification email using the customizable `task_reviewed` template.
 */
export async function sendTaskReviewedEmail(params: {
  to: string;
  assigneeName: string;
  taskTitle: string;
  status: string;
  nextStep?: string;
  programmeName?: string;
  link?: string;
}) {
  const baseUrl = getAppBaseUrl();
  const rendered = await renderCommunicationTemplate('task_reviewed', {
    founder_name: params.assigneeName,
    programme_name: params.programmeName || 'RTBI Operations',
    organisation_name: 'RTBI',
    task_title: params.taskTitle,
    status: params.status || 'Reviewed',
    next_step: params.nextStep || 'Review feedback in the portal.',
    link: params.link || `${baseUrl}/dashboard/tasks`,
  });
  const bodyHtml = wrapInMasterEmailTemplate({
    pageTitle: rendered.subject,
    headerTitle: params.taskTitle,
    headerSubtitle: `Status: ${params.status || 'Reviewed'}`,
    badgeText: 'Task Reviewed',
    badgeColor: '#CC3D19',
    logoDataUrl: rendered.logoDataUrl,
    bodyContentHtml: rendered.bodyHtml,
  });
  return dispatchEmail({
    to: params.to,
    subject: rendered.subject,
    bodyText: rendered.bodyText,
    bodyHtml,
    category: 'TASK_ASSIGNMENT',
    immediate: true,
  });
}
