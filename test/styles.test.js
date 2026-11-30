import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  activateExtension,
  cssRules,
  fakeHost,
  flush,
  openSettings,
  setupPage,
  start,
  styleRule,
} from './helpers.js';

// The switches that are only a style.

describe('Wide chat', () => {
  const BODY = `<div data-agent-server-ui>
    <div id="thread" class="w-full min-w-0 max-w-200 h-full flex flex-col min-h-0"></div>
    <div id="settings" class="mx-auto flex w-full min-w-0 max-w-200 flex-col gap-6"></div>
  </div>`;

  const wideSelector = (document) =>
    document
      .getElementById('openhands-extras-wide-chat')
      ?.textContent.split('{')[0]
      .trim();

  test('is off by default', async (t) => {
    const { page } = await start(t, { body: BODY });

    assert.equal(wideSelector(page.document), undefined);
  });

  test('widens the chat thread but not other max-w-200 columns', async (t) => {
    const page = setupPage(t, { body: BODY, settings: { wideChat: true } });
    const dispose = await activateExtension(page, fakeHost());

    const selector = wideSelector(page.document);
    assert.ok(page.document.getElementById('thread').matches(selector));
    assert.ok(!page.document.getElementById('settings').matches(selector));

    dispose();
    assert.equal(wideSelector(page.document), undefined);
  });
});

describe('Focused new chat', () => {
  // Canvas's new chat page (HomeChatLauncher), before and while a chat starts.
  const launcher = (id, starting) => `
    <div id="${id}" data-testid="home-chat-launcher" class="flex w-full flex-col items-center ${starting ? 'h-full min-h-0 py-4' : 'pt-[max(4rem,28vh)] pb-10'}">
      <div class="flex w-full max-w-200 flex-col gap-4 md:px-4">
        <div id="${id}-title" class="flex w-full justify-center">
          <div class="flex w-full flex-col items-center gap-2 py-2">
            <h1>What do you want to work on?</h1>
            <p data-testid="home-header-subtitle">Investigate, implement, debug, test, review, or automate work across your codebase.</p>
          </div>
        </div>
        <div id="${id}-toggle" class="flex w-full justify-center"><div>Chat | Automate</div></div>
        <div id="${id}-input" class="w-full"><div data-testid="chat-input"></div></div>
      </div>
    </div>`;
  const BODY = launcher('home') + launcher('starting', true);

  const rules = (page) => cssRules(page, 'openhands-extras-focused-new-chat');
  const ruleFor = (page, id) => styleRule(page, 'openhands-extras-focused-new-chat', id);

  test('Focused new chat is off by default', async (t) => {
    const { page } = await start(t, { body: BODY });

    assert.deepEqual(rules(page), []);
  });

  test("hides the heading and tagline, leaving the page's layout as Canvas has it", async (t) => {
    const page = setupPage(t, { body: BODY, settings: { focusedNewChat: true } });
    const dispose = await activateExtension(page, fakeHost());

    assert.equal(ruleFor(page, 'home-title').style.display, 'none');
    for (const id of ['home', 'starting', 'home-toggle', 'home-input']) {
      assert.equal(ruleFor(page, id), undefined, id);
    }

    dispose();
    assert.deepEqual(rules(page), []);
  });
});

