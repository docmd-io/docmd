/**
 * Coverage map. Every threads mutation now lands in the caller's draft journal
 * instead of the markdown, so the old immediate-write cases became drafts cases:
 *
 *  - "add-thread creates a thread", "add-comment appends"          → "add-thread and add-comment draft..."
 *  - "get-threads reads the threads of the fixture page"            → "get-threads returns published threads plus the caller's own drafts"
 *  - "edit-comment", "delete-comment", "delete-thread",
 *    "resolve-thread", "toggle-reaction"                            → "mutations on published and drafted targets" (table)
 *  - delete-comment on a drafted comment, replies, first comment    → "deleting a drafted comment removes its drafted replies" and "deleting a drafted first comment removes the thread"
 *  - "add-thread with an anchor wraps the quote in highlight
 *    markup", "add-thread anchor does not match text inside the
 *    threads block", "delete-thread removes the highlight markup"   → moved to publish: tests/reviews.test.ts, "applyOps places marks…" and "applyOps removes…"
 *  - input validation, threads/<code> prefixes                      → kept
 *  - plugin surface                                                 → kept, plus the sixteen action names
 */
import { test, mock, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { safePath } from '@docmd/utils';
import { tempProject, makeCtx, MarkdownIt, failingReset, snapshotTree, type TempProject, type TestCtx } from './helpers.ts';
import { actions } from '../src/plugin/actions.ts';
import { createDraftStore, slug } from '../src/plugin/drafts.ts';
import { createLock, createNoGitSync } from '../src/plugin/lock.ts';
import { publish } from '../src/plugin/reviews.ts';
import * as plugin from '../src/index.ts';
import { ThreadsError } from '../src/plugin/errors.ts';
import type { Thread, Comment, DraftOp, Journal, Reaction, WhoAmI } from '../src/types.ts';

let project: TempProject;
let docsRoot: string;
before(() => {
  mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T12:00:00Z') });
  project = tempProject();
  docsRoot = path.join(project.root, 'docs');
});
after(() => {
  mock.timers.reset();
  project.cleanup();
});
afterEach(() => {
  mock.timers.tick(60_000); // the clock is frozen: a fresh rate-limit window per test, as this file's same-author adds share one
});
beforeEach(() => {
  project.reset();
  fs.rmSync(path.join(docsRoot, '.threads'), { recursive: true, force: true });
});

const ALICE = { author: 'Alice', authorKey: 'alice' };
const BOB = { author: 'Bob', authorKey: 'bob' };
const journalPath = (key: string) => path.join(docsRoot, '.threads', 'drafts', `${slug(key)}.json`);
const readJson = (p: string) => JSON.parse(fs.readFileSync(safePath(path.dirname(p), path.basename(p)), 'utf8'));
const journalOps = (key: string): DraftOp[] => readJson(journalPath(key)).ops;

type Handler = (payload: Record<string, unknown>, ctx: TestCtx) => Promise<unknown>;
/** Call an action like the dispatcher does. */
async function call<T = unknown>(name: string, payload: Record<string, unknown>, extra: Partial<TestCtx> = {}) {
  const handler = (actions as unknown as Record<string, Handler>)[name];
  assert.ok(handler, `Unknown action: ${name}`);
  const ctx = makeCtx(project.root, { config: { src: 'docs' }, ...extra });
  return { result: (await handler(payload, ctx)) as T, ctx };
}
const as = (who: Record<string, string>, payload: Record<string, unknown>) => ({ file: project.file, ...who, ...payload });

const addThread = async (who = ALICE, body = 'draft thread') =>
  (await call<Thread>('threads:add-thread', as(who, { body }))).result;
const addComment = async (threadId: string, extra: Record<string, unknown> = {}, who = ALICE) =>
  (await call<Comment>('threads:add-comment', as(who, { threadId, body: 'draft reply', ...extra }))).result;
const getThreads = async (payload: Record<string, unknown>, extra: Partial<TestCtx> = {}) =>
  (await call<Thread[]>('threads:get-threads', { file: project.file, ...payload }, extra)).result;

test('add-thread and add-comment draft without touching the markdown', async () => {
  const before = fs.readFileSync(safePath(project.root, project.file));
  const { result: thread, ctx: threadCtx } = await call<Thread>('threads:add-thread', as(ALICE, { body: 'draft thread' }));
  const { result: comment, ctx } = await call<Comment>('threads:add-comment', as(ALICE, { threadId: 't-thread1', parentId: 'c1-1', body: 'reply' }));

  assert.deepEqual(fs.readFileSync(safePath(project.root, project.file)), before);
  assert.deepEqual([threadCtx.source._modified, ctx.source._modified], [false, false]);
  assert.match(thread.id, /^t-[0-9a-f]{8}$/);
  assert.match(comment.id, /^c-[0-9a-f]{8}$/);

  const ops = journalOps('alice');
  assert.equal(ops.length, 2);
  assert.deepEqual(ops[0], {
    kind: 'add-thread', opId: ops[0].opId, at: '2026-03-10T12:00:00.000Z', file: project.file,
    threadId: thread.id, commentId: thread.comments[0].id, anchor: null, body: 'draft thread',
  });
  assert.deepEqual(ops[1], {
    kind: 'add-comment', opId: ops[1].opId, at: '2026-03-10T12:00:00.000Z', file: project.file,
    threadId: 't-thread1', commentId: comment.id, parentId: 'c1-1', body: 'reply',
  });
  assert.equal(thread.comments[0].author, 'Alice');
  assert.equal(thread.comments[0].date, '2026-03-10');
  assert.equal(comment.parent_id, 'c1-1');
  assert.deepEqual(Object.keys(readJson(journalPath('alice'))).sort(), ['mode', 'ops', 'review', 'version']);
});

test('add-thread keeps only the anchor fields the client sent, typed', async () => {
  const sent = { quote: 'inline', prefix: 'a ', suffix: 5, selector: null, offset: 7, extra: 'dropped', blockText: 'whole block' };
  await call('threads:add-thread', as(ALICE, { body: 'x', anchor: sent }));
  await call('threads:add-thread', as(ALICE, { body: 'y', anchor: { quote: '' } }));
  const [withAnchor, without] = journalOps('alice') as Array<DraftOp & { anchor: unknown }>;
  assert.deepEqual(withAnchor.anchor, { quote: 'inline', prefix: 'a ', suffix: null, selector: null, offset: 7, blockText: 'whole block' });
  assert.equal(without.anchor, null);
});

// Depends on e2e/fixtures/playground-index.md: update together if that fixture's threads change.
test("get-threads returns published threads plus the caller's own drafts", async () => {
  const thread = await addThread();
  const reply = await addComment('t-thread2');
  const ids = (ts: Thread[]) => ts.map((t) => t.id);

  const mine = await getThreads(ALICE);
  assert.deepEqual(ids(mine), ['t-thread1', 't-thread2', 't-thread3', thread.id]);
  assert.deepEqual(mine[1].comments.map((c) => c.id), ['c2-1', reply.id]);
  assert.deepEqual(await getThreads(ALICE), mine, 'read back from disk, same result');

  for (const other of [BOB, {}]) {
    const theirs = await getThreads(other);
    assert.deepEqual(ids(theirs), ['t-thread1', 't-thread2', 't-thread3']);
    assert.deepEqual(theirs[0].comments.map((c) => c.author), ['Alice', 'Bob']);
    assert.equal(theirs[2].resolved_by, 'Alice');
    assert.equal(theirs[1].comments.length, 1);
  }
});

test('get-threads renders bodyHtml only for journal-sourced bodies', async () => {
  const fenced = 'Hello **bold** <script>alert(1)</script>\n\n```js\nconst a = 1;\n```';
  const draft = await addThread(ALICE, fenced);
  await call('threads:edit-comment', as(ALICE, { threadId: 't-thread1', commentId: 'c1-1', body: 'edited *text*' }));

  const mine = await getThreads(ALICE);
  const published = mine.find((t) => t.id === 't-thread1')!;
  const [edited, untouched] = published.comments;
  assert.equal(edited.pendingEdit, true);
  assert.match(edited.bodyHtml!, /<em>text<\/em>/);
  assert.equal(Object.hasOwn(untouched, 'bodyHtml'), false, 'an unchanged published comment has no bodyHtml');
  assert.equal(Object.hasOwn(untouched, 'pendingEdit'), false);

  const html = mine.find((t) => t.id === draft.id)!.comments[0].bodyHtml!;
  assert.match(html, /<strong>bold<\/strong>/);
  assert.doesNotMatch(html, /<script\b/i, 'raw HTML is escaped');
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /class="hljs"/, 'fenced code goes through the code highlighter');
  assert.match(html, /hljs-/);

  // Nobody else sees the draft or the edit, so there is nothing to render for them.
  for (const other of [BOB, {}]) {
    const theirs = await getThreads(other);
    assert.deepEqual(theirs.flatMap((t) => t.comments).filter((c) => 'bodyHtml' in c || 'pendingEdit' in c), []);
  }
});

