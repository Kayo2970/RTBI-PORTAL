'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { ArrowDown01Icon } from '@hugeicons/core-free-icons';
import './branched-menu.css';

export interface BranchedMenuItem {
  label: string;
  value: string;
  icon?: React.ReactNode | IconSvgElement;
  disabled?: boolean;
}

export interface BranchedMenuSection {
  id: string;
  label: string;
  icon?: React.ReactNode | IconSvgElement;
  /** Optional group heading rendered above this section when it starts a new group. */
  group?: string;
  /** Leaf route when the section has no nested items (e.g. Home). */
  value?: string;
  items?: BranchedMenuItem[];
}

export interface BranchedMenuProps {
  sections: BranchedMenuSection[];
  activeValue?: string;
  defaultOpenIds?: string[];
  onSelect: (value: string) => void;
  className?: string;
}

interface BranchGeometry {
  basePath: string;
  reachPath: string;
  reachLength: number;
  hasReach: boolean;
}

function renderIcon(icon?: React.ReactNode | IconSvgElement) {
  if (!icon) return null;
  if (React.isValidElement(icon)) {
    return icon;
  }
  if (typeof icon === 'object' && Array.isArray(icon)) {
    return <HugeiconsIcon icon={icon as IconSvgElement} size={16} strokeWidth={1.8} className="shrink-0" />;
  }
  return <>{icon}</>;
}

function findMatchingSectionId(sections: BranchedMenuSection[], activeValue?: string): string | undefined {
  if (!activeValue) return undefined;
  let bestSectionId: string | undefined;
  let bestLen = -1;

  for (const section of sections) {
    if (section.value) {
      if (activeValue === section.value || activeValue.startsWith(section.value + '/')) {
        if (section.value.length > bestLen) {
          bestLen = section.value.length;
          bestSectionId = section.id;
        }
      }
    }
    for (const item of section.items ?? []) {
      if (activeValue === item.value || activeValue.startsWith(item.value + '/')) {
        if (item.value.length > bestLen) {
          bestLen = item.value.length;
          bestSectionId = section.id;
        }
      }
    }
  }
  return bestSectionId;
}

function buildBranchGeometry(
  listEl: HTMLUListElement | null,
  activeItemEl: HTMLButtonElement | null
): BranchGeometry {
  if (!listEl) return { basePath: '', reachPath: '', reachLength: 0, hasReach: false };
  const rows = Array.from(listEl.querySelectorAll<HTMLButtonElement>('.branched-menu__item'));
  if (rows.length === 0) return { basePath: '', reachPath: '', reachLength: 0, hasReach: false };

  const railX = 16;
  const endX = 26;
  const r = 8;

  const listRect = listEl.getBoundingClientRect();
  const ys = rows.map((row) => {
    const rect = row.getBoundingClientRect();
    return rect.top - listRect.top + rect.height / 2;
  });

  const lastY = ys[ys.length - 1];
  const trunkEndY = Math.max(0, lastY - r);

  // Trunk line from top down to just above the last curve, plus one curved branch per row.
  const segments: string[] = [`M ${railX} 0 L ${railX} ${trunkEndY.toFixed(1)}`];
  for (const y of ys) {
    const curveStartY = Math.max(0, y - r);
    segments.push(
      `M ${railX} ${curveStartY.toFixed(1)} Q ${railX} ${y.toFixed(1)} ${(railX + r).toFixed(1)} ${y.toFixed(1)} L ${endX} ${y.toFixed(1)}`
    );
  }

  let reachPath = '';
  let reachLength = 0;
  let hasReach = false;

  if (activeItemEl) {
    const activeIndex = rows.indexOf(activeItemEl);
    if (activeIndex >= 0) {
      const targetY = ys[activeIndex];
      const curveStartY = Math.max(0, targetY - r);
      reachPath = `M ${railX} 0 L ${railX} ${curveStartY.toFixed(1)} Q ${railX} ${targetY.toFixed(1)} ${(railX + r).toFixed(1)} ${targetY.toFixed(1)} L ${endX} ${targetY.toFixed(1)}`;
      // Approximate arc length for smooth stroke-dashoffset animation.
      reachLength = curveStartY + Math.PI * 0.5 * r + (endX - (railX + r)) + 4;
      hasReach = true;
    }
  }

  return {
    basePath: segments.join(' '),
    reachPath,
    reachLength,
    hasReach,
  };
}

