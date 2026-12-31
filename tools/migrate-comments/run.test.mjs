import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { findDisqusId, findSha1, sha1 } from './format.mjs';
import { createReader } from './github.mjs';
import { parseOptions } from './options.mjs';
import { run } from './run.mjs';

const move = { move: true, reason: 'r' };
const REVIEWED = { 1: move, 2: move, 3: move, 4: { move: false, reason: '測試' } };
const ISSUES = [{ issue: 9, slug: '2018/a', move: true, reason: 'r' }];
const okPost = (id, slug, overrides = {}) => ({
  id, parentId: null, state: 'ok', link: `https://blog.marsen.me/2018/01/04/${slug}/`,
  author: 'A', createdAt: `2020-01-0${id}T00:00:00.000Z`, text: `內容${id}`, ...overrides,
});
const POSTS = [okPost('1', '2018/a'), okPost('2', '2018/b'), okPost('3', '2018/b', { parentId: '2' }), okPost('4', '2018/b')];

/** 記憶體裡的 GitHub。failAt：第幾次寫入時失敗 */
function fakeGithub({ failAt = Infinity, target = {}, converted = true } = {}) {
  const discussions = converted ? [{
    id: 'D0', title: '舊標題', body: 'https://blog.marsen.me/2018/01/04/2018/a/', comments: [{ id: 'G1', body: '舊留言', createdAt: '2020-01-01T00:00:00Z', author: { login: 'g' } }],
  }] : [];
  const state = { discussions, writes: 0, failAt, writers: 0 };
  const write = action => {
    state.writes += 1;
    if (state.writes === state.failAt) throw new Error('網路斷線');
    return action();
  };
  state.reader = {
    getTarget: async () => ({ repositoryId: 'R', discussionsEnabled: true, categoryId: 'CAT', ...target }),
    listDiscussions: async () => structuredClone(discussions),
    listIssueComments: async () => [{ body: '舊留言', createdAt: '2020-01-01T00:00:00Z', author: { login: 'g' } }],
    listSitePaths: async () => ['2018/01/03/2018/a/index.html', '2018/01/03/2018/b/index.html'],
  };
  state.createWriter = () => {
    state.writers += 1;
    return {
      createDiscussion: async ({ title, body }) => write(() => {
        const id = `D${discussions.length}`;
        discussions.push({ id, title, body, comments: [] });
        return id;
      }),
      updateDiscussion: async ({ id, title, body }) => write(() => Object.assign(discussions.find(d => d.id === id), { title, body })),
      addComment: async ({ discussionId, replyToId, body }) => write(() => {
        const id = `C${state.writes}`;
        discussions.find(d => d.id === discussionId).comments.push({ id, body, replyToId });
        return id;
      }),
    };
  };
  return state;
}

const execute = (github, { write = true, posts = POSTS } = {}) => {
  const output = [];
  return run({
    source: '測試', loadPosts: () => posts, reader: github.reader, createWriter: write ? github.createWriter : null,
    print: text => output.push(text), reviewed: REVIEWED, issues: ISSUES,
  }).then(() => output.join('\n'));
};
const movedIds = github => github.discussions.flatMap(d => d.comments).map(c => findDisqusId(c.body)).filter(Boolean).sort();

test('試跑不寫入，也不會建立寫入用的物件', async () => {
  const github = fakeGithub();
  const report = await execute(github, { write: false });
  assert.equal(github.writes, 0);
  assert.equal(github.writers, 0);
  assert.match(report, /要搬 3、已搬過 0、不搬 1、新的 0/);
});

