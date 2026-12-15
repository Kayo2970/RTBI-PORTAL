'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Check, ChevronDown } from 'lucide-react';
import {
  STAGES,
  activeStageLink,
  filterStageLinks,
  isStageLinkActive,
  stageForPath,
  type Stage,
  type StageLink,
} from '@/components/incubation/stages';
import { isManagerUi, isStaffUi, useCurrentUser } from '@/components/incubation/ui';

interface OpenMenuState {
  stage: Stage;
  links: StageLink[];
  top: number;
  left: number;
  minWidth: number;
}

const MENU_WIDTH_PX = 224;
const VIEWPORT_PADDING_PX = 12;

/** Incubation shell: single clean horizontal stage bar with accessible dropdown menus for multi-link stages. */
export default function IncubationLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useCurrentUser();
  const staff = isStaffUi(user);
  const manager = isManagerUi(user);
  const external = !!user && user.tier === 3 && user.externalReviewer === true;
  const startupUser = !!user && user.tier === 4;

  const [openMenu, setOpenMenu] = useState<OpenMenuState | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const menuId = useId();

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpenMenu((prev) => {
      if (prev && restoreFocus) {
        const trigger = triggerRefs.current[prev.stage.id];
        requestAnimationFrame(() => trigger?.focus());
      }
      return null;
    });
  }, []);

  // Close dropdown on route change.
  useEffect(() => {
    setOpenMenu(null);
  }, [pathname]);

  // Close on Escape, outside click, resize, or horizontal nav scroll.
  useEffect(() => {
    if (!openMenu) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      const trigger = triggerRefs.current[openMenu.stage.id];
      if (menuRef.current?.contains(target) || trigger?.contains(target)) return;
      closeMenu(false);
    };

    const onViewportChange = () => closeMenu(false);

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onViewportChange);
    const navEl = navRef.current;
    navEl?.addEventListener('scroll', onViewportChange, { passive: true });

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onViewportChange);
      navEl?.removeEventListener('scroll', onViewportChange);
    };
  }, [openMenu, closeMenu]);

  // External reviewers and startups get a reduced menu; everything else is gated by the same flags as before.
  if (user && (external || startupUser)) {
    const only = external
      ? [{ id: 'apps', label: 'Applications', href: '/dashboard/incubation/applications' }]
      : [
          { id: 'ws', label: 'My programme', href: '/dashboard/incubation/workspace' },
          { id: 'progress', label: 'Progress submission', href: '/dashboard/incubation/records/progress' },
        ];
    return (
      <>
        <nav aria-label="Incubation" className="px-4 md:px-8 pt-2 border-b border-theme-border bg-theme-card overflow-x-auto">
          <ul className="flex items-center gap-1 min-w-max">
            {only.map((s) => {
              const on = isStageLinkActive(s.href, pathname);
              return (
                <li key={s.id}>
                  <Link
                    href={s.href}
                    aria-current={on ? 'page' : undefined}
                    className={`inline-flex items-center min-h-11 px-4 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors ${
                      on
                        ? 'border-accent text-theme-text-primary'
                        : 'border-transparent text-theme-text-secondary hover:text-theme-text-primary hover:bg-theme-border/20'
                    }`}
                  >
                    {s.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {children}
      </>
    );
  }

  const stages = STAGES.filter((s) => !s.staffOnly || staff);
  const active = stageForPath(pathname);

  const openDropdown = (stage: Stage, links: StageLink[], focusFirstItem = false) => {
    const btn = triggerRefs.current[stage.id];
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const minWidth = Math.max(rect.width, MENU_WIDTH_PX);
    const maxLeft = Math.max(VIEWPORT_PADDING_PX, window.innerWidth - minWidth - VIEWPORT_PADDING_PX);
    const left = Math.min(Math.max(VIEWPORT_PADDING_PX, rect.left), maxLeft);
    const top = rect.bottom + 4;

    setOpenMenu({ stage, links, top, left, minWidth });

    if (focusFirstItem) {
      requestAnimationFrame(() => {
        const firstItem = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
        firstItem?.focus();
      });
    }
  };

  const toggleDropdown = (stage: Stage, links: StageLink[]) => {
    if (openMenu?.stage.id === stage.id) {
      closeMenu(false);
    } else {
      openDropdown(stage, links, false);
    }
  };

  const onTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, stage: Stage, links: StageLink[]) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      openDropdown(stage, links, true);
    } else if (e.key === 'Escape' && openMenu?.stage.id === stage.id) {
      e.preventDefault();
      closeMenu(true);
    }
  };

  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    if (items.length === 0) return;

    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      closeMenu(false);
    }
  };

  return (
    <>
      <div className="border-b border-theme-border bg-theme-card">
        <nav ref={navRef} aria-label="Incubation stages" className="px-4 md:px-8 pt-2 overflow-x-auto">
          <ul className="flex items-center gap-1 min-w-max">
            {stages.map((s) => {
              const visibleLinks = filterStageLinks(s, { staff, manager });
              const on = s.id === active?.id;
              const isMulti = visibleLinks.length > 1;
              const activeSub = on && isMulti ? activeStageLink(visibleLinks, pathname) : undefined;
              const isOpen = openMenu?.stage.id === s.id;

              const tabClasses = `inline-flex items-center gap-2 min-h-11 px-3.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
                on
                  ? 'border-accent text-theme-text-primary'
                  : 'border-transparent text-theme-text-secondary hover:text-theme-text-primary hover:bg-theme-border/20'
              }`;

              if (!isMulti) {
                const href = visibleLinks[0]?.href ?? s.href;
                return (
                  <li key={s.id}>
                    <Link href={href} aria-current={on ? 'page' : undefined} className={tabClasses}>
                      {s.label}
                    </Link>
                  </li>
                );
              }

              return (
                <li key={s.id}>
                  <button
                    ref={(el) => {
                      triggerRefs.current[s.id] = el;
                    }}
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? menuId : undefined}
                    onClick={() => toggleDropdown(s, visibleLinks)}
                    onKeyDown={(e) => onTriggerKeyDown(e, s, visibleLinks)}
                    className={tabClasses}
                  >
                    <span>{s.label}</span>
                    {activeSub && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-[var(--color-accent)]/12 text-[var(--color-accent-strong)] dark:bg-[var(--color-accent)]/20 dark:text-[var(--color-accent-soft)]">
                        {activeSub.label}
                      </span>
                    )}
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {openMenu && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={`${openMenu.stage.label} sections`}
          onKeyDown={onMenuKeyDown}
          style={{ top: openMenu.top, left: openMenu.left, minWidth: openMenu.minWidth }}
          className="fixed z-50 max-h-[min(70vh,28rem)] overflow-y-auto rounded-xl border border-theme-border bg-theme-card p-1.5 shadow-xl"
        >
          {openMenu.links.map((l) => {
            const itemActive = isStageLinkActive(l.href, pathname);
            return (
              <Link
                key={l.href}
                href={l.href}
                role="menuitem"
                aria-current={itemActive ? 'page' : undefined}
                onClick={() => closeMenu(false)}
                className={`flex items-center justify-between gap-3 min-h-11 px-3 rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  itemActive
                    ? 'bg-theme-border/25 text-theme-text-primary font-semibold'
                    : 'text-theme-text-secondary hover:bg-theme-border/20 hover:text-theme-text-primary font-medium'
                }`}
              >
                <span>{l.label}</span>
                {itemActive && (
                  <Check
                    className="h-4 w-4 shrink-0 text-[var(--color-accent-strong)] dark:text-[var(--color-accent-soft)]"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
        </div>
      )}

      {children}
    </>
  );
}
