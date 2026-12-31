import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sha1Marker } from './format.mjs';
import { liveUrl, planDisqus, planGitalk, slugFromUrl } from './plan.mjs';
import { DISQUS_REVIEWED, GITALK_ISSUES } from './reviewed.mjs';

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
  assert.equal(slugFromUrl('https://blog.marsen.me/about.html'), null);
  assert.equal(liveUrl('2018/none', SITE_PATHS), null);
  assert.equal(liveUrl('2018/a', [...SITE_PATHS, '2018/01/04/2018/a/index.html']), null);
});

test('404 頁：用檔名對應，網站上要有這一頁', () => {
  assert.equal(slugFromUrl('https://blog.marsen.me/404.html'), '404.html');
  assert.equal(liveUrl('404.html', SITE_PATHS), 'https://blog.marsen.me/404.html');
  assert.equal(liveUrl('404.html', ['2018/01/03/404.html']), null);
});

test('看過的清單：Disqus 12 則、Gitalk 4 個 issue 全搬，都有理由', () => {
  const disqus = Object.values(DISQUS_REVIEWED);
  assert.equal(disqus.length, 12);
  assert.equal(GITALK_ISSUES.length, 4);
  assert.ok([...disqus, ...GITALK_ISSUES].every(item => item.move && item.reason));
});

test('404 頁 4 則：都搬到同一個討論，連續回覆掛在第一則下面', () => {
  const ids = ['5813306667', '5818745270', '5818746688', '5818769819'];
  const posts = ids.map((id, index) => okPost(id, {
    parentId: ids[index - 1] ?? null, link: 'https://blog.marsen.me/404.html', createdAt: `2022-04-0${index + 1}T00:00:00.000Z`,
  }));
  const { comments } = plan({ posts, reviewed: DISQUS_REVIEWED });
  assert.ok(comments.every(({ slug, status, url }) => slug === '404.html' && status === 'move' && url === 'https://blog.marsen.me/404.html'));
  assert.deepEqual(comments.map(({ replyTo }) => replyTo), [null, ids[0], ids[0], ids[0]]);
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

test('Gitalk：四個 issue 轉換後，都用內文的網址認得出來', () => {
  const urls = [
    'https://blog.marsen.me/2021/05/24/2021/book_tdd_by_example/',
    'https://blog.marsen.me/2022/09/05/2022/golang_di_WIRE_and_Goland_setting/#disqus_thread',
    'https://blog.marsen.me/2023/08/07/2023/websocket/?',
    'https://blog.marsen.me/2025/02/17/2025/ai-breezyvoice/#comment-6671203980',
  ];
  const discussions = urls.map((url, index) => ({ id: `D${index}`, title: '舊標題', body: `${url} \n\n 摘要`, comments: [] }));
  const result = planGitalk({ issues: GITALK_ISSUES, discussions });
  assert.deepEqual(result.map(({ issue, status, discussion }) => [issue, status, discussion?.id]), [
    [4, 'retitle', 'D0'], [84, 'retitle', 'D1'], [102, 'retitle', 'D2'], [136, 'retitle', 'D3'],
  ]);
});