test('get-threads on a file without threads returns [] and does not write', async () => {
  fs.writeFileSync(safePath(project.root, project.file), '# Plain\n');
  const { result, ctx } = await call<Thread[]>('threads:get-threads', as(ALICE, {}));
  assert.deepEqual(result, []);
  assert.equal(ctx.source._modified, false);
  assert.equal(fs.existsSync(path.join(docsRoot, '.threads', 'drafts')), false);
});

test('get-threads returns threads from every top-level threads block', async () => {
  fs.writeFileSync(safePath(project.root, project.file), `# Split page

::: threads
  ::: thread t-first
    ::: comment c-first "Alice" "2026-01-01"
      First
    :::
  :::
:::

Discussion for the next section.

::: threads
  ::: thread t-second
    ::: comment c-second "Bob" "2026-01-02"
      Second
    :::
  :::
:::
`);
  assert.deepEqual((await getThreads({})).map((t) => t.id), ['t-first', 't-second']);
  const reply = await addComment('t-second');
  assert.equal((await getThreads(ALICE)).find((t) => t.id === 't-second')?.comments[1].id, reply.id);
});

/** A published target and a drafted one for each of the five handlers. */
interface Row {
  name: string;
  action: string;
  published: (extra?: Record<string, unknown>) => Record<string, unknown>;
  /** From a fresh drafted thread t (first comment c) and a drafted reply r. */
  drafted: (t: Thread, r: Comment) => Record<string, unknown>;
  /** Kinds in the journal after the call on a published target (journal holds one unrelated op beforehand). */
  kind: string;
  /** After the call on a drafted target: the check on ops (count is unchanged unless `shrinks`). */
  check: (ops: DraftOp[], t: Thread, r: Comment) => void;
  shrinks?: number;
}
const rows: Row[] = [
  {
    name: 'edit-comment', action: 'threads:edit-comment', kind: 'edit-comment',
    published: () => ({ threadId: 't-thread1', commentId: 'c1-2', body: 'edited' }),
    drafted: (t, r) => ({ threadId: t.id, commentId: r.id, body: 'edited' }),
    check: (ops, _t, r) => assert.equal((ops.find((o) => o.kind === 'add-comment' && o.commentId === r.id) as { body: string }).body, 'edited'),
  },
  {
    name: 'delete-comment', action: 'threads:delete-comment', kind: 'delete-comment',
    published: () => ({ threadId: 't-thread1', commentId: 'c1-2' }),
    drafted: (t, r) => ({ threadId: t.id, commentId: r.id }),
    check: (ops, _t, r) => assert.ok(!ops.some((o) => 'commentId' in o && o.commentId === r.id)),
    shrinks: 1,
  },
  {
    name: 'delete-thread', action: 'threads:delete-thread', kind: 'delete-thread',
    published: () => ({ threadId: 't-thread2' }),
    drafted: (t) => ({ threadId: t.id }),
    check: (ops, t) => assert.ok(!ops.some((o) => o.threadId === t.id)),
    shrinks: 2,
  },
  {
    name: 'resolve-thread', action: 'threads:resolve-thread', kind: 'resolve-thread',
    published: () => ({ threadId: 't-thread2' }),
    drafted: (t) => ({ threadId: t.id }),
    check: (ops) => assert.ok(!ops.some((o) => o.kind === 'resolve-thread')),
  },
  {
    name: 'toggle-reaction', action: 'threads:toggle-reaction', kind: 'toggle-reaction',
    published: () => ({ threadId: 't-thread1', commentId: 'c1-1', emoji: '👍' }),
    drafted: (t, r) => ({ threadId: t.id, commentId: r.id, emoji: '👍' }),
    check: (ops) => assert.ok(!ops.some((o) => o.kind === 'toggle-reaction')),
  },
];