describe('Sidebar switches', () => {
  // Canvas's sidebar, as it renders on wide screens and in the phone drawer:
  // its nav, starting with the Search commands button, and its footer,
  // starting with the version tile while there's a new version.
  const sidebar = (id, attributes) => `
    <aside ${attributes} class="relative flex flex-col min-h-0">
      <div class="flex min-h-0 flex-1 flex-col">
        <nav id="${id}-nav" class="flex flex-col gap-0.5 w-full shrink-0 items-stretch pr-2.5">
          <button type="button" id="${id}-search" data-testid="command-menu-trigger" aria-label="Search commands" class="flex h-9 min-h-9 min-w-0 items-center rounded-md text-sm leading-5 w-full gap-2 px-2.5 overflow-hidden group justify-between border border-border-subtle bg-surface/50"><span class="flex min-w-0 items-center gap-2"><span class="flex h-9 w-4.5 shrink-0 items-center justify-center text-muted" aria-hidden="true"><svg class="lucide lucide-search"></svg></span><span class="min-w-0 truncate">Search commands</span></span><kbd class="rounded-md border border-border bg-black/20 px-1.5 py-0.5 command-menu-trigger-hint font-semibold uppercase text-text-dim">Ctrl+K</kbd></button>
          <a id="${id}-new-chat" data-testid="sidebar-conversations-link" href="/conversations" class="flex h-9 min-h-9">New Chat</a>
        </nav>
        <div id="${id}-footer" class="flex flex-col items-stretch max-w-none box-border shrink-0 gap-2 -ml-2.5 w-[calc(100%+0.625rem)] border-t border-border pt-2 px-2.5">
          <button type="button" id="${id}-update" data-testid="agent-canvas-version-tile" aria-label="Open Agent Canvas version details" class="flex w-full items-center gap-3 rounded-md border border-border bg-base-secondary px-3 py-2 text-left"><span class="min-w-0 flex-1"><span class="block truncate text-sm font-semibold leading-5 text-contrast">New Version Available</span><span class="flex min-w-0 items-center gap-1.5 truncate text-xs leading-5"><span class="text-muted">Version</span><span class="truncate text-contrast">1.2.0</span></span></span><svg class="lucide lucide-circle-arrow-up size-5 shrink-0" aria-hidden="true"></svg></button>
          <div id="${id}-backend" class="relative flex items-center gap-2 w-full"><div data-testid="backend-selector"></div></div>
        </div>
      </div>
    </aside>`;
  const BODY =
    sidebar('wide', 'aria-label="Sidebar navigation"') +
    sidebar('drawer', 'aria-label="Sidebar navigation" data-testid="sidebar-mobile-drawer"');
  const STYLES = {
    hideCommandSearch: 'openhands-extras-hide-command-search',
    hideUpdateNotice: 'openhands-extras-hide-update-notice',
  };
  const hidden = (page, style, id) => styleRule(page, style, id)?.style.display === 'none';
  const UNTOUCHED = ['nav', 'new-chat', 'footer', 'backend'];

  test('the sidebar switches are off by default', async (t) => {
    const { page } = await start(t, { body: BODY });

    for (const id of Object.values(STYLES)) assert.equal(page.document.getElementById(id), null, id);
  });

  test('Hide command search hides only the Search commands button', async (t) => {
    const page = setupPage(t, { body: BODY, settings: { hideCommandSearch: true } });
    const dispose = await activateExtension(page, fakeHost());

    for (const where of ['wide', 'drawer']) {
      assert.ok(hidden(page, STYLES.hideCommandSearch, `${where}-search`), where);
      for (const id of [...UNTOUCHED, 'update']) {
        assert.equal(styleRule(page, STYLES.hideCommandSearch, `${where}-${id}`), undefined, id);
      }
    }
    assert.equal(page.document.getElementById(STYLES.hideUpdateNotice), null);

    dispose();
    assert.equal(page.document.getElementById(STYLES.hideCommandSearch), null);
  });

  test('Hide update notice hides only the version tile', async (t) => {
    const { page } = await start(t, { body: BODY, settings: { hideUpdateNotice: true } });

    for (const where of ['wide', 'drawer']) {
      assert.ok(hidden(page, STYLES.hideUpdateNotice, `${where}-update`), where);
      for (const id of [...UNTOUCHED, 'search']) {
        assert.equal(styleRule(page, STYLES.hideUpdateNotice, `${where}-${id}`), undefined, id);
      }
    }
    assert.equal(page.document.getElementById(STYLES.hideCommandSearch), null);

    await page.changeSettings({});
    assert.equal(page.document.getElementById(STYLES.hideUpdateNotice), null);
  });
});

