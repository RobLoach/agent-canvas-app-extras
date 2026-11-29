import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.js';

// Canvas's sidebar: its rail on wide screens, with its collapse toggle, and
// on phones its menu button and drawer, mounted while it's open.
const rail = (collapsed) => `
  <aside id="rail" data-collapsed="${collapsed}">
    <button id="collapse" data-testid="sidebar-collapse-toggle"></button>
    <div id="rail-body"></div>
  </aside>`;
const MENU = '<button id="menu" data-testid="sidebar-mobile-menu-toggle"></button>';
const DRAWER = `
  <aside id="drawer" data-testid="sidebar-mobile-drawer" aria-hidden="false">
    <button id="close" data-testid="sidebar-mobile-drawer-close"></button>
  </aside>`;
const ON = { swipeSidebar: true };

// The screen is as wide as Canvas's md breakpoint, or narrower.
function screen(page, isWide) {
  page.window.matchMedia = (query) => ({ matches: isWide && query === '(min-width: 48rem)' });
}

// Counts each button's clicks.
function clicks(page) {
  const counts = {};
  for (const button of page.document.querySelectorAll('button[id]')) {
    counts[button.id] = 0;
    button.addEventListener('click', () => (counts[button.id] += 1));
  }
  return counts;
}

function touch(page, type, x, y, target, fingers = type === 'touchend' ? 0 : 1) {
  const event = new page.window.Event(type, { bubbles: true });
  const point = { clientX: x, clientY: y };
  Object.assign(event, {
    touches: Array(fingers).fill(point),
    changedTouches: [point],
  });
  target.dispatchEvent(event);
}

async function swipe(page, { from, to, y = 300, dy = 0, ms = 200, target = page.document.body }) {
  touch(page, 'touchstart', from, y, target);
  await page.wait(ms);
  touch(page, 'touchend', to, y + dy, target);
}

test('Swipe sidebar is off by default', async (t) => {
  const { page } = await start(t, { body: MENU });
  screen(page, false);
  const counts = clicks(page);
  await swipe(page, { from: 5, to: 200 });

  assert.equal(counts.menu, 0);
});

test("on phones, a swipe from the left edge opens the drawer, and one back closes it", async (t) => {
  const { page } = await start(t, { body: MENU, settings: ON });
  screen(page, false);
  const counts = clicks(page);
  await swipe(page, { from: 5, to: 200 });
  assert.equal(counts.menu, 1);

  page.document.body.insertAdjacentHTML('beforeend', DRAWER);
  const drawer = clicks(page);
  await swipe(page, { from: 250, to: 50, target: page.document.getElementById('drawer') });
  assert.equal(drawer.close, 1);
  // Opening again needs the drawer closed.
  await swipe(page, { from: 5, to: 200 });
  assert.equal(drawer.menu, 0);
});

test('closes the drawer as a modal dialog, as newer Canvases render it', async (t) => {
  const { page } = await start(t, {
    body: MENU + DRAWER.replace('aria-hidden="false"', 'role="dialog" aria-modal="true" aria-hidden="false"'),
    settings: ON,
  });
  screen(page, false);
  const counts = clicks(page);
  await swipe(page, { from: 250, to: 50, target: page.document.getElementById('drawer') });

  assert.equal(counts.close, 1);
});

test("a swipe right anywhere on a conversation's chat opens the sidebar", async (t) => {
  const CHAT = '<div data-testid="chat-scroll-container"><p id="message"></p></div>';
  const COMPOSER = '<div data-testid="chat-input"><textarea id="field"></textarea></div>';
  const { page } = await start(t, { body: MENU + CHAT + COMPOSER, settings: ON });
  screen(page, false);
  const counts = clicks(page);
  await swipe(page, { from: 150, to: 300, target: page.document.getElementById('message') });
  assert.equal(counts.menu, 1);
  // Not from the message box, or the other way.
  await swipe(page, { from: 150, to: 300, target: page.document.getElementById('field') });
  await swipe(page, { from: 300, to: 150, target: page.document.getElementById('message') });
  assert.equal(counts.menu, 1);

  // Nor once it's open.
  page.document.body.insertAdjacentHTML('beforeend', DRAWER);
  await swipe(page, { from: 150, to: 300, target: page.document.getElementById('message') });
  assert.equal(counts.menu, 1);
});

test('on wide screens, a swipe right on the chat expands the collapsed rail', async (t) => {
  const CHAT = '<div data-testid="chat-scroll-container"><p id="message"></p></div>';
  const { page } = await start(t, { body: rail(true) + CHAT, settings: ON });
  screen(page, true);
  const counts = clicks(page);
  await swipe(page, { from: 400, to: 600, target: page.document.getElementById('message') });

  assert.equal(counts.collapse, 1);
});