for (const row of rows) {
  test(`${row.name}: a published target appends one op`, async () => {
    await addThread(); // one unrelated op
    const bytes = fs.readFileSync(safePath(project.root, project.file));
    const { ctx } = await call(row.action, as(ALICE, row.published()));
    assert.deepEqual(fs.readFileSync(safePath(project.root, project.file)), bytes, 'markdown untouched');
    assert.equal(ctx.source._modified, false);
    const ops = journalOps('alice');
    assert.equal(ops.length, 2);
    assert.equal(ops[1].kind, row.kind);
  });

  test(`${row.name}: a drafted target is changed in place`, async () => {
    const t = await addThread();
    const r = await addComment(t.id);
    // toggle-reaction and resolve-thread need a first op to cancel.
    if (row.name === 'toggle-reaction' || row.name === 'resolve-thread') {
      await call(row.action, as(ALICE, row.drafted(t, r)));
      assert.equal(journalOps('alice').length, 3, 'first call appends');
    }
    const count = journalOps('alice').length;
    await call(row.action, as(ALICE, row.drafted(t, r)));
    const ops = journalOps('alice');
    if (row.name === 'toggle-reaction' || row.name === 'resolve-thread') assert.equal(ops.length, count - 1, 'second call cancels the first');
    else assert.equal(ops.length, count - (row.shrinks ?? 0));
    row.check(ops, t, r);
  });
}

test('toggle-reaction returns the overlaid reactions and edit-comment the overlaid comment', async () => {
  const t = await addThread();
  const { result: reactions } = await call<Reaction[]>('threads:toggle-reaction', as(ALICE, { threadId: 't-thread1', commentId: 'c1-1', emoji: '🎉' }));
  assert.deepEqual(reactions, [{ emoji: '🎉', reactors: [{ key: 'alice', name: 'Alice' }] }]);
  const { result: edited } = await call<Comment>('threads:edit-comment', as(ALICE, { threadId: t.id, commentId: t.comments[0].id, body: 'v2' }));
  assert.deepEqual([edited.body, edited.author], ['v2', 'Alice']);
  const { result: resolved } = await call<Thread>('threads:resolve-thread', as(ALICE, { threadId: 't-thread1' }));
  assert.deepEqual([resolved.resolved, resolved.resolved_by, resolved.resolved_at], [true, 'Alice', '2026-03-10']);
});

/** A page whose one comment already carries `reactionLines` (inside its reactions block). */
const pageWithReactions = (reactionLines: string) => {
  fs.writeFileSync(safePath(project.root, project.file), `# Page

::: threads
  ::: thread t-rx
    ::: comment c-rx "Bob" "2026-01-01"
      Body

      ::: reactions
${reactionLines}
      :::
    :::
  :::
:::
`);
};
const react = (emoji: unknown, who: Record<string, string> = ALICE, extra: Partial<TestCtx> = {}) =>
  call<Reaction[]>('threads:toggle-reaction', as(who, { threadId: 't-rx', commentId: 'c-rx', emoji }), extra);
const config = (reactions: Record<string, unknown>): Partial<TestCtx> => ({ config: { src: 'docs', plugins: { threads: { reactions } } } });
const RESTRICTED = config({ emoji: ['👍', '🎉'], restricted: true });

test('toggle-reaction accepts exactly one emoji, in both modes; nothing else reaches the markdown', async () => {
  pageWithReactions('        - 👍 Bob {bob}');
  const modes: Array<[string, Partial<TestCtx>, Record<string, string>]> = [
    ['dev', {}, ALICE],
    ['serve', { mode: 'serve', caller: { identity: 'alice' } }, {}],
  ];
  for (const [mode, extra, who] of modes) {
    for (const bad of ['x', 'a,b', '👍,Mallory', '👍\n- 🎉 Mallory {m}', '👍\n', '👍👎', '👍 👎', ' 👍', 'ab👍', '', '   ', 5, null, ['👍'], { emoji: '👍' }]) {
      await assert.rejects(react(bad, who, extra), (e: Error) => e.message.startsWith('threads/invalid'), `${mode}: ${JSON.stringify(bad)}`);
    }
  }
  assert.equal(fs.existsSync(journalPath('alice')), false, 'a refused toggle records nothing');
});

