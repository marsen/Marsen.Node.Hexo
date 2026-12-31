import assert from 'node:assert/strict';
import { test } from 'node:test';
import { htmlToText, parseEmbed, parseExport, parseRssLinks } from './disqus.mjs';

const post = (id, extra = '', body = '<p>內容</p>') => `
  <post dsq:id="${id}"><id/><message><![CDATA[${body}]]></message><createdAt>2022-04-01T02:01:42Z</createdAt>
  <author><email>someone@example.com</email><name>王 &amp; 李</name><isAnonymous>false</isAnonymous><username>secret-user</username><link>https://profile.example/</link></author>
  <ipAddress>203.0.113.7</ipAddress><thread dsq:id="1"/>${extra}</post>`;
const exportXml = posts => `<?xml version="1.0" encoding="utf-8"?>
<disqus xmlns="http://disqus.com" xmlns:dsq="http://disqus.com/disqus-internals">
  <category dsq:id="9"><title>General</title></category>
  <thread dsq:id="1"><id/><link>https://blog.marsen.me/2018/01/04/2018/a/</link><title>標題</title><isDeleted>false</isDeleted>
    <author><email>owner@example.com</email><name>Owner</name></author><ipAddress>203.0.113.8</ipAddress></thread>
  ${posts}</disqus>`;

test('匯出檔：讀出作者、日期、內容、文章和回覆關係', () => {
  const [first, reply] = parseExport(exportXml(post(10) + post(11, '<parent dsq:id="10"/>')));
  assert.deepEqual(first, {
    id: '10', parentId: null, state: 'ok', link: 'https://blog.marsen.me/2018/01/04/2018/a/',
    author: '王 & 李', createdAt: '2022-04-01T02:01:42.000Z', text: '內容',
  });
  assert.equal(reply.parentId, '10');
});

test('匯出檔：不帶出 email、IP、帳號、個人頁', () => {
  const output = JSON.stringify(parseExport(exportXml(post(10))));
  assert.doesNotMatch(output, /example|203\.0\.113|secret-user/);
});

test('匯出檔：已刪除、垃圾、未核准的只留狀態，不帶內容', () => {
  const posts = parseExport(exportXml(
    post(1, '<isDeleted>true</isDeleted>') + post(2, '<isSpam>true</isSpam>') + post(3, '<isApproved>false</isApproved>'),
  ));
  assert.deepEqual(posts.map(({ state }) => state), ['deleted', 'spam', 'unapproved']);
  assert.ok(posts.every(item => !('text' in item) && !('author' in item)));
});

test('匯出檔：格式不對就停，錯誤訊息不帶內容', () => {
  assert.throws(() => parseExport('<html>someone@example.com</html>'), { message: '這不是 Disqus 匯出檔，或裡面沒有留言' });
});

test('HTML 轉文字：保留換行，還原編碼和完整網址', () => {
  assert.equal(htmlToText('<p>a<br>b &gt; c</p><p>d</p>'), 'a\nb > c\n\nd');
  assert.equal(
    htmlToText('<a href="http://disq.us/url?url=http%3A%2F%2Fa.com%2Flong%2Fpage.html%3AhAsh-1_x&amp;cuid=5">http://a.com/long...</a>'),
    'http://a.com/long/page.html',
  );
});

test('HTML 轉文字：不帶出個人頁連結', () => {
  assert.equal(htmlToText('<a href="https://disqus.com/by/someone/">某人</a> 你好'), '某人 你好');
});

test('公開頁：日期當成 UTC，回覆編號轉成字串', () => {
  const data = {
    cursor: { hasNext: false },
    response: {
      thread: { link: 'https://blog.marsen.me/2018/01/04/2018/a/' },
      posts: [{ id: '2', parent: 1, message: '<p>嗨</p>', createdAt: '2019-06-25T01:35:53', author: { name: 'A', username: 'secret-user' }, isDeleted: false, isSpam: false, isApproved: true }],
    },
  };
  const [item] = parseEmbed(`<script id="disqus-threadData">${JSON.stringify(data)}</script>`);
  assert.equal(item.createdAt, '2019-06-25T01:35:53.000Z');
  assert.equal(item.parentId, '1');
  assert.doesNotMatch(JSON.stringify(item), /secret-user/);
});

test('RSS：找出有留言的頁面，不重複', () => {
  const item = id => `<item><link>https://blog.marsen.me/404.html#comment-${id}</link></item>`;
  assert.deepEqual(
    parseRssLinks(`<rss><channel><link>http://marsenlin.disqus.com/</link>${item(1)}${item(2)}</channel></rss>`),
    ['https://blog.marsen.me/404.html'],
  );
});