test('on phones, only a quick sideways swipe from the edge opens the drawer', async (t) => {
  const { page } = await start(t, { body: MENU, settings: ON });
  screen(page, false);
  const counts = clicks(page);
  await swipe(page, { from: 100, to: 300 });
  await swipe(page, { from: 5, to: 40 });
  await swipe(page, { from: 5, to: 200, dy: 120 });
  await swipe(page, { from: 5, to: 200, ms: 2000 });
  await swipe(page, { from: 250, to: 50 });

  assert.equal(counts.menu, 0);
});

test('a quick flick counts, though shorter', async (t) => {
  const { page } = await start(t, { body: MENU, settings: ON });
  screen(page, false);
  const counts = clicks(page);
  // 40px in 50ms, then as far but too slow, then too short however quick.
  await swipe(page, { from: 5, to: 45, ms: 50 });
  assert.equal(counts.menu, 1);
  await swipe(page, { from: 5, to: 45, ms: 200 });
  await swipe(page, { from: 5, to: 20, ms: 10 });
  assert.equal(counts.menu, 1);
});

test('leaves a swipe to a table or code block that can scroll that way', async (t) => {
  const { page } = await start(t, {
    body: `${MENU}<div id="wide" style="overflow-x: auto"><div id="cell"></div></div>`,
    settings: ON,
  });
  screen(page, false);
  const counts = clicks(page);
  const wide = page.document.getElementById('wide');
  const cell = page.document.getElementById('cell');
  // 100px wider than it shows, scrolled 50px in.
  Object.defineProperties(wide, {
    scrollWidth: { value: 400 },
    clientWidth: { value: 300 },
    scrollLeft: { value: 50, writable: true },
  });
  await swipe(page, { from: 5, to: 200, target: cell });
  assert.equal(counts.menu, 0);

  // Once it's back at its start, a swipe right opens the drawer.
  wide.scrollLeft = 0;
  await swipe(page, { from: 5, to: 200, target: cell });
  assert.equal(counts.menu, 1);
});

test('a second finger or an open dialog stops a swipe', async (t) => {
  const { page } = await start(t, { body: MENU, settings: ON });
  screen(page, false);
  const counts = clicks(page);
  touch(page, 'touchstart', 5, 300, page.document.body, 2);
  touch(page, 'touchend', 200, 300, page.document.body);
  touch(page, 'touchstart', 5, 300, page.document.body);
  touch(page, 'touchcancel', 5, 300, page.document.body);
  touch(page, 'touchend', 200, 300, page.document.body);
  page.document.body.insertAdjacentHTML('beforeend', '<div role="dialog" aria-modal="true"></div>');
  await swipe(page, { from: 5, to: 200 });

  assert.equal(counts.menu, 0);
});

test('on wide screens, a swipe expands the collapsed rail', async (t) => {
  const { page } = await start(t, { body: rail(true) + MENU, settings: ON });
  screen(page, true);
  const counts = clicks(page);
  await swipe(page, { from: 20, to: 200, target: page.document.getElementById('rail-body') });
  await swipe(page, { from: 5, to: 200 });
  // Not from the middle of the page, or the other way.
  await swipe(page, { from: 400, to: 600 });
  await swipe(page, { from: 200, to: 20, target: page.document.getElementById('rail-body') });

  assert.deepEqual(counts, { collapse: 2, menu: 0 });
});

test('on wide screens, a swipe left on the sidebar collapses it', async (t) => {
  const { page } = await start(t, { body: rail(false), settings: ON });
  screen(page, true);
  const counts = clicks(page);
  await swipe(page, { from: 600, to: 300 });
  // Past a title cut off with an ellipsis, which is wider than it shows.
  const title = page.document.getElementById('rail-body');
  Object.defineProperties(title, { scrollWidth: { value: 400 }, clientWidth: { value: 200 } });
  title.style.overflow = 'hidden';
  await swipe(page, { from: 250, to: 50, target: title });

  assert.equal(counts.collapse, 1);
});

test('stops listening once disposed', async (t) => {
  const { page } = await start(t, { body: MENU, settings: ON });
  screen(page, false);
  const counts = clicks(page);
  page.dispose();
  await swipe(page, { from: 5, to: 200 });

  assert.equal(counts.menu, 0);
});

// A conversation's chat, its side panel's toggle, as Canvas shows it beside
// the chat on wide screens, and the panel's page on phones.
const CHAT = '<div data-testid="chat-scroll-container"><p id="message"></p></div>';
const panelToggle = (shown) =>
  `<button id="panel" data-testid="right-panel-toggle" aria-pressed="${shown}"></button>`;