describe('Mobile fixes', () => {
  // Canvas's ModalBackdrop and ManifestSubpageLayout, its shell, a button it
  // shows on hover, a conversation's hover preview, as they render, and this
  // app's own shortcuts list, which is styled on its own.
  const BODY = `
    <div id="shell" data-testid="root-layout" class="h-screen flex flex-col md:flex-row overflow-hidden p-0"></div>
    <div class="group"><button id="hover-button" class="opacity-0 group-hover:opacity-100">Remove</button></div>
    <div id="preview-tooltip" class="max-w-none overflow-visible rounded-xl border border-border bg-base-secondary p-0 text-contrast shadow-xl"><div data-testid="conversation-card-preview"></div></div>
    <div id="modal" role="dialog" aria-modal="true" tabindex="-1" class="fixed inset-0 flex items-center justify-center outline-none z-60">
      <div class="fixed inset-0 bg-black opacity-60"></div>
      <div id="frame" class="relative"><div id="body" class="w-96"></div></div>
    </div>
    <aside id="drawer" data-testid="sidebar-mobile-drawer" class="fixed inset-y-0 left-0 z-50 flex w-[min(300px,85vw)] flex-col"></aside>
    <nav data-testid="automations-navbar-mobile" class="lg:hidden flex gap-1 overflow-x-auto"><a id="tab" href="/automations">Dashboard</a></nav>
    <div id="openhands-extras-shortcuts"><div role="dialog" aria-modal="true" class="relative"></div></div>
    <div role="dialog" aria-modal="true" class="fixed inset-0 z-70 flex items-start justify-center px-3">
      <button class="absolute inset-0 cursor-default"></button>
      <div id="command-menu" class="relative overflow-hidden rounded-2xl"></div>
    </div>`;

  const rules = (page) => cssRules(page, 'openhands-extras-mobile-fixes');
  const styled = (page, id) =>
    rules(page).some((rule) => page.document.getElementById(id).matches(rule.selectorText));

  test('Mobile fixes are off by default', async (t) => {
    const { page } = await start(t, { body: BODY });

    assert.deepEqual(rules(page), []);
  });

  test("keeps Canvas's dialogs on screen, the Automate tabs at their width, and the sidebar full width", async (t) => {
    const { page } = await start(t, { body: BODY, settings: { mobileFixes: true } });

    for (const id of ['frame', 'body', 'tab', 'drawer', 'shell', 'hover-button', 'preview-tooltip']) {
      assert.ok(styled(page, id), id);
    }
    const shell = rules(page).find((rule) => page.document.getElementById('shell').matches(rule.selectorText));
    assert.equal(shell.style.getPropertyValue('height'), '100dvh');
    const drawer = rules(page).find((rule) => page.document.getElementById('drawer').matches(rule.selectorText));
    assert.equal(drawer.style.getPropertyValue('width'), '100%');
    assert.ok(!styled(page, 'modal'));
    assert.ok(!styled(page, 'command-menu'), "Canvas's command menu has its own layout");
    assert.match(
      page.document.getElementById('openhands-extras-mobile-fixes').textContent,
      /@media not all and \(min-width: 48rem\)/,
    );
    assert.match(
      page.document.getElementById('openhands-extras-mobile-fixes').textContent,
      /@media \(hover: none\)/,
    );
    assert.ok(
      ![...page.document.querySelectorAll('#openhands-extras-shortcuts *')].some((element) =>
        rules(page).some((rule) => element.matches(rule.selectorText)),
      ),
    );

    await page.changeSettings({});
    assert.deepEqual(rules(page), []);
  });
});

