// Swipe sidebar: a one-finger swipe opens and closes Canvas's sidebar, by
// pressing its own buttons. On phones, a swipe right from the screen's left
// edge, or anywhere on a conversation's chat, opens its drawer and a swipe
// left closes it. On wider touch screens, a swipe right from there or the
// collapsed rail expands the sidebar, and a swipe left on it collapses it.
// The chat leaves out the message box, and the side panel, whose editor and
// terminal scroll sideways their own way.

import { CHAT } from './collapse-activity.js';
import { CANVAS_DIALOG } from './shortcuts.js';
import { settings } from './settings.js';
import { MOBILE_DRAWER } from './styles.js';

export const MOBILE_MENU_TOGGLE = '[data-testid="sidebar-mobile-menu-toggle"]';
export const MOBILE_DRAWER_OPEN = `${MOBILE_DRAWER}[aria-hidden="false"]`;
export const MOBILE_DRAWER_CLOSE = '[data-testid="sidebar-mobile-drawer-close"]';
export const SIDEBAR_RAIL = 'aside[data-collapsed]';
export const COLLAPSE_TOGGLE = '[data-testid="sidebar-collapse-toggle"]';

// How far from the left edge a swipe that opens the sidebar starts, how far
// it goes, and how long it takes at most, so a slow drag, e.g. selecting
// text, isn't one. A quick flick can be shorter, as long as it's this fast,
// in px per ms. It's mostly sideways: twice as far across as up or down.
const EDGE_PX = 32;
const MIN_PX = 60;
const MAX_MS = 800;
const FLICK_PX = 24;
const FLICK_SPEED = 0.5;

// Canvas's md breakpoint, where its rail replaces the drawer, in the
// browser's own rem, as media queries are.
const wide = () => !!window.matchMedia?.('(min-width: 48rem)').matches;

// A dialog other than the drawer, which newer Canvases make a modal dialog
// while it's open.
const dialogOpen = () =>
  [...document.querySelectorAll(CANVAS_DIALOG)].some((dialog) => !dialog.matches(MOBILE_DRAWER));

// Whether something under a touch could scroll sideways as a swipe right, or
// left, would scroll it, e.g. a wide table or code block, which keeps the
// swipe, as it starts: by the end, the browser may have scrolled it already.
function scrollsAcross(target, right) {
  for (let element = target; element?.nodeType === Node.ELEMENT_NODE; element = element.parentElement) {
    const room = right
      ? element.scrollLeft
      : element.scrollWidth - element.clientWidth - element.scrollLeft;
    // Text cut off with an ellipsis is wider than its box too, but hidden.
    if (room >= 1 && /auto|scroll/.test(window.getComputedStyle(element).overflowX)) return true;
  }
  return false;
}

const opensFrom = (start) => start.x <= EDGE_PX || !!start.target.closest?.(CHAT);

function buttonFor(start, opening) {
  if (wide()) {
    const rail = document.querySelector(SIDEBAR_RAIL);
    const collapsed = rail?.dataset.collapsed === 'true';
    const onRail = rail?.contains(start.target) || (opening && opensFrom(start));
    return opening === collapsed && onRail ? rail.querySelector(COLLAPSE_TOGGLE) : null;
  }
  const open = document.querySelector(MOBILE_DRAWER_OPEN);
  if (!opening) return open?.querySelector(MOBILE_DRAWER_CLOSE) ?? null;
  return open || !opensFrom(start) ? null : document.querySelector(MOBILE_MENU_TOGGLE);
}

export function swipeSidebar() {
  let start = null;
  const onStart = (event) => {
    const touch = event.touches[0];
    start =
      settings.swipeSidebar && event.touches.length === 1
        ? {
            x: touch.clientX,
            y: touch.clientY,
            target: event.target,
            time: Date.now(),
            scrolls: { right: scrollsAcross(event.target, true), left: scrollsAcross(event.target, false) },
          }
        : null;
  };
  const onEnd = (event) => {
    const touch = event.changedTouches[0];
    const from = start;
    start = null;
    const ms = Date.now() - (from?.time ?? 0);
    if (!from || !touch || event.touches.length || ms > MAX_MS) return;
    const dx = touch.clientX - from.x;
    const dy = touch.clientY - from.y;
    const across = Math.abs(dx);
    const far = across >= MIN_PX || (across >= FLICK_PX && across >= FLICK_SPEED * ms);
    if (!far || Math.abs(dy) * 2 > across || from.scrolls[dx > 0 ? 'right' : 'left']) return;
    if (dialogOpen()) return;
    buttonFor(from, dx > 0)?.click();
  };
  const onCancel = () => (start = null);
  const listeners = [
    ['touchstart', onStart],
    ['touchend', onEnd],
    ['touchcancel', onCancel],
  ];
  for (const [type, listener] of listeners) {
    window.addEventListener(type, listener, { capture: true, passive: true });
  }
  return {
    dispose() {
      for (const [type, listener] of listeners) {
        window.removeEventListener(type, listener, { capture: true });
      }
    },
  };
}
