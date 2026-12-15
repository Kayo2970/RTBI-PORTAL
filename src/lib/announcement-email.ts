import { readCollection, mutateCollection } from './server-db';
import { dispatchEmail, wrapInMasterEmailTemplate } from './email-service';
import { resolveAnnouncementRecipients } from './announcement-scope';
import { renderCommunicationTemplate } from './communication-templates';
import { getAppBaseUrl } from './app-url';
import type { Member, EventItem } from './local-data';

/**
 * Dispatches announcement notification emails ONLY if the announcement's status
 * is 'Approved' (e.g. after Centre Head approval). Sets `emailSent: true` on success
 * so emails are never duplicated on subsequent edits.
 */
export async function dispatchAnnouncementEmails(announcement: any): Promise<boolean> {
  if (!announcement || announcement.status !== 'Approved' || announcement.emailSent) {
    return false;
  }

  try {
    const [members, events] = await Promise.all([
      readCollection<Member>('members'),
      readCollection<EventItem>('events'),
    ]);

    const authorName = announcement.authorName || 'RTBI Admin';
    const recipients = resolveAnnouncementRecipients(announcement.scope, members, events)
      .filter((m) => !!m.email);

    if (recipients.length === 0) {
      return false;
    }

    const baseUrl = getAppBaseUrl();
    const link = `${baseUrl}/dashboard/announcements`;

    await Promise.all(
      recipients.map(async (member) => {
        const rendered = await renderCommunicationTemplate('announcement', {
          founder_name: member.name,
          announcement_title: announcement.title || 'Announcement',
          round_note: announcement.content || '',
          organisation_name: 'RTBI',
          programme_name: 'RTBI Operations',
          link,
        });
        const bodyHtml = wrapInMasterEmailTemplate({
          pageTitle: rendered.subject,
          headerTitle: announcement.title || rendered.subject,
          headerSubtitle: `Published by ${authorName}`,
          badgeText: 'Official Announcement',
          badgeColor: '#CC3D19',
          logoDataUrl: rendered.logoDataUrl,
          bodyContentHtml: rendered.bodyHtml,
        });
        return dispatchEmail({
          to: member.email,
          subject: rendered.subject,
          bodyText: rendered.bodyText,
          bodyHtml,
          category: 'ANNOUNCEMENT',
        });
      })
    );

    // Mark emailSent: true in DB so duplicate emails are never sent
    await mutateCollection('announcements', (current) => {
      return (current || []).map((a: any) =>
        a.id === announcement.id ? { ...a, emailSent: true } : a
      );
    });

    return true;
  } catch (emailErr) {
    console.error('[dispatchAnnouncementEmails] Failed to dispatch announcement emails:', emailErr);
    return false;
  }
}
