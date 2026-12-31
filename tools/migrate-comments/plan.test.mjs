import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sha1Marker } from './format.mjs';
import { liveUrl, planDisqus, planGitalk, slugFromUrl } from './plan.mjs';
import { DISQUS_REVIEWED } from './reviewed.mjs';

const CODING = '2018/coding_standard_and_coding_style_and_principle';
const SITE_PATHS = [`2018/01/03/${CODING}/index.html`, '2018/01/03/2018/a/index.html', '2018/01/03/2018/not-a/index.html', '404.html'];
const okPost = (id, overrides = {}) => ({
  id, parentId: null, state: 'ok', link: 'https://blog.marsen.me/2018/01/04/2018/a/',
  author: 'A', createdAt: `2020-01-0${id}T00:00:00.000Z`, text: 'x', ...overrides,
});
const move = { move: true, reason: 'r' };
const plan = overrides => planDisqus({ posts: [], reviewed: {}, sitePaths: SITE_PATHS, discussions: [], ...overrides });

test('舊網址差一天也對得到線上網址', () => {
  const slug = slugFromUrl(`http://blog.marsen.me/2018/01/04/${CODING}/?x=1#disqus_thread`);
  assert.equal(slug, CODING);
  assert.equal(liveUrl(slug, SITE_PATHS), `https://blog.marsen.me/2018/01/03/${CODING}/`);
});

test('對不到或對到多筆都不猜', () => {
  assert.equal(slugFromUrl('https://blog.marsen.me/404.html'), null);
  assert.equal(liveUrl('2018/none', SITE_PATHS), null);
  assert.equal(liveUrl('2018/a', [...SITE_PATHS, '2018/01/04/2018/a/index.html']), null);
});

test('看過的清單：搬 7 則、不搬 5 則，都有理由', () => {
  const all = Object.values(DISQUS_REVIEWED);
  assert.equal(all.filter(item => item.move).length, 7);
  assert.equal(all.filter(item => !item.move).length, 5);
  assert.ok(all.every(item => item.reason));
});

test('依時間由舊到新，分出要搬、不搬、新的、已搬過', () => {
  const { comments, missing } = plan({
    posts: [okPost('4'), okPost('3'), okPost('2'), okPost('1')],
    reviewed: { 1: move, 2: { move: false, reason: '測試' }, 4: move, 5: move },
    discussions: [{ id: 'D', body: '', comments: [{ id: 'C', body: 'x <!-- disqus:4 -->' }] }],
  });
  assert.deepEqual(comments.map(({ id, status }) => [id, status]), [['1', 'move'], ['2', 'skip'], ['3', 'new'], ['4', 'done']]);
  assert.equal(comments[2].reason, '新的，要人看過');
  assert.deepEqual(missing, ['5']);
});

test('回覆掛到最上層那則有搬的留言', () => {
  const posts = [
    okPost('1'), okPost('2', { parentId: '1' }), okPost('3', { parentId: '2' }),
    { id: '4', parentId: null, state: 'deleted' }, okPost('5', { parentId: '4' }), okPost('6', { parentId: '5' }),
  ];
  const { comments } = plan({ posts, reviewed: { 1: move, 2: move, 3: move, 5: move, 6: move } });
  assert.deepEqual(comments.map(({ replyTo }) => replyTo), [null, '1', '1', null, '5']);
});

test('Gitalk：分出還沒轉、要補標題、已完成', () => {
  const issues = [{ issue: 1, slug: '2018/a', move: true }, { issue: 2, slug: '2018/b', move: true }, { issue: 3, slug: '2018/c', move: true }];
  const discussions = [
    { id: 'A', title: '舊標題', body: 'https://blog.marsen.me/2018/01/04/2018/a/#disqus_thread \n\n 摘要', comments: [] },
    { id: 'B', title: '2018/b', body: `https://blog.marsen.me/2018/01/04/2018/b/\n\n${sha1Marker('2018/b')}`, comments: [] },
  ];
  assert.deepEqual(planGitalk({ issues, discussions }).map(({ status }) => status), ['retitle', 'done', 'waiting']);
});