test('toggle-reaction on an unrestricted site accepts any single emoji, skin-tone, flag and ZWJ sequences included', async () => {
  pageWithReactions('        - 👍 Bob {bob}');
  for (const emoji of ['🦄', '👍🏽', '🇧🇷', '👨‍👩‍👧', '1️⃣', '❤️']) {
    const { result } = await react(emoji);
    assert.deepEqual(result.find((r) => r.emoji === emoji)?.reactors, [{ key: 'alice', name: 'Alice' }], emoji);
  }
  assert.equal(journalOps('alice').length, 6);
});

test('toggle-reaction on a restricted site refuses unlisted emoji with threads/reaction-not-allowed and allows listed ones', async () => {
  pageWithReactions('        - 👍 Bob {bob}');
  await assert.rejects(react('🦄', ALICE, RESTRICTED), (e: Error) => e instanceof ThreadsError && e.code === 'reaction-not-allowed' && e.message.startsWith('threads/reaction-not-allowed:'));
  assert.equal(fs.existsSync(journalPath('alice')), false, 'nothing was recorded');
  const { result } = await react('🎉', ALICE, RESTRICTED);
  assert.deepEqual(result.map((r) => r.emoji), ['👍', '🎉']);
  // joining another person's reaction on an unlisted emoji is adding too
  pageWithReactions('        - 🦄 Bob {bob}');
  await assert.rejects(react('🦄', ALICE, RESTRICTED), /reaction-not-allowed/);
  // a malformed emoji is invalid before the list is consulted
  await assert.rejects(react('nope', ALICE, RESTRICTED), /^Error: threads\/invalid|threads\/invalid/);
});

test('a restricted site still lets the caller take back their own reaction on an emoji no longer listed', async () => {
  const fresh = () => fs.rmSync(path.join(docsRoot, '.threads'), { recursive: true, force: true });
  // by key
  pageWithReactions('        - 🦄 Bob {bob}, Alice {alice}');
  let { result } = await react('🦄', ALICE, RESTRICTED);
  assert.deepEqual(result, [{ emoji: '🦄', reactors: [{ key: 'bob', name: 'Bob' }] }]);
  // an old name-only entry with the caller's name
  fresh();
  pageWithReactions('        - 🦄 Alice, Bob {bob}');
  ({ result } = await react('🦄', ALICE, RESTRICTED));
  assert.deepEqual(result, [{ emoji: '🦄', reactors: [{ key: 'bob', name: 'Bob' }] }]);
  // a renamed caller: the stored name is the old one, the key matches
  fresh();
  pageWithReactions('        - 🦄 Alice Before {alice}');
  ({ result } = await react('🦄', ALICE, RESTRICTED));
  assert.deepEqual(result, []);
});

test('a restricted site treats another person with the caller\'s name as someone else', async () => {
  pageWithReactions('        - 🦄 Alice {alice-the-other}');
  await assert.rejects(react('🦄', ALICE, RESTRICTED), /reaction-not-allowed/);
});

test('a restricted site lets the caller cancel their own drafted toggle of an emoji that is no longer listed', async () => {
  pageWithReactions('        - 👍 Bob {bob}');
  const open = config({ emoji: ['👍'], restricted: false });
  await react('🦄', ALICE, open);
  assert.equal(journalOps('alice').length, 1);
  const { result } = await react('🦄', ALICE, RESTRICTED);
  assert.deepEqual(result.map((r) => r.emoji), ['👍'], 'the drafted reaction is gone from the view');
  assert.equal(journalOps('alice').length, 2, 'on a published comment the second toggle is a second op that undoes the first');
});

test('the same restricted rule holds under serve, keyed on the trusted identity', async () => {
  pageWithReactions('        - 🦄 Alice {alice}');
  const serve: Partial<TestCtx> = { ...RESTRICTED, mode: 'serve', caller: { identity: 'alice' } };
  await assert.rejects(react('🐙', {}, serve), /reaction-not-allowed/);
  const { result } = await react('🦄', {}, serve);
  assert.deepEqual(result, []);
});

test('generateScripts hands the client the reactions option, both fields', () => {
  const out = plugin.generateScripts({ src: 'docs' }, { reactions: { emoji: ['🎉', '🚀'], restricted: true } });
  assert.ok(out.bodyScriptsHtml.includes('"reactions":{"emoji":["🎉","🚀"],"restricted":true}'), out.bodyScriptsHtml);
});

test('deleting a drafted comment removes its drafted replies, transitively, and ops on them', async () => {
  const t = await addThread();
  const mid = await addComment(t.id);
  const leaf = await addComment(t.id, { parentId: mid.id });
  const sibling = await addComment(t.id);
  await call('threads:toggle-reaction', as(ALICE, { threadId: t.id, commentId: leaf.id, emoji: '👍' }));

  await call('threads:delete-comment', as(ALICE, { threadId: t.id, commentId: mid.id }));
  const ops = journalOps('alice');
  assert.deepEqual(ops.map((o) => o.kind), ['add-thread', 'add-comment']);
  assert.equal((ops[1] as { commentId: string }).commentId, sibling.id);
});

test('deleting a drafted first comment removes the thread and every op on it', async () => {
  const t = await addThread();
  await addComment(t.id);
  const keep = await addThread(ALICE, 'other');
  await call('threads:delete-comment', as(ALICE, { threadId: t.id, commentId: t.comments[0].id }));
  assert.deepEqual(journalOps('alice').map((o) => o.threadId), [keep.id]);
});