describe('Accessibility switches', () => {
  // Canvas's markup: a link it underlines only on hover, a sidebar row, an
  // icon button, and plain text.
  const BODY = `
    <a id="hover-link" href="/docs" class="text-link hover:underline">Docs</a>
    <a id="row" href="/conversations" class="flex h-9 min-h-9 items-center">New chat</a>
    <button id="icon" aria-label="Close" class="h-7 w-7"></button>
    <span id="text">Text</span>`;
  const STYLES = {
    reduceMotion: 'openhands-extras-reduce-motion',
    clearFocus: 'openhands-extras-clear-focus',
    biggerTapTargets: 'openhands-extras-bigger-tap-targets',
  };

  test('the accessibility switches are off by default', async (t) => {
    const { page } = await start(t, { body: BODY });

    for (const id of Object.values(STYLES)) assert.equal(page.document.getElementById(id), null, id);
  });

  test('Reduce motion ends every animation and transition at once', async (t) => {
    const { page } = await start(t, { body: BODY, settings: { reduceMotion: true } });

    const rule = styleRule(page, STYLES.reduceMotion, 'text');
    assert.equal(rule.style.getPropertyValue('animation-duration'), '0.01ms');
    assert.equal(rule.style.getPropertyPriority('transition-duration'), 'important');
  });

  test('Clear links and focus underlines hover-only links and rings focus', async (t) => {
    const { page } = await start(t, { body: BODY, settings: { clearFocus: true } });

    assert.equal(
      styleRule(page, STYLES.clearFocus, 'hover-link').style.getPropertyValue('text-decoration-line'),
      'underline',
    );
    assert.ok(cssRules(page, STYLES.clearFocus).some((rule) => rule.selectorText === ':focus-visible'));
  });

  test('Bigger tap targets sizes controls on touch screens only', async (t) => {
    const page = setupPage(t, { body: BODY, settings: { biggerTapTargets: true } });
    const dispose = await activateExtension(page, fakeHost());

    assert.match(
      page.document.getElementById(STYLES.biggerTapTargets).textContent,
      /@media \(pointer: coarse\)/,
    );
    for (const id of ['row', 'icon']) {
      assert.ok(styleRule(page, STYLES.biggerTapTargets, id), id);
    }
    assert.ok(
      cssRules(page, STYLES.biggerTapTargets).some(
        (rule) =>
          page.document.getElementById('icon').matches(rule.selectorText) &&
          rule.style.getPropertyValue('min-width') === '2.75rem',
      ),
    );
    assert.equal(styleRule(page, STYLES.biggerTapTargets, 'text'), undefined);

    dispose();
    assert.equal(page.document.getElementById(STYLES.biggerTapTargets), null);
  });
});

describe('Font size', () => {
  const SETTINGS_URL = 'https://canvas.test/extensions/openhands-app-extras/settings';
  const style = (page) => page.document.getElementById('openhands-extras-font-size')?.textContent;
  const select = (page) => page.document.querySelector('[data-testid="extras-fontSize-select"]');
  function choose(page, value) {
    select(page).value = value;
    select(page).dispatchEvent(new page.window.Event('change', { bubbles: true }));
  }

  test('Font size starts at the default, leaving the page alone', async (t) => {
    const page = setupPage(t, { url: SETTINGS_URL });
    await openSettings(page);

    assert.equal(style(page), undefined);
    assert.equal(select(page).value, 'default');
    assert.equal(select(page).labels[0].textContent, 'Font size');
    assert.deepEqual(
      [...select(page).options].map((option) => option.textContent),
      ['Smallest', 'Smaller', 'Small', 'Default', 'Large', 'Larger', 'Largest'],
    );
  });

  test("scales the page's root font size, and saves the choice", async (t) => {
    const page = setupPage(t, { url: SETTINGS_URL });
    await openSettings(page);

    choose(page, 'larger');
    await flush();
    assert.equal(style(page), 'html { font-size: 125%; }');
    assert.equal(JSON.parse(page.window.localStorage.getItem('openhands-extras:settings')).fontSize, 'larger');

    choose(page, 'smallest');
    await flush();
    assert.equal(style(page), 'html { font-size: 75%; }');

    choose(page, 'default');
    await flush();
    assert.equal(style(page), undefined);
  });

  test('applies a saved size on load, and ignores one it does not know', async (t) => {
    const page = setupPage(t, { settings: { fontSize: 'small' } });
    const dispose = await activateExtension(page, fakeHost());
    assert.equal(style(page), 'html { font-size: 93.75%; }');

    await page.changeSettings({ fontSize: 'enormous' });
    assert.equal(style(page), undefined);

    await page.changeSettings({ fontSize: 'largest' });
    dispose();
    assert.equal(style(page), undefined);
  });

  test('Reset settings puts the size back', async (t) => {
    const page = setupPage(t, { url: SETTINGS_URL, settings: { fontSize: 'large' } });
    await openSettings(page);
    page.document.querySelector('[data-testid="extras-reset-settings"]').click();
    await flush();

    assert.equal(style(page), undefined);
    assert.equal(select(page).value, 'default');
  });
});
