import type React from 'react';
import {
  LayoutDashboard, Calendar, CheckSquare, Star, Receipt, DoorOpen, Boxes, FileText, BarChart3,
  Megaphone, Settings, FileCheck2, IdCard, Ticket, Lightbulb, Rocket, Palette, Send, Mail,
  Contact, Wallet, ShieldCheck, Users, Sparkles, MessageSquare, LayoutTemplate, ClipboardCheck,
  Gauge, BookOpen,
} from 'lucide-react';
import { canAccessEventPassesModule, canAccessGroupPolicies } from '@/lib/permissions';

export interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Extra path prefixes that should also highlight this item. */
  matchPrefixes?: string[];
  /** Contextual sub-pages shown in the BranchedMenu and horizontal sub-navigation bar. */
  children?: NavItem[];
  /** Hide the shell's horizontal sub-nav bar (e.g. Incubation, which renders its own stage bar). */
  hideSubNav?: boolean;
  superUserOnly?: boolean;
  eventPassesOnly?: boolean;
  staffOnly?: boolean; // tiers 1–3 (Super User, CEO, Employee)
  groupPoliciesOnly?: boolean;
  /** Extra words the command palette matches on. */
  keywords?: string;
  /** Where external reviewers (who can reach only part of the area) are sent instead of `href`. */
  externalHref?: string;
}

export interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
}