test('deleting a published comment or thread first drops the caller\'s earlier ops on it', async () => {
  await call('threads:edit-comment', as(ALICE, { threadId: 't-thread1', commentId: 'c1-2', body: 'x' }));
  await call('threads:toggle-reaction', as(ALICE, { threadId: 't-thread1', commentId: 'c1-2', emoji: '👍' }));
  await call('threads:delete-comment', as(ALICE, { threadId: 't-thread1', commentId: 'c1-2' }));
  assert.deepEqual(journalOps('alice').map((o) => o.kind), ['delete-comment']);

  await call('threads:resolve-thread', as(ALICE, { threadId: 't-thread2' }));
  await addComment('t-thread2');
  await call('threads:delete-thread', as(ALICE, { threadId: 't-thread2' }));
  assert.deepEqual(journalOps('alice').map((o) => o.kind), ['delete-comment', 'delete-thread']);
});

test('concurrent calls are one locked read-modify-write each', async () => {
  const t = await addThread();
  const toggle = () => call('threads:toggle-reaction', as(ALICE, { threadId: t.id, commentId: t.comments[0].id, emoji: '👍' }));
  await Promise.all([toggle(), toggle()]);
  assert.deepEqual(journalOps('alice').map((o) => o.kind), ['add-thread']);

});

const MUTATIONS: Array<[string, Record<string, unknown>]> = [
  ['threads:add-thread', { body: 'b' }],
  ['threads:add-comment', { threadId: 't-thread1', body: 'b' }],
  ['threads:edit-comment', { threadId: 't-thread1', commentId: 'c1-1', body: 'b' }],
  ['threads:delete-comment', { threadId: 't-thread1', commentId: 'c1-2' }],
  ['threads:delete-thread', { threadId: 't-thread3' }],
  ['threads:resolve-thread', { threadId: 't-thread2' }],
  ['threads:toggle-reaction', { threadId: 't-thread1', commentId: 'c1-1', emoji: '👍' }],
];

test('serve without a trusted identity refuses every write, with or without author; dev succeeds; reads work in both', async () => {
  const REFUSED: Array<[string, Record<string, unknown>]> = [
    ...MUTATIONS,
    ['threads:set-mode', { mode: 'collect' }],
    ['threads:update-review', { title: 'x', summary: 'y' }],
    ['threads:publish-review', {}],
    ['threads:discard-review', { reviewId: 'r-none' }],
    ['threads:upsert-author', { authorKey: 'zed', name: 'Zed' }],
  ];
  const tree = snapshotTree(docsRoot);
  const EMAIL = 'alice@example.com';
  const warn = console.warn; // the refusals log the once-per-process warning; keep it out of the test output
  console.warn = () => {};
  // No identity, then an e-mail-shaped one: each is refused first, before the payload is read, and nothing is written.
  for (const [identity, code] of [[null, 'no-identity'], [EMAIL, 'email-identity']] as const) {
    for (const [name, payload] of REFUSED) {
      const bare = name === 'threads:set-mode' || name === 'threads:update-review' || name === 'threads:discard-review' ? {} : payload; // no mode, no reviewId: the identity is still checked first
      for (const sent of [as(ALICE, payload), { file: project.file, ...bare }]) {
        await assert.rejects(
          call(name, sent, { mode: 'serve', caller: { identity } }),
          (e: unknown) => e instanceof ThreadsError && e.code === code && e.message.startsWith(`threads/${code}: `)
            && (identity === null ? /^threads\/no-identity: no trusted identity/.test(e.message) : !e.message.includes(EMAIL) && e.message.includes('X-Auth-Request-User')),
          `${code} ${name}`,
        );
        assert.deepEqual(snapshotTree(docsRoot), tree, `${code} ${name} changed nothing`);
      }
    }
  }
  console.warn = warn;
  // Reads treat an e-mail-shaped identity as unidentified and never carry the address.
  const mail = { mode: 'serve', caller: { identity: EMAIL } } as const;
  assert.deepEqual((await call<WhoAmI>('threads:whoami', {}, mail)).result, { identity: null, journal: null, orphanedMine: 0 });
  for (const name of ['threads:get-authors', 'threads:list-reviews']) {
    assert.ok(!JSON.stringify((await call(name, {}, mail)).result).includes(EMAIL), name);
  }
  const mailThreads = await getThreads({}, mail);
  assert.deepEqual(mailThreads.map((t) => t.id), ['t-thread1', 't-thread2', 't-thread3']);
  assert.ok(!JSON.stringify(mailThreads).includes(EMAIL));
  assert.deepEqual(snapshotTree(docsRoot), tree, 'e-mail reads changed nothing');
  const none = { mode: 'serve', caller: { identity: null } } as const;
  assert.deepEqual((await call<Record<string, unknown>>('threads:get-authors', {}, none)).result, {});
  assert.deepEqual((await call<WhoAmI>('threads:whoami', {}, none)).result, { identity: null, journal: null, orphanedMine: 0 });
  for (const [name, payload] of MUTATIONS) {
    await call(name, as(ALICE, payload), { mode: 'dev', caller: { identity: null } });
  }
  await assert.rejects(
    call('threads:discard-review', as(ALICE, {}), { mode: 'dev', caller: { identity: null } }),
    (e: unknown) => e instanceof ThreadsError && e.code === 'invalid',
  );
  await assert.rejects(
    call('threads:discard-review', as(ALICE, { reviewId: 1 }), { mode: 'dev', caller: { identity: null } }),
    (e: unknown) => e instanceof ThreadsError && e.code === 'invalid',
  );
  for (const mode of ['serve', 'dev'] as const) {
    const out = await getThreads(mode === 'dev' ? BOB : {}, { mode, caller: { identity: null } });
    assert.deepEqual(out.map((t) => t.id), ['t-thread1', 't-thread2', 't-thread3'], mode);
  }
});

