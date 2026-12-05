import { test } from 'node:test';
import assert from 'node:assert/strict';
import { A, activateExtension, fakeHost, flush, setupPage } from './helpers.js';

// Customize's menu, where the app adds its own link after Apps.
const MENU =
  '<div id="menu"><a data-testid="sidebar-extensions-/apps" href="/apps">Apps</a></div>';
const wideChat = (page) => page.document.getElementById('openhands-extras-wide-chat');

test('one feature failing still lets the rest refresh, and is reported', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const page = setupPage(t, { url: 'https://canvas.test/apps', body: MENU, settings: { wideChat: true } });
  // Adding the menu link, the first feature, fails.
  page.document.querySelector('[data-testid="sidebar-extensions-/apps"]').after = () => {
    throw new Error('Menu broke');
  };
  await activateExtension(page, fakeHost());
  assert.ok(wideChat(page));
  assert.match(String(errors.mock.calls[0].arguments[0]), /Menu broke/);

  // So do changes from another tab, and from the page.
  await page.changeSettings({ wideChat: false });
  assert.equal(wideChat(page), null);
  page.mutate();
  await flush();
  assert.ok(errors.mock.calls.length >= 3);
});

test('a badge API that throws at once leaves the rest working', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const page = setupPage(t, {
    url: `https://canvas.test/conversations/${A}`,
    settings: { tabStatus: true, wideChat: true },
  });
  page.window.navigator.setAppBadge = () => {
    throw new Error('Badges unavailable');
  };
  await activateExtension(page, fakeHost({ statuses: { [A]: 'waiting_for_confirmation' } }));
  assert.ok(wideChat(page));
  assert.equal(errors.mock.callCount(), 0);
});

test('failing to start stops what started, and passes the error on', async (t) => {
  const page = setupPage(t, { url: 'https://canvas.test/apps', body: MENU, settings: { wideChat: true } });
  const host = fakeHost();
  // Every listener the app adds while starting, until it's removed.
  const live = new Set();
  let starting = false;
  let added = 0;
  for (const target of [page.window, page.document]) {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    const id = (type, listener, options) =>
      `${target === page.window}:${type}:${typeof options === 'boolean' ? options : !!options?.capture}`;
    target.addEventListener = (type, listener, options) => {
      // The app's storage listener, after every feature started, fails.
      if (type === 'storage') throw new Error('No storage events');
      // Not jsdom's own, which its selector engine adds.
      if (starting && !new Error().stack.includes('node_modules')) {
        live.add([id(type, listener, options), listener]);
        added += 1;
      }
      add(type, listener, options);
    };
    target.removeEventListener = (type, listener, options) => {
      for (const key of live) {
        if (key[0] === id(type, listener, options) && key[1] === listener) live.delete(key);
      }
      remove(type, listener, options);
    };
  }

  const { activate } = await import('../extension.js?load=failing');
  starting = true;
  assert.throws(() => activate(host), /No storage events/);
  starting = false;
  await flush();
  assert.ok(added > 0);
  assert.deepEqual([...live].map(([key]) => key), []);
  assert.equal(host.pages.size, 0);
  assert.equal(page.window[Symbol.for('openhands-extras')], undefined);
  // Nothing runs on afterwards.
  page.mutate();
  await flush();
  assert.equal(page.document.querySelector('[data-testid="sidebar-extensions-extras"]'), null);
  assert.equal(wideChat(page), null);
});