export function BranchedMenu({
  sections,
  activeValue,
  defaultOpenIds = [],
  onSelect,
  className = '',
}: BranchedMenuProps) {
  const activeSectionId = useMemo(
    () => findMatchingSectionId(sections, activeValue),
    [sections, activeValue]
  );

  const [openId, setOpenId] = useState<string | null>(() => activeSectionId ?? defaultOpenIds[0] ?? null);

  // Strict single-accordion: keep only the active section unfolded when pathname changes.
  useEffect(() => {
    setOpenId(activeSectionId ?? null);
  }, [activeSectionId]);

  const railRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const listRefs = useRef<Map<string, HTMLUListElement>>(new Map());

  const [markerStyle, setMarkerStyle] = useState<{ top: number; height: number; visible: boolean }>({
    top: 0,
    height: 0,
    visible: false,
  });
  const [branchPaths, setBranchPaths] = useState<Record<string, BranchGeometry>>({});

  const setItemRef = useCallback((value: string) => (el: HTMLButtonElement | null) => {
    if (el) itemRefs.current.set(value, el);
    else itemRefs.current.delete(value);
  }, []);

  const setListRef = useCallback((sectionId: string) => (el: HTMLUListElement | null) => {
    if (el) listRefs.current.set(sectionId, el);
    else listRefs.current.delete(sectionId);
  }, []);

  const measureLayout = useCallback(() => {
    const railEl = railRef.current;
    if (!railEl) return;

    const activeEl = activeValue ? itemRefs.current.get(activeValue) ?? null : null;
    if (activeEl) {
      const railRect = railEl.getBoundingClientRect();
      const itemRect = activeEl.getBoundingClientRect();
      if (itemRect.height > 0) {
        const pad = 6;
        setMarkerStyle({
          top: itemRect.top - railRect.top + pad,
          height: Math.max(16, itemRect.height - pad * 2),
          visible: true,
        });
      }
    } else {
      setMarkerStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    }

    const nextBranches: Record<string, BranchGeometry> = {};
    for (const section of sections) {
      if (!section.items || section.items.length === 0) continue;
      const listEl = listRefs.current.get(section.id) ?? null;
      const activeInSection =
        section.id === activeSectionId && activeEl ? activeEl : null;
      nextBranches[section.id] = buildBranchGeometry(listEl, activeInSection);
    }
    setBranchPaths(nextBranches);
  }, [activeSectionId, activeValue, sections]);

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(measureLayout);
    const timer = setTimeout(measureLayout, 240);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [measureLayout, openId]);

  useEffect(() => {
    const railEl = railRef.current;
    if (!railEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureLayout());
    ro.observe(railEl);
    return () => ro.disconnect();
  }, [measureLayout]);

  const toggleSection = (sectionId: string) => {
    setOpenId((prev) => (prev === sectionId ? null : sectionId));
  };

  let lastGroup: string | undefined;

  return (
    <div className={`branched-menu ${className}`}>
      <div ref={railRef} className="branched-menu__rail">
        <span
          aria-hidden="true"
          className="branched-menu__marker"
          style={{
            transform: `translateY(${markerStyle.top}px)`,
            height: `${markerStyle.height}px`,
            opacity: markerStyle.visible ? 1 : 0,
          }}
        />

        {sections.map((section) => {
          const showGroup = section.group && section.group !== lastGroup;
          if (section.group) lastGroup = section.group;

          const hasChildren = Boolean(section.items && section.items.length > 0);
          const isSectionActive = section.id === activeSectionId;

          if (!hasChildren && section.value) {
            const isLeafActive = activeValue === section.value;
            return (
              <React.Fragment key={section.id}>
                {showGroup && (
                  <div className="branched-menu__group-heading">{section.group}</div>
                )}
                <button
                  ref={setItemRef(section.value)}
                  type="button"
                  onClick={() => onSelect(section.value!)}
                  aria-current={isLeafActive ? 'page' : undefined}
                  className={`branched-menu__item branched-menu__leaf ${isLeafActive ? 'is-active' : ''}`}
                >
                  {renderIcon(section.icon)}
                  <span className="branched-menu__item-label">{section.label}</span>
                </button>
              </React.Fragment>
            );
          }

          const isOpen = openId === section.id;
          const branch = branchPaths[section.id];

          return (
            <React.Fragment key={section.id}>
              {showGroup && (
                <div className="branched-menu__group-heading">{section.group}</div>
              )}
              <div
                className={`branched-menu__section ${isOpen ? 'is-open' : ''} ${
                  isSectionActive ? 'is-active' : ''
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`bm-branch-${section.id}`}
                  onClick={() => toggleSection(section.id)}
                  className="branched-menu__trigger"
                >
                  <span className="branched-menu__trigger-main">
                    {renderIcon(section.icon)}
                    <span className="branched-menu__trigger-label">{section.label}</span>
                  </span>
                  <HugeiconsIcon
                    icon={ArrowDown01Icon}
                    size={15}
                    strokeWidth={2}
                    className="branched-menu__chevron shrink-0"
                    aria-hidden="true"
                  />
                </button>

                <div id={`bm-branch-${section.id}`} className="branched-menu__branch-wrap">
                  <div className="branched-menu__branch-inner">
                    <ul ref={setListRef(section.id)} className="branched-menu__list">
                      {branch && branch.basePath && (
                        <svg className="branched-menu__lines" aria-hidden="true">
                          <path className="branched-menu__base" d={branch.basePath} />
                          {branch.hasReach && branch.reachPath && (
                            <path
                              className="branched-menu__reach"
                              d={branch.reachPath}
                              strokeDasharray={branch.reachLength}
                              strokeDashoffset={0}
                            />
                          )}
                        </svg>
                      )}
                      {(section.items ?? []).map((item) => {
                        const isItemActive = activeValue === item.value;
                        return (
                          <li key={item.value}>
                            <button
                              ref={setItemRef(item.value)}
                              type="button"
                              disabled={item.disabled}
                              onClick={() => onSelect(item.value)}
                              aria-current={isItemActive ? 'page' : undefined}
                              className={`branched-menu__item ${isItemActive ? 'is-active' : ''}`}
                            >
                              {renderIcon(item.icon)}
                              <span className="branched-menu__item-label">{item.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