const PANEL_PAGE = `
  <div data-testid="conversation-mobile-panel-top">
    <button id="back" data-testid="conversation-mobile-panel-back"></button>
    <div id="tabs"></div>
  </div>
  <div id="editor"></div>`;
const byId = (page, id) => page.document.getElementById(id);

test('on phones, a swipe left on the chat opens the side panel', async (t) => {
  const { page } = await start(t, { body: MENU + CHAT + panelToggle(false), settings: ON });
  screen(page, false);
  const counts = clicks(page);
  await swipe(page, { from: 300, to: 100, target: byId(page, 'message') });
  assert.equal(counts.panel, 1);
  // Not from outside the chat.
  await swipe(page, { from: 300, to: 100 });
  assert.equal(counts.panel, 1);

  // With the drawer open, it closes the drawer instead.
  page.document.body.insertAdjacentHTML('beforeend', DRAWER);
  const drawer = clicks(page);
  await swipe(page, { from: 300, to: 100, target: byId(page, 'message') });
  assert.deepEqual([drawer.close, drawer.panel], [1, 0]);
});

test("on phones, a swipe right from the edge or the panel page's top bar goes back", async (t) => {
  const { page } = await start(t, { body: PANEL_PAGE, settings: ON });
  screen(page, false);
  const counts = clicks(page);
  await swipe(page, { from: 5, to: 200, target: byId(page, 'editor') });
  await swipe(page, { from: 100, to: 300, target: byId(page, 'tabs') });
  assert.equal(counts.back, 2);
  // Not from the panel's content, which scrolls its own way, or leftwards.
  await swipe(page, { from: 100, to: 300, target: byId(page, 'editor') });
  await swipe(page, { from: 300, to: 100, target: byId(page, 'tabs') });
  assert.equal(counts.back, 2);
});

test('on wide screens, a swipe left on the chat shows the side panel, and one right hides it', async (t) => {
  const { page } = await start(t, { body: rail(true) + CHAT + panelToggle(false), settings: ON });
  screen(page, true);
  const counts = clicks(page);
  const message = byId(page, 'message');
  await swipe(page, { from: 600, to: 400, target: message });
  assert.equal(counts.panel, 1);
  // Shown, a swipe left does nothing more, and one right hides it before
  // expanding the sidebar.
  byId(page, 'panel').setAttribute('aria-pressed', 'true');
  await swipe(page, { from: 600, to: 400, target: message });
  await swipe(page, { from: 400, to: 600, target: message });
  assert.deepEqual([counts.panel, counts.collapse], [2, 0]);
  byId(page, 'panel').setAttribute('aria-pressed', 'false');
  await swipe(page, { from: 400, to: 600, target: message });
  assert.deepEqual([counts.panel, counts.collapse], [2, 1]);
});

test('leaves the drawer to Canvas when it opens it on its own swipe', async (t) => {
  const { page } = await start(t, { body: MENU + CHAT, settings: ON });
  screen(page, false);
  const counts = clicks(page);
  const message = byId(page, 'message');
  touch(page, 'touchstart', 100, 300, message);
  await page.wait(100);
  // Canvas mounts the drawer as the finger moves, showing it a frame later.
  page.document.body.insertAdjacentHTML('beforeend', DRAWER.replace('"false"', '"true"'));
  touch(page, 'touchend', 300, 300, message);

  assert.equal(counts.menu, 0);
});

test('on tablets, where the panel is a page beside the rail, a swipe right goes back', async (t) => {
  const { page } = await start(t, { body: rail(true) + PANEL_PAGE, settings: ON });
  screen(page, true);
  const counts = clicks(page);
  await swipe(page, { from: 5, to: 200, target: byId(page, 'editor') });

  assert.deepEqual([counts.back, counts.collapse], [1, 0]);
});

test('a swipe right on the New chat page opens the sidebar, but not on its message box', async (t) => {
  const NEW_CHAT = `<div data-testid="home-screen"><h1 id="heading"></h1>
    <div data-testid="chat-input"><textarea id="field"></textarea></div></div>`;
  const { page } = await start(t, { body: MENU + NEW_CHAT, settings: ON });
  screen(page, false);
  const counts = clicks(page);
  await swipe(page, { from: 150, to: 300, target: byId(page, 'heading') });
  await swipe(page, { from: 150, to: 300, target: byId(page, 'field') });
  assert.equal(counts.menu, 1);

  // On wide screens, it expands the collapsed rail.
  page.document.body.insertAdjacentHTML('afterbegin', rail(true));
  screen(page, true);
  const wide = clicks(page);
  await swipe(page, { from: 400, to: 600, target: byId(page, 'heading') });
  assert.equal(wide.collapse, 1);
});
