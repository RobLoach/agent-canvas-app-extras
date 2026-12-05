import { test } from 'node:test';
import assert from 'node:assert/strict';
import { A, COUNT_PATH, start } from './helpers.js';

const statusChecks = (host) => host.requests.filter((path) => path !== COUNT_PATH);
const counts = (host) => host.requests.filter((path) => path === COUNT_PATH);

const openA = (t, settings, status) =>
  start(t, { path: `/conversations/${A}`, settings, statuses: { [A]: status } });

test('polls every 10 seconds while a run is going', async (t) => {
  const { page, host } = await openA(t, { tabStatus: true }, 'running');
  assert.equal(statusChecks(host).length, 1);

  await page.wait(10_000);
  assert.equal(statusChecks(host).length, 2);
});

test('stops polling once nothing is running', async (t) => {
  const { page, host } = await openA(t, { notifications: true }, 'running');
  host.statuses[A] = 'finished';
  await page.wait(10_000);
  const requests = host.requests.length;

  await page.wait(60 * 60 * 1000);
  assert.equal(host.requests.length, requests);
});

test('refreshes the waiting count every 10 seconds while counting', async (t) => {
  const { page, host } = await openA(t, { tabStatus: true }, 'idle');
  assert.equal(counts(host).length, 1);

  await page.wait(10_000);
  assert.equal(counts(host).length, 2);
});

test('does not poll an idle conversation', async (t) => {
  const { page, host } = await openA(t, { notifications: true }, 'idle');

  await page.wait(60 * 60 * 1000);
  assert.equal(host.requests.length, 1);
});

test('checks at most every 10 seconds, catching up after the gap', async (t) => {
  const { page, host } = await openA(t, { notifications: true }, 'idle');
  page.mutate();
  page.mutate();
  await page.wait(5_000);
  assert.equal(host.requests.length, 1);

  await page.wait(5_000);
  assert.equal(host.requests.length, 2, 'one check for both changes');
});

test('does not check at all while no status switch is on', async (t) => {
  const { page, host } = await openA(t, { wideChat: true }, 'running');
  page.returnToTab();
  await page.check();
  await page.wait(60 * 60 * 1000);
  assert.deepEqual(host.requests, []);
});

test('only checks at once for switches that need statuses', async (t) => {
  const { page, host } = await openA(t, { notifications: true }, 'idle');
  await page.changeSettings({ notifications: true, wideChat: true });
  await page.changeSettings({ notifications: true, wideChat: true, responsiveTables: true });
  assert.equal(host.requests.length, 1);

  await page.changeSettings({ notifications: true, wideChat: true, tabStatus: true });
  assert.deepEqual(host.requests.slice(1).sort(), [COUNT_PATH, `/api/conversations?ids=${A}`].sort());
});

test('a status switch turned on while a check waits out the gap checks once', async (t) => {
  const { page, host } = await openA(t, { notifications: true }, 'idle');
  await page.wait(1000);
  page.mutate();
  await page.wait(0);
  await page.changeSettings({ notifications: true, tabStatus: true });
  assert.equal(statusChecks(host).length, 2);

  await page.wait(9_000);
  assert.equal(statusChecks(host).length, 2, 'not again when the gap is up, before the next poll');
});

test('fetches statuses and the waiting count together while a run is going', async (t) => {
  const { page, host } = await openA(t, { tabStatus: true }, 'running');
  for (let check = 0; check < 3; check++) await page.wait(10_000);
  assert.equal(statusChecks(host).length, 4, 'statuses every 10 seconds');
  assert.equal(counts(host).length, 4, 'the count with them');
});

test('fetches the count at once when a run it follows starts waiting', async (t) => {
  const { page, host } = await openA(t, { tabStatus: true }, 'running');
  host.statuses[A] = 'waiting_for_confirmation';
  await page.check();
  assert.equal(counts(host).length, 2);
  assert.equal(page.badge, 1);
});

test('checks as often as Check for changes every says', async (t) => {
  const { page, host } = await openA(t, { tabStatus: true, checkInterval: '1m' }, 'running');
  await page.wait(30_000);
  assert.equal(statusChecks(host).length, 1);
  await page.wait(30_000);
  assert.equal(statusChecks(host).length, 2);

  // A shorter interval checks at once, then polls at it.
  await page.changeSettings({ tabStatus: true, checkInterval: '5s' });
  assert.equal(statusChecks(host).length, 3);
  await page.wait(5_000);
  assert.equal(statusChecks(host).length, 4);
});

test('never checks while Check for changes every is Disabled', async (t) => {
  const { page, host } = await openA(t, { tabStatus: true }, 'running');
  const before = statusChecks(host).length;
  await page.changeSettings({ tabStatus: true, checkInterval: 'off' });
  await page.wait(60_000);
  assert.equal(statusChecks(host).length, before);

  // Turning it back on checks at once.
  await page.changeSettings({ tabStatus: true, checkInterval: '10s' });
  assert.equal(statusChecks(host).length, before + 1);
});

test('checks less often while the Agent Server is unreachable, and as before once it is back', async (t) => {
  const { page, host } = await openA(t, { tabStatus: true }, 'running');
  const { request } = host.agentServer;
  let fail = true;
  host.agentServer.request = async (options) => {
    if (!fail) return request(options);
    host.requests.push(options.path);
    throw new Error('Offline');
  };
  // Each failure doubles the wait: 20, 40, then 80 seconds.
  const at = [];
  let requests = statusChecks(host).length;
  for (let second = 1; second <= 140; second++) {
    await page.wait(1000);
    if (statusChecks(host).length > requests) at.push(second);
    requests = statusChecks(host).length;
  }
  assert.deepEqual(at, [10, 30, 70]);

  // Up to five minutes at most.
  for (let wait = 0; wait < 4; wait++) await page.wait(5 * 60 * 1000);
  requests = statusChecks(host).length;
  await page.wait(4 * 60 * 1000);
  assert.equal(statusChecks(host).length, requests);
  await page.wait(60 * 1000);
  assert.equal(statusChecks(host).length, requests + 1);

  // The first check that gets through polls every 10 seconds again.
  fail = false;
  await page.wait(5 * 60 * 1000);
  requests = statusChecks(host).length;
  await page.wait(10_000);
  assert.equal(statusChecks(host).length, requests + 1);
});
