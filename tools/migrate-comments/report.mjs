import { discussionBody, findSha1, redact, sha1, taipeiTime } from './format.mjs';

const DISQUS_STATUS = { move: '要搬', done: '已搬過，跳過', skip: '不搬', new: '新的，要人看過' };
const GITALK_STATUS = {
  waiting: '搬，等 Marsen 在網頁轉換',
  retitle: '搬，已轉換，要補標題和 sha1',
  done: '已完成，跳過',
  ambiguous: '對到不只一個討論，要人看過',
  skip: '不搬',
};
const IGNORED = { deleted: '已刪除', spam: '垃圾留言', unapproved: '未核准' };

const block = text => `~~~~text\n${text}\n~~~~`;

function gitalkSection(item) {
  const lines = [`### issue #${item.issue}：${GITALK_STATUS[item.status]}`, '', `- 文章：\`${item.slug}\``, `- 理由：${item.reason}`];
  if (item.move) lines.push(`- 標題改成 \`${item.slug}\`，內文補 \`sha1: ${sha1(item.slug)}\``);
  const seen = new Set();
  for (const { author, createdAt, body } of item.comments) {
    const key = `${author?.login}\n${body.trim()}`;
    const duplicate = seen.has(key) ? '｜重複，預設保留' : '';
    seen.add(key);
    lines.push('', `Gitalk｜${author?.login ?? '已刪除的帳號'}｜${taipeiTime(createdAt)}${duplicate}`, '', block(body));
  }
  if (item.move) lines.push('', '顯示樣子：由 GitHub 轉換，內容、作者、日期不變。');
  return lines.join('\n');
}

function disqusSection(comment, hashes, converted) {
  const place = hashes.has(sha1(comment.slug ?? '')) ? '已存在' : converted.has(comment.slug) ? '從 issue 轉換' : '要新建';
  const lines = [
    `### 留言 ${comment.id}：${DISQUS_STATUS[comment.status]}`, '',
    `- 理由：${comment.reason}`,
    `- 作者：${comment.author}`,
    `- 日期：${taipeiTime(comment.createdAt)}（台北時間）`,
    `- 舊網址：${comment.link}`,
    `- 線上網址：${comment.url ?? '對不到唯一一篇文章'}`,
  ];
  if (comment.status !== 'skip' && comment.slug) lines.push(`- 討論：\`${comment.slug}\`（${place}）`);
  if (comment.replyTo) lines.push(`- 回覆：${comment.replyTo}`);
  lines.push('', '內容：', '', block(comment.text));
  if (comment.status !== 'skip') lines.push('', '寫入 GitHub 的內容：', '', block(comment.body));
  return lines.join('\n');
}

export function renderReport({ source, target, disqus, gitalk, discussions, blockers }) {
  const hashes = new Set(discussions.map(d => findSha1(d.body)));
  const count = status => disqus.comments.filter(comment => comment.status === status).length;
  const gitalkCount = move => gitalk.filter(item => item.move === move).reduce((sum, item) => sum + item.comments.length, 0);
  const converted = new Set(gitalk.filter(({ move }) => move).map(({ slug }) => slug));
  const toCreate = [...new Map(disqus.comments
    .filter(({ status, slug, url }) => status === 'move' && url && !hashes.has(sha1(slug)) && !converted.has(slug))
    .map(({ slug, url }) => [slug, url]))];

  return redact([
    '# 留言搬移清單',
    '',
    `- Disqus 來源：${source}`,
    `- 留言 repo：Discussions ${target.discussionsEnabled ? '已開啟' : '還沒開啟'}`,
    `- Gitalk：搬 ${gitalkCount(true)}、不搬 ${gitalkCount(false)}`,
    `- Disqus：要搬 ${count('move')}、已搬過 ${count('done')}、不搬 ${count('skip')}、新的 ${count('new')}`,
    `- 沒列出內容的 Disqus 留言：${Object.entries(IGNORED).map(([state, label]) => `${label} ${disqus.ignored.filter(post => post.state === state).length}`).join('、')}`,
    '',
    '## 寫入前還缺什麼',
    '',
    ...(blockers.length ? blockers.map(text => `- ${text}`) : ['- 沒有']),
    '',
    '## 要新建的討論',
    '',
    ...(toCreate.length ? toCreate.map(([slug, url]) => `${block(discussionBody(slug, url))}\n`) : ['沒有', '']),
    '## Gitalk',
    '',
    gitalk.map(gitalkSection).join('\n\n'),
    '',
    '## Disqus',
    '',
    disqus.comments.map(comment => disqusSection(comment, hashes, converted)).join('\n\n'),
    '',
  ].join('\n'));
}