test('serve keys journals on the trusted identity, not the payload', async () => {
  const serve = (identity: string): Partial<TestCtx> => ({ mode: 'serve', caller: { identity } });
  const t = (await call<Thread>('threads:add-thread', as({ author: 'Mallory', authorKey: 'bob' }, { body: 'mine' }), serve('alice'))).result;
  assert.equal(fs.existsSync(journalPath('bob')), false);
  assert.equal(journalOps('alice').length, 1);
  assert.equal(t.comments[0].author, 'alice', 'the display name is the identity, not the payload');

  const asBob = await getThreads({ author: 'Bob', authorKey: 'alice' }, serve('bob'));
  assert.ok(!asBob.some((x) => x.id === t.id), "bob does not see alice's drafts");
  const asAlice = await getThreads({}, serve('alice'));
  assert.ok(asAlice.some((x) => x.id === t.id));
});

const whoami = async (payload: Record<string, unknown>, extra: Partial<TestCtx> = {}) =>
  (await call<WhoAmI>('threads:whoami', payload, extra)).result;
const setMode = async (payload: Record<string, unknown>, extra: Partial<TestCtx> = {}) =>
  (await call<Journal>('threads:set-mode', payload, extra)).result;
const withPlugin = (threads: unknown): Partial<TestCtx> => ({ config: { src: 'docs', plugins: { threads } } });

test('a new journal starts in the mode the autoPublish config asks for, and whoami writes nothing', async () => {
  const table: Array<[string, unknown, 'auto' | 'collect']> = [
    ['no plugin config', undefined, 'auto'],
    ['true', true, 'auto'],
    ['autoPublish default', {}, 'auto'],
    ['startOn false', { autoPublish: { startOn: false } }, 'collect'],
    ['autoPublish false', { autoPublish: false }, 'collect'],
  ];
  for (const [name, threads, mode] of table) {
    const journal = (await whoami(ALICE, withPlugin(threads))).journal;
    assert.equal(journal?.mode, mode, name);
    assert.equal(fs.existsSync(path.join(docsRoot, '.threads')), false, `${name}: whoami wrote nothing`);
  }
  await call('threads:add-thread', as(ALICE, { body: 'first' }), withPlugin({ autoPublish: { startOn: false } }));
  assert.equal(readJson(journalPath('alice')).mode, 'collect', 'the first write saves the configured mode');
});

test('set-mode persists the mode per user and a new store reads it back', async () => {
  await addThread(BOB);
  const bobBytes = fs.readFileSync(safePath(path.dirname(journalPath('bob')), path.basename(journalPath('bob'))));
  for (const mode of ['collect', 'auto'] as const) {
    const journal = await setMode({ ...ALICE, mode });
    assert.equal(journal.mode, mode);
    assert.equal(readJson(journalPath('alice')).mode, mode);
    assert.equal((await createDraftStore(docsRoot).load('alice')).mode, mode);
  }
  assert.deepEqual(fs.readFileSync(safePath(path.dirname(journalPath('bob')), path.basename(journalPath('bob')))), bobBytes, "bob's journal is untouched");
});

test('set-mode rejects any mode but auto and collect with threads/invalid and leaves the journal as it was', async () => {
  await addThread();
  const file = safePath(path.dirname(journalPath('alice')), path.basename(journalPath('alice')));
  const bytes = fs.readFileSync(file);
  for (const mode of [undefined, 'nope', 1, null, '']) {
    await assert.rejects(setMode({ ...ALICE, mode }), /^ThreadsError: threads\/invalid: |^threads\/invalid: /, String(mode));
    assert.deepEqual(fs.readFileSync(file), bytes, String(mode));
  }
});

test('whoami returns the caller\'s journal, or null without an identity, and the orphan count, nothing else', async () => {
  await addThread();
  await addThread();
  await addThread(BOB);
  const mine = await whoami(ALICE);
  assert.deepEqual(Object.keys(mine), ['identity', 'journal', 'orphanedMine']);
  assert.deepEqual(mine.identity, { key: 'alice', name: 'Alice', avatarUrl: '', source: 'payload', isAdmin: false });
  assert.equal(mine.journal?.ops.length, 2);
  assert.equal((await whoami(BOB)).journal?.ops.length, 1);
  assert.deepEqual(await whoami({}), { identity: null, journal: null, orphanedMine: 0 });
  assert.deepEqual(await whoami({ author: '  ' }), { identity: null, journal: null, orphanedMine: 0 });
});

test('whoami in the window after a publish whose journal reset failed leaves out the ops it published', async () => {
  await addThread();
  await addComment('t-thread1');
  const real = createDraftStore(docsRoot);
  const ctx = makeCtx(project.root, { config: { src: 'docs' } });
  await assert.rejects(
    publish({ key: 'alice', name: 'Alice' }, ctx as never, {
      store: failingReset(real), sync: createNoGitSync(createLock()), now: Date.now, newId: (prefix) => prefix + 'aaaaaaaa',
    }),
    /journal write failed/,
  );
  assert.equal((await real.load('alice')).ops.length, 2, 'the journal still lists them');
  await addThread(BOB, 'unrelated'); // another caller's journal does not matter

  const me = await whoami(ALICE);
  assert.deepEqual(me.journal?.ops, []);
  assert.deepEqual((await real.load('alice')).ops, [], 'the earlier publish was finished');
});

