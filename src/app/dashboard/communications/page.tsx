import { redirect } from 'next/navigation';

/**
 * Default entry point for /dashboard/communications — redirects to Team Messages.
 */
export default function CommunicationsIndexPage() {
  redirect('/dashboard/communications/messages');
}
