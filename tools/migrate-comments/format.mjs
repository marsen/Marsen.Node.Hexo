import { createHash } from 'node:crypto';

const SHA1 = /<!-- sha1: ([0-9a-f]{40}) -->/;
const DISQUS_ID = /<!-- disqus:(\d+) -->/;
const URL_PATTERN = /https?:\/\/[^\s<>]+/g;
// 跳脫過的 email（a\_b@<!-- -->x.com）也要認得
const EMAIL = /[\w.+\\-]+@(?:<!-- -->)?[\w-]+(?:\.[\w-]+)+/g;
const IP = /\b(?:\d{1,3}\.){3}\d{1,3}\b|\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b/gi;

/** giscus 開 strict 時，用標題的 sha1 在內文裡找討論 */
export const sha1 = text => createHash('sha1').update(text).digest('hex');
export const sha1Marker = slug => `<!-- sha1: ${sha1(slug)} -->`;
export const findSha1 = body => body.match(SHA1)?.[1] ?? null;
export const findDisqusId = body => body.match(DISQUS_ID)?.[1] ?? null;

/** 跳脫 Markdown，讓畫面上的字和原文一樣。GitHub 認不得 \@ 和 \#，要用空註解隔開才不會通知人或連到 issue */
function escapeText(text) {
  return text
    .replace(/[\\`*_~[\]<>|]/g, '\\$&')
    .replace(/&(?=#?\w+;)/g, '\\&')
    .replace(/^(\s*)([-+=]|#+(?=\s|$))/gm, '$1\\$2')
    .replace(/^(\s*\d+)([.)])/gm, '$1\\$2')
    .replace(/@(?=\w)/g, '@<!-- -->')
    .replace(/#(?=\d)/g, '#<!-- -->')
    .replace(/\bGH-(?=\d)/gi, '$&<!-- -->');
}

/** 網址保持原樣，其他文字才跳脫 */
export function escapeMarkdown(text) {
  let result = '';
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    result += escapeText(text.slice(last, match.index)) + match[0];
    last = match.index + match[0].length;
  }
  return result + escapeText(text.slice(last));
}

export function taipeiTime(iso) {
  const shifted = new Date(new Date(iso).getTime() + 8 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16).replace('T', ' ');
}

export function commentBody({ id, author, createdAt, text }) {
  const name = escapeText(author.replace(/\s+/g, ' ').trim());
  return `從 Disqus 搬移｜原作者：${name}｜${taipeiTime(createdAt)}（台北時間）\n\n`
    + `${escapeMarkdown(text)}\n\n<!-- disqus:${id} -->`;
}

/** 和 giscus 自動建立的討論同格式：標題、文章網址、sha1 */
export const discussionBody = (slug, url) => `# ${slug}\n\n${url}\n\n${sha1Marker(slug)}`;

export const redact = text => text.replace(EMAIL, '[email 已隱藏]').replace(IP, '[IP 已隱藏]');
export const hasPersonalData = text => redact(text) !== text;