test('serve: set-mode needs a trusted identity and keys on it; whoami follows; dev uses the payload', async () => {
  const serve = (identity: string | null): Partial<TestCtx> => ({ mode: 'serve', caller: { identity } });
  await assert.rejects(
    setMode({ ...ALICE, mode: 'collect' }, serve(null)),
    (e: unknown) => e instanceof ThreadsError && e.code === 'no-identity',
  );
  assert.equal(fs.existsSync(path.join(docsRoot, '.threads', 'drafts')), false, 'nothing was written');
  assert.deepEqual(await whoami(ALICE, serve(null)), { identity: null, journal: null, orphanedMine: 0 });

  const set = await setMode({ author: 'Mallory', authorKey: 'bob', mode: 'collect' }, serve('alice'));
  assert.equal(set.mode, 'collect');
  assert.equal(fs.existsSync(journalPath('alice')), true);
  assert.equal(fs.existsSync(journalPath('bob')), false, 'the payload key is ignored');
  const seen = (await whoami({ author: 'Mallory', authorKey: 'bob' }, serve('alice'))).journal;
  assert.deepEqual(seen, set);
  assert.deepEqual((await whoami({}, serve('alice'))).identity, { key: 'alice', name: 'alice', avatarUrl: '', source: 'header', isAdmin: false });

  const dev = await setMode({ ...BOB, mode: 'collect' }, { mode: 'dev', caller: { identity: 'alice' } });
  assert.equal(dev.mode, 'collect');
  assert.equal(fs.existsSync(journalPath('bob')), true, 'in dev the payload names the journal');
  assert.deepEqual((await whoami(BOB, { mode: 'dev', caller: { identity: null } })).journal, dev);
});

test('upsert-author and drafting calls with an authorKey write authors.json', async () => {
  const authors = () => readJson(path.join(docsRoot, '.threads', 'authors.json'));
  await call('threads:upsert-author', { authorKey: 'zed', name: 'Zed', avatarUrl: 'http://z/a.png' });
  assert.deepEqual(authors(), { zed: { name: 'Zed', avatarUrl: 'http://z/a.png' } });
  await call('threads:add-thread', as({ ...ALICE, avatarUrl: 'http://a/a.png' }, { body: 'b' }));
  await call('threads:add-comment', as({ ...BOB }, { threadId: 't-thread1', body: 'b' }));
  assert.deepEqual(authors(), {
    zed: { name: 'Zed', avatarUrl: 'http://z/a.png' },
    alice: { name: 'Alice', avatarUrl: 'http://a/a.png' },
    bob: { name: 'Bob', avatarUrl: '' },
  });
  assert.deepEqual((await call('threads:get-authors', {})).result, authors());
});

test('a failed add-comment does not record the author profile', async () => {
  await assert.rejects(call('threads:add-comment', as(ALICE, { threadId: 't-nope', body: 'b' })), /Thread not found/);
  assert.equal(fs.existsSync(path.join(docsRoot, '.threads', 'authors.json')), false);
});

test('input validation rejects missing fields', async () => {
  const rejects = (name: string, payload: Record<string, unknown>, msg: string) =>
    assert.rejects(call(name, payload), (e: Error) => e.message.includes(msg));

  await rejects('threads:get-threads', {}, 'threads/invalid: threads:get-threads: file is required');
  await rejects('threads:add-thread', { file: '', author: 'alice', body: 'hi' }, 'file is required');
  await rejects('threads:add-thread', { file: project.file, author: '', body: 'hi' }, 'author is required');
  await rejects('threads:add-thread', { file: project.file, author: 'alice', body: '   ' }, 'body is required');
  await rejects('threads:edit-comment', { file: project.file, threadId: 't-thread1', commentId: 'c1-1', body: 'x' },
    'threads/invalid: caller identity is required');
  assert.equal(fs.existsSync(path.join(docsRoot, '.threads')), false);
});

test('lookup and validation failures carry the threads/<code> prefix', async () => {
  const rejects = (name: string, payload: Record<string, unknown>, msg: string) =>
    assert.rejects(call(name, as(ALICE, payload)), (e: Error) => e.message === msg);
  await rejects('threads:edit-comment', { threadId: 't-nope', commentId: 'c-1', body: 'x' },
    'threads/not-found: Thread not found: t-nope');
  await rejects('threads:edit-comment', { threadId: 't-thread1', commentId: 'c-nope', body: 'x' },
    'threads/not-found: Comment not found: c-nope');
  await rejects('threads:delete-thread', { threadId: 't-nope' }, 'threads/not-found: Thread not found: t-nope');
  assert.equal(fs.existsSync(journalPath('alice')), false, 'a failed mutation writes no journal');
});