/**
 * Two compact groups containing 7 top-level pillars (Miller's Law); module sub-pages live in the
 * contextual sub-navigation bar above the page content and in the Cmd/Ctrl+K command palette.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'core',
    title: 'Core',
    items: [
      {
        name: 'Home',
        href: '/dashboard/home',
        icon: LayoutDashboard,
        keywords: 'home overview dashboard',
      },
      {
        name: 'Work',
        href: '/dashboard/tasks',
        icon: CheckSquare,
        keywords: 'todo assignments calendar schedule events programme approvals inbox decisions proposals',
        children: [
          { name: 'Tasks', href: '/dashboard/tasks', icon: CheckSquare, keywords: 'todo assignments' },
          { name: 'Calendar', href: '/dashboard/calendar', icon: Calendar, keywords: 'schedule' },
          { name: 'Events', href: '/dashboard/events', icon: Calendar, keywords: 'programme' },
          { name: 'Approvals', href: '/dashboard/approvals', icon: FileCheck2, keywords: 'inbox decisions' },
          { name: 'Proposals', href: '/dashboard/proposals', icon: Lightbulb },
        ],
      },
      {
        name: 'Incubation',
        href: '/dashboard/incubation/overview',
        icon: Rocket,
        matchPrefixes: ['/dashboard/incubation'],
        externalHref: '/dashboard/incubation/applications',
        hideSubNav: true,
        keywords: 'startups applications onboarding registers kpi reviews cohorts mentors graduation',
        children: [
          { name: 'Overview', href: '/dashboard/incubation/overview', icon: BarChart3, staffOnly: true, keywords: 'funnel attention' },
          { name: 'Applications', href: '/dashboard/incubation/applications', icon: ClipboardCheck, staffOnly: true, keywords: 'intake screening scorecard' },
          { name: 'Onboarding', href: '/dashboard/incubation/onboarding', icon: BookOpen, staffOnly: true, keywords: 'activation checklist' },
          { name: 'Startups', href: '/dashboard/incubation', icon: Rocket, keywords: 'registry portfolio' },
          { name: 'Reports', href: '/dashboard/incubation/reports', icon: FileText, staffOnly: true, keywords: 'reports export' },
          { name: 'KPIs', href: '/dashboard/incubation/kpi', icon: Gauge, staffOnly: true, keywords: 'annexure targets' },
          { name: 'Settings', href: '/dashboard/incubation/settings', icon: Settings, staffOnly: true, keywords: 'scorecard weights timers fees' },
        ],
      },
    ],
  },
  {
    id: 'modules',
    title: 'Operations & Admin',
    items: [
      {
        name: 'Communications',
        href: '/dashboard/communications/messages',
        icon: MessageSquare,
        keywords: 'team chat messages mail broadcaster email management',
        children: [
          { name: 'Team Chat', href: '/dashboard/communications/messages', icon: MessageSquare, keywords: 'chat founders inbox replies threads messages' },
          { name: 'Email Management', href: '/dashboard/email', icon: Mail, superUserOnly: true, keywords: 'mail inbox' },
          { name: 'Mail Broadcaster', href: '/dashboard/broadcaster', icon: Send, superUserOnly: true, keywords: 'broadcast newsletter' },
        ],
      },
      {
        name: 'Finance & Ops',
        href: '/dashboard/finance',
        icon: Wallet,
        keywords: 'budget money expenses bills income idn invoices billing payments bookings rooms inventory',
        children: [
          { name: 'Finance', href: '/dashboard/finance', icon: Wallet, keywords: 'budget money expenses bills income idn' },
          { name: 'Invoices', href: '/dashboard/invoices', icon: Receipt, keywords: 'billing payments' },
          { name: 'Bookings', href: '/dashboard/bookings', icon: DoorOpen, keywords: 'rooms' },
          { name: 'Inventory', href: '/dashboard/inventory', icon: Boxes, staffOnly: true },
        ],
      },
      {
        name: 'Directory',
        href: '/dashboard/directory',
        icon: Contact,
        matchPrefixes: ['/dashboard/directory', '/dashboard/guest-directory'],
        keywords: 'directory leads founders employees guests mentors contacts people members',
        children: [
          { name: 'All Directory', href: '/dashboard/directory', icon: Users, keywords: 'all unified inclusive overview contacts' },
          { name: 'Leads', href: '/dashboard/directory/leads', icon: Sparkles, staffOnly: true, keywords: 'prospects applicants pipeline crm' },
          { name: 'Founders', href: '/dashboard/directory/founders', icon: Rocket, keywords: 'startups entrepreneurs' },
          { name: 'Employees', href: '/dashboard/directory/employees', icon: ShieldCheck, staffOnly: true, keywords: 'staff team members' },
          { name: 'Guests', href: '/dashboard/directory/guests', icon: Contact, keywords: 'visitors cards contacts' },
          { name: 'Mentors', href: '/dashboard/directory/mentors', icon: BookOpen, staffOnly: true, keywords: 'advisors coaches' },
        ],
      },
      {
        name: 'Tools',
        href: '/dashboard/ratings',
        icon: Star,
        keywords: 'ratings scorecards feedback event passes design portal visiting card public forums forms surveys',
        children: [
          { name: 'Ratings', href: '/dashboard/ratings', icon: Star, keywords: 'scorecards feedback' },
          { name: 'Event Passes', href: '/dashboard/event-passes', icon: Ticket, eventPassesOnly: true },
          { name: 'Design Portal', href: '/dashboard/designs', icon: Palette },
          { name: 'Visiting Card', href: '/dashboard/visiting-card', icon: IdCard },
          { name: 'Public Forums', href: '/dashboard/forms', icon: FileText, keywords: 'forms surveys' },
        ],
      },
      {
        name: 'Admin & Settings',
        href: '/dashboard/settings',
        icon: Settings,
        keywords: 'settings profile preferences users members accounts people group policies permissions access email templates announcements',
        children: [
          { name: 'Settings', href: '/dashboard/settings', icon: Settings, keywords: 'profile preferences' },
          { name: 'Users', href: '/dashboard/users', icon: Users, superUserOnly: true, keywords: 'members accounts people' },
          { name: 'Group Policies', href: '/dashboard/policies', icon: ShieldCheck, groupPoliciesOnly: true, keywords: 'permissions access' },
          { name: 'Email Templates', href: '/dashboard/communications/templates', icon: LayoutTemplate, staffOnly: true, keywords: 'triggers branding logo notifications' },
          { name: 'Announcements', href: '/dashboard/announcements', icon: Megaphone, staffOnly: true, keywords: 'news notices' },
        ],
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Deep links the command palette can jump to that are not sidebar items (incubation stages and registers). */
export interface DeepLink { name: string; parent: string; href: string; keywords?: string; staffOnly?: boolean; managerOnly?: boolean }
export const DEEP_LINKS: DeepLink[] = [
  { name: 'All Directory', parent: 'Directory', href: '/dashboard/directory', keywords: 'all contacts people members' },
  { name: 'Leads Directory', parent: 'Directory', href: '/dashboard/directory/leads', staffOnly: true, keywords: 'prospects applicants crm' },
  { name: 'Founders Directory', parent: 'Directory', href: '/dashboard/directory/founders', keywords: 'startups founders' },
  { name: 'Employees Directory', parent: 'Directory', href: '/dashboard/directory/employees', staffOnly: true, keywords: 'staff team members' },
  { name: 'Guests Directory', parent: 'Directory', href: '/dashboard/directory/guests', keywords: 'guests visitors visiting cards' },
  { name: 'Mentors Directory', parent: 'Directory', href: '/dashboard/directory/mentors', staffOnly: true, keywords: 'mentors advisors' },
  { name: 'Guest Card Manager', parent: 'Directory · Guests', href: '/dashboard/guest-directory', keywords: 'visiting card ocr csv' },
  { name: 'Team Chat', parent: 'Communications', href: '/dashboard/communications/messages', keywords: 'chat founders inbox replies threads' },
  { name: 'Email Templates', parent: 'Admin & Settings', href: '/dashboard/communications/templates', staffOnly: true, keywords: 'triggers branding logo variables' },
  { name: 'Announcements', parent: 'Admin & Settings', href: '/dashboard/announcements', staffOnly: true, keywords: 'news notices' },
  { name: 'Public Forums', parent: 'Tools', href: '/dashboard/forms', keywords: 'forms surveys' },
  { name: 'Incubation overview', parent: 'Incubation', href: '/dashboard/incubation/overview', staffOnly: true, keywords: 'funnel attention' },
  { name: 'Startup registry', parent: 'Incubation', href: '/dashboard/incubation', keywords: 'startups portfolio' },
  { name: 'Applications', parent: 'Incubation', href: '/dashboard/incubation/applications', staffOnly: true, keywords: 'intake screening scorecard decision' },
  { name: 'Onboarding', parent: 'Incubation', href: '/dashboard/incubation/onboarding', staffOnly: true, keywords: 'activation checklist' },
  { name: 'KPI dashboard', parent: 'Incubation', href: '/dashboard/incubation/kpi', staffOnly: true, keywords: 'annexure targets kits' },
  { name: 'Incubation settings', parent: 'Incubation', href: '/dashboard/incubation/settings', staffOnly: true, keywords: 'scorecard weights timers fees' },
  { name: 'Quarterly reviews', parent: 'Incubation · Compliance', href: '/dashboard/incubation/records/review', staffOnly: true, keywords: 'rag' },
  { name: 'TRL assessments', parent: 'Incubation · Compliance', href: '/dashboard/incubation/records/trl', staffOnly: true },
  { name: 'Agreements', parent: 'Incubation · Compliance', href: '/dashboard/incubation/records/agreement', staffOnly: true },
  { name: 'Evidence index', parent: 'Incubation · Compliance', href: '/dashboard/incubation/records/evidence', staffOnly: true, keywords: 'kits export' },
  { name: 'Annual renewals', parent: 'Incubation · Compliance', href: '/dashboard/incubation/records/renewal', staffOnly: true },
  { name: 'Incidents & complaints', parent: 'Incubation · Compliance', href: '/dashboard/incubation/records/incident', managerOnly: true },
  { name: 'Cohorts', parent: 'Incubation · Programme', href: '/dashboard/incubation/records/cohort', staffOnly: true },
  { name: 'Cohort milestones', parent: 'Incubation · Programme', href: '/dashboard/incubation/records/milestone', staffOnly: true },
  { name: 'Programme events', parent: 'Incubation · Programme', href: '/dashboard/incubation/records/programEvent', staffOnly: true },
  { name: 'Mentors', parent: 'Incubation · Programme', href: '/dashboard/incubation/records/mentor', staffOnly: true },
  { name: 'Mentor sessions', parent: 'Incubation · Programme', href: '/dashboard/incubation/records/mentorSession', staffOnly: true },
  { name: 'Partnerships', parent: 'Incubation · Programme', href: '/dashboard/incubation/records/partnership', staffOnly: true },
  { name: 'PMC / BoG meetings', parent: 'Incubation · Programme', href: '/dashboard/incubation/records/meeting', staffOnly: true },
  { name: 'Graduation reviews', parent: 'Incubation · Graduation & exit', href: '/dashboard/incubation/records/graduation', staffOnly: true },
  { name: 'Exits & closure', parent: 'Incubation · Graduation & exit', href: '/dashboard/incubation/records/exit', staffOnly: true },
];