test('試跑：Discussions 沒開也列得出清單', async () => {
  const github = fakeGithub({ converted: false, target: { discussionsEnabled: false, categoryId: null } });
  const report = await execute(github, { write: false });
  assert.match(report, /留言 repo 還沒開啟 Discussions/);
  assert.match(report, /等 Marsen 在網頁轉換/);
  assert.match(report, /要新建的討論[\s\S]*# 2018\/b/);
});

test('寫入：補標題和 sha1、建立討論、保留回覆關係', async () => {
  const github = fakeGithub();
  await execute(github);
  const [a, b] = github.discussions;
  assert.equal(a.title, '2018/a');
  assert.equal(findSha1(a.body), sha1('2018/a'));
  assert.match(a.body, /^https:\/\/blog\.marsen\.me\/2018\/01\/04\/2018\/a\//);
  assert.equal(b.title, '2018/b');
  assert.equal(b.comments[1].replyToId, b.comments[0].id);
  assert.deepEqual(movedIds(github), ['1', '2', '3']);
});

test('重跑不會重複貼', async () => {
  const github = fakeGithub();
  await execute(github);
  const { writes } = github;
  await execute(github);
  assert.equal(github.writes, writes);
});

test('不論在第幾次寫入失敗，重跑都會補完、不重複', async () => {
  for (const failAt of [1, 2, 3, 4, 5]) {
    const github = fakeGithub({ failAt });
    await assert.rejects(execute(github), /網路斷線/);
    await execute(github);
    assert.deepEqual(movedIds(github), ['1', '2', '3']);
    assert.equal(github.discussions.length, 2);
    const b = github.discussions[1];
    assert.equal(b.comments[1].replyToId, b.comments[0].id);
  }
});

test('還沒準備好就不寫入', async () => {
  const cases = [
    [fakeGithub({ target: { discussionsEnabled: false, categoryId: null } }), {}, /還沒開啟 Discussions/],
    [fakeGithub({ converted: false }), {}, /#9 還沒轉到 Announcements/],
    [fakeGithub(), { posts: [...POSTS, okPost('5', '2018/b')] }, /留言 5 是新的，要人看過/],
    [fakeGithub(), { posts: POSTS.slice(1) }, /來源裡沒有應搬的留言 1/],
    [fakeGithub(), { posts: [okPost('1', '2018/none'), ...POSTS.slice(1)] }, /留言 1 對不到唯一一篇文章/],
    [fakeGithub(), { posts: [okPost('1', '2018/a', { text: '寄到 a@example.com' }), ...POSTS.slice(1)] }, /留言 1 疑似有 email 或 IP/],
  ];
  for (const [github, options, message] of cases) {
    await assert.rejects(execute(github, options), message);
    assert.equal(github.writes, 0);
  }
});

test('清單不含 email 和 IP', async () => {
  const report = await execute(fakeGithub(), { write: false, posts: [okPost('1', '2018/a', { text: 'a@example.com 203.0.113.7' })] });
  assert.doesNotMatch(report, /example\.com|203\.0\.113/);
});

test('讀取：討論、留言、回覆都處理分頁，而且不送 mutation', async () => {
  const queries = [];
  const page = (nodes, next) => ({ nodes, pageInfo: { hasNextPage: Boolean(next), endCursor: next ?? null } });
  const api = async (args, input) => {
    const { query, variables } = JSON.parse(input);
    queries.push(query);
    const { after } = variables;
    if (variables.commentId) return { data: { node: { replies: after ? page([{ id: 'R2' }]) : page([{ id: 'R1' }], 'n') } } };
    if (variables.discussionId) {
      const comment = (id, totalCount) => ({ id, replies: { totalCount } });
      return { data: { node: { comments: after ? page([comment('C2', 0)]) : page([comment('C1', 2)], 'n') } } };
    }
    return { data: { repository: { discussions: after ? page([{ id: 'D2' }]) : page([{ id: 'D1' }], 'n') } } };
  };
  const discussions = await createReader({ owner: 'o', name: 'n', category: 'c' }, api).listDiscussions('CAT');
  assert.deepEqual(discussions.map(({ id }) => id), ['D1', 'D2']);
  assert.deepEqual(discussions[0].comments.map(({ id }) => id), ['C1', 'R1', 'R2', 'C2']);
  assert.ok(queries.every(query => !query.includes('mutation')));
});

test('參數：--write 一定要有匯出檔，匯出檔不可以在專案裡', () => {
  assert.deepEqual(parseOptions([]), { exportPath: null, write: false });
  assert.throws(() => parseOptions(['--write']), /--export/);
  assert.throws(() => parseOptions(['--export', fileURLToPath(import.meta.url)]), /不可以放在專案目錄/);
  const outside = join(mkdtempSync(join(tmpdir(), 'disqus-')), 'x.xml');
  writeFileSync(outside, '');
  assert.deepEqual(parseOptions(['--export', outside]).write, false);
});
