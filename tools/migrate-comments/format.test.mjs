import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commentBody, discussionBody, escapeMarkdown, findDisqusId, findSha1, hasPersonalData, redact, sha1 } from './format.mjs';

test('sha1 和 giscus 的算法一致', () => {
  assert.equal(sha1('2022/golang_di_WIRE_and_Goland_setting'), 'ff374870a37fe47d96dd45a6291b3b40a5fd2790');
  assert.equal(sha1('2023/websocket'), '0e2cb24c1b6e6b7e8f48c0d9fe8d5971ee4f1006');
  assert.equal(sha1('2025/ai-breezyvoice'), '5c872d3d7eb0190a9ca09edbbae21bf2f506ffff');
  assert.equal(sha1('2021/book_tdd_by_example'), '09da76b844c623be0e50fc70315ba36b7a32ebba');
  assert.equal(sha1('404.html'), '12bf52c5b60772bbf201ffb05d6bb178c1bf9a28');
});

test('留言：第一行寫明來源、作者、台北時間，最後藏編號', () => {
  const body = commentBody({ id: '5', author: '李禹叡', createdAt: '2022-04-01T02:01:42Z', text: '第一行\n第二行' });
  assert.equal(body, '從 Disqus 搬移｜原作者：李禹叡｜2022-04-01 10:01（台北時間）\n\n第一行\n第二行\n\n<!-- disqus:5 -->');
  assert.equal(findDisqusId(body), '5');
});

test('留言：不會通知人、不會連到 issue，名稱的 Markdown 符號跳脫', () => {
  const body = commentBody({ id: '5', author: '*a_b*\n[x](y) @bob', createdAt: '2022-04-01T02:01:42Z', text: '@alice 看 #123' });
  assert.match(body, /原作者：\\\*a\\_b\\\* \\\[x\\\]\(y\) @<!-- -->bob｜/);
  assert.match(body, /@<!-- -->alice 看 #<!-- -->123/);
});

test('跳脫：網址保持原樣，其他符號照字面顯示', () => {
  assert.equal(escapeMarkdown('http://a.com/@b_c#1 a_b <x>'), 'http://a.com/@b_c#1 a\\_b \\<x\\>');
  assert.equal(escapeMarkdown('- a\n1. b\n# c'), '\\- a\n1\\. b\n\\# c');
  assert.equal(escapeMarkdown('File > Open'), 'File \\> Open');
});

test('討論內文帶文章網址和 giscus 認得的 sha1', () => {
  const body = discussionBody('2018/a', 'https://blog.marsen.me/2018/01/03/2018/a/');
  assert.equal(findSha1(body), sha1('2018/a'));
  assert.match(body, /^# 2018\/a\n\nhttps:\/\/blog\.marsen\.me\/2018\/01\/03\/2018\/a\/\n/);
});

test('遮掉 email 和 IP', () => {
  assert.equal(redact('a.b@example.com 從 203.0.113.7'), '[email 已隱藏] 從 [IP 已隱藏]');
  assert.ok(hasPersonalData('2001:db8:0:0:0:0:0:1'));
  assert.ok(hasPersonalData(escapeMarkdown('a_b@example.com')));
  assert.ok(!hasPersonalData('2022-04-01 10:01'));
});