export function isDeepLinkVisible(l: DeepLink, user: any): boolean {
  if (user.tier === 3 && user.externalReviewer === true) return l.href === '/dashboard/incubation/applications';
  if (user.tier === 4) return false;
  return (!l.staffOnly || user.tier <= 3) && (!l.managerOnly || user.tier <= 2);
}

/** The one visibility rule used by sidebar, mobile drawer, sub-nav bar, and command palette. */
export function isNavItemVisible(item: NavItem, user: any): boolean {
  const selfVisible =
    (!item.superUserOnly || user.tier === 1) &&
    (!item.staffOnly || user.tier <= 3) &&
    (!item.eventPassesOnly || canAccessEventPassesModule(user)) &&
    (!item.groupPoliciesOnly || canAccessGroupPolicies(user));
  if (!selfVisible) return false;
  if (item.children && item.children.length > 0) {
    return item.children.some((c) => isNavItemVisible(c, user));
  }
  return true;
}

/**
 * Resolves the destination href for a pillar when clicked: if the pillar's default href
 * isn't visible to `user` (e.g. a Tier 4 user clicking Communications), routes to the first
 * visible child (e.g. Announcements).
 */
export function resolveNavHref(item: NavItem, user: any): string {
  if (user?.tier === 3 && user?.externalReviewer === true && item.externalHref) {
    return item.externalHref;
  }
  if (!item.children || item.children.length === 0) {
    return item.href;
  }
  const visibleChildren = item.children.filter((c) => isNavItemVisible(c, user));
  if (visibleChildren.length === 0) return item.href;
  const defaultVisible = visibleChildren.some((c) => c.href === item.href || item.href.startsWith(c.href + '/'));
  return defaultVisible ? item.href : visibleChildren[0].href;
}