test('plugin surface: descriptor, hooks and action names', () => {
  assert.equal(plugin.plugin.name, 'threads');
  assert.ok(plugin.plugin.capabilities?.includes('actions'));
  assert.ok(plugin.plugin.capabilities?.includes('server'));
  assert.equal(typeof plugin.onServerReady, 'function');
  const pkg = JSON.parse(fs.readFileSync(safePath(path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), 'package.json'), 'utf8'));
  assert.deepEqual(pkg.docmd.capabilities, plugin.plugin.capabilities);
  assert.equal(plugin.plugin.requiresLiveServer, true);
  assert.equal(typeof plugin.markdownSetup, 'function');
  assert.equal(typeof plugin.generateScripts, 'function');
  assert.equal(typeof plugin.getAssets, 'function');
  assert.equal(typeof plugin.actions, 'object');
  assert.deepEqual(Object.keys(plugin.actions).sort(), [
    'threads:add-comment', 'threads:add-thread', 'threads:delete-comment', 'threads:delete-thread',
    'threads:discard-review', 'threads:edit-comment', 'threads:get-authors', 'threads:get-threads', 'threads:list-reviews',
    'threads:publish-review', 'threads:resolve-thread', 'threads:set-mode',
    'threads:toggle-reaction', 'threads:update-review', 'threads:upsert-author', 'threads:whoami',
  ]);
  const assets = plugin.getAssets();
  const scripts = plugin.generateScripts({ src: path.join(project.root, 'docs') }, { sidebar: true });
  const DEFAULT_CONFIG = '"sidebar":false,"autoPublish":{"seconds":180,"startOn":true},"permissions":{"resolve":"anyone"},"reactions":{"emoji":["👍","👎","😄","🎉","😕","❤️","🚀","👀"],"restricted":false},"profileUrl":null';
  assert.ok(scripts.bodyScriptsHtml.includes('window.__threads_config={"sidebar":true,"autoPublish":{"seconds":180,"startOn":true},"permissions":{"resolve":"anyone"},"reactions":{"emoji":["👍","👎","😄","🎉","😕","❤️","🚀","👀"],"restricted":false},"profileUrl":null};'));
  for (const opts of [{}, undefined]) {
    const out = plugin.generateScripts({ src: path.join(project.root, 'docs') }, opts);
    assert.ok(out.bodyScriptsHtml.includes(`window.__threads_config={${DEFAULT_CONFIG}};`));
  }
  // Only the options the client reads are injected; the rest of the plugin config stays on the server.
  const secret = plugin.generateScripts(
    { src: path.join(project.root, 'docs') },
    { autoPublish: { seconds: 60, startOn: false }, identityHeader: 'X-A', permissions: { admins: ['a'], resolve: 'author' } },
  ).bodyScriptsHtml;
  assert.ok(secret.includes('"autoPublish":{"seconds":60,"startOn":false},"permissions":{"resolve":"author"}'));
  for (const leak of ['admins', 'identityHeader', 'X-A']) assert.ok(!secret.includes(leak), leak);
  assert.ok(plugin.generateScripts({ src: path.join(project.root, 'docs') }, { autoPublish: false })
    .bodyScriptsHtml.includes('"autoPublish":false'));
  // An invalid value surfaces as a config error, once; later pages fall back to defaults.
  const bad = { sidebar: 'yes' };
  assert.throws(
    () => plugin.generateScripts({ src: path.join(project.root, 'docs') }, bad),
    (e: unknown) => e instanceof ThreadsError && e.code === 'config',
  );
  assert.ok(plugin.generateScripts({ src: path.join(project.root, 'docs') }, bad)
    .bodyScriptsHtml.includes(`window.__threads_config={${DEFAULT_CONFIG}};`));
  // markdownSetup wires containers and the highlight rule together.
  const md = MarkdownIt();
  plugin.markdownSetup(md);
  const html = md.render('==x=={t-1}\n\n::: threads\n  ::: thread t-1\n    ::: comment c-1 "a" "2026-01-01"\n      hi\n    :::\n  :::\n:::\n');
  assert.ok(html.includes('threads-thread'));
  assert.ok(html.includes('<mark'));
  assert.deepEqual(assets.map((a: { dest: string }) => a.dest), [
    'assets/js/threads.js', 'assets/css/threads.css', 'assets/js/threads-emoji-picker.js',
    'assets/threads/emoji/en.json', 'assets/threads/emoji/de.json', 'assets/threads/emoji/es.json', 'assets/threads/emoji/hi.json',
    'assets/threads/emoji/ko.json', 'assets/threads/emoji/pt.json', 'assets/threads/emoji/zh.json',
    'assets/threads/threads-emoji-picker.LICENSE.txt', 'assets/threads/emoji/LICENSE',
  ]);
});

test('bodies with a container fence are refused on add-thread, add-comment and edit-comment', async () => {
  const fake = 'hi\n\n::: reactions\n- 👍 Alice {alice}\n:::';
  await assert.rejects(call('threads:add-thread', as(ALICE, { body: fake })), /threads\/invalid|may not be/);
  await assert.rejects(call('threads:add-thread', as(ALICE, { body: 'x\n:::\ny' })), /may not be/);
  const t = await addThread();
  await assert.rejects(call('threads:add-comment', as(ALICE, { threadId: t.id, body: fake })), /may not be/);
  await assert.rejects(call('threads:edit-comment', as(ALICE, { threadId: t.id, commentId: t.comments[0].id, body: fake })), /may not be/);
  // Colons that are not a fence line stay fine
  await addComment(t.id, { body: 'ratio a ::: b and ::not a fence' });
});

test('toggle-reaction treats the picker spelling (with a redundant variation selector) as the quick row emoji', async () => {
  const react = (emoji: string) => call<Reaction[]>('threads:toggle-reaction', as(ALICE, { threadId: 't-thread1', commentId: 'c1-1', emoji }));
  const { result: first } = await react('👍️');
  assert.deepEqual(first.map((r) => r.emoji), ['👍']);
  assert.ok(journalOps('alice').some((o) => o.kind === 'toggle-reaction' && o.emoji === '👍'));
  // The quick row's spelling cancels the picker's toggle: one chip, not two
  const { result: second } = await react('👍');
  assert.equal(second.some((r) => normalizeSame(r.emoji, '👍')), false);
});
const normalizeSame = (a: string, b: string) => a.replaceAll('️', '') === b.replaceAll('️', '');