function getAllPrefixes(item: NavItem): string[] {
  const childPrefixes = (item.children ?? []).flatMap((c) => [c.href, ...(c.matchPrefixes ?? [])]);
  return [item.href, ...(item.matchPrefixes ?? []), ...childPrefixes];
}

function getLongestMatchingPrefixLength(item: NavItem, pathname: string): number {
  let maxLen = -1;
  for (const p of getAllPrefixes(item)) {
    if (pathname === p || pathname.startsWith(p + '/')) {
      if (p.length > maxLen) maxLen = p.length;
    }
  }
  return maxLen;
}

/** Longest-prefix match across `matchPrefixes` and all `children` so the right pillar is highlighted. */
export function findActiveItem(pathname: string): NavItem | undefined {
  let best: NavItem | undefined;
  let bestLen = -1;
  for (const item of ALL_NAV_ITEMS) {
    const len = getLongestMatchingPrefixLength(item, pathname);
    if (len > bestLen) {
      bestLen = len;
      best = item;
    }
  }
  return best;
}

/** Longest-prefix match among an active pillar's `children`. */
export function findActiveChild(item: NavItem, pathname: string): NavItem | undefined {
  let best: NavItem | undefined;
  let bestLen = -1;
  for (const child of item.children ?? []) {
    const prefixes = [child.href, ...(child.matchPrefixes ?? [])];
    for (const p of prefixes) {
      if (pathname === p || pathname.startsWith(p + '/')) {
        if (p.length > bestLen) {
          bestLen = p.length;
          best = child;
        }
      }
    }
  }
  return best;
}

export const PaletteIcon = Sparkles;
