import { Parser } from 'htmlparser2';

// 只收這些欄位。ipAddress、author/email、author/username、author/link 不會被讀進來
const THREAD_FIELDS = { 'disqus/thread/link': 'link', 'disqus/thread/isDeleted': 'isDeleted' };
const POST_FIELDS = {
  'disqus/post/author/name': 'author',
  'disqus/post/message': 'message',
  'disqus/post/createdAt': 'createdAt',
  'disqus/post/isDeleted': 'isDeleted',
  'disqus/post/isSpam': 'isSpam',
  'disqus/post/isApproved': 'isApproved',
};

/** Disqus 把連結換成 disq.us 轉址，還原成原網址 */
function originalUrl(href) {
  if (!URL.canParse(href)) return href;
  const url = new URL(href);
  if (url.hostname !== 'disq.us' || !url.searchParams.has('url')) return href;
  return url.searchParams.get('url').replace(/:[\w-]+$/, '');
}

function linkText(text, href) {
  if (/^(https?:\/\/|www\.)/.test(text)) return href;
  if (!/^https?:/.test(href) || /^https?:\/\/(www\.)?disqus\.com\/by\//.test(href)) return text;
  return `${text} (${href})`;
}

/** Disqus 的 HTML 轉純文字。連結顯示的字可能被縮短，改用完整網址 */
export function htmlToText(html) {
  let output = '';
  let link = null;
  const parser = new Parser({
    onopentag(name, attributes) {
      if (name === 'br') output += '\n';
      if (name === 'a') link = { href: originalUrl(attributes.href ?? ''), text: '' };
    },
    ontext(text) {
      if (link) link.text += text;
      else output += text;
    },
    onclosetag(name) {
      if (name === 'p') output += '\n\n';
      if (name === 'a' && link) {
        output += linkText(link.text, link.href);
        link = null;
      }
    },
  });
  parser.end(html);
  return output.trim();
}

function toPost(raw) {
  const state = raw.isDeleted ? 'deleted' : raw.isSpam ? 'spam' : raw.isApproved ? 'ok' : 'unapproved';
  const post = { id: raw.id, parentId: raw.parentId, state };
  if (state !== 'ok') return post;
  const createdAt = new Date(raw.createdAt.endsWith('Z') ? raw.createdAt : `${raw.createdAt}Z`);
  if (!raw.id || !raw.author || !raw.link || Number.isNaN(createdAt.getTime())) {
    throw new Error(`Disqus 留言 ${raw.id} 缺少作者、日期或文章網址`);
  }
  return { ...post, link: raw.link, author: raw.author, createdAt: createdAt.toISOString(), text: htmlToText(raw.message) };
}

export function parseExport(xml) {
  const threads = new Map();
  const rawPosts = [];
  const path = [];
  let item = null;
  let field = null;

  const parser = new Parser({
    onopentag(name, attributes) {
      path.push(name);
      const current = path.join('/');
      const id = attributes['dsq:id'];
      if (current === 'disqus/thread') {
        item = { link: '', isDeleted: '' };
        threads.set(id, item);
      } else if (current === 'disqus/post') {
        item = { id, parentId: null, threadId: null, author: '', message: '', createdAt: '', isDeleted: '', isSpam: '', isApproved: '' };
        rawPosts.push(item);
      } else if (current === 'disqus/post/thread') item.threadId = id;
      else if (current === 'disqus/post/parent') item.parentId = id;
      field = THREAD_FIELDS[current] ?? POST_FIELDS[current] ?? null;
    },
    ontext(text) {
      if (field) item[field] += text;
    },
    onclosetag() {
      path.pop();
      field = null;
    },
  }, { xmlMode: true });
  parser.end(xml);

  if (!threads.size || !rawPosts.length) throw new Error('這不是 Disqus 匯出檔，或裡面沒有留言');
  return rawPosts.map(raw => {
    const thread = threads.get(raw.threadId);
    return toPost({
      ...raw,
      link: thread?.link.trim(),
      createdAt: raw.createdAt.trim(),
      isDeleted: raw.isDeleted.trim() === 'true' || thread?.isDeleted.trim() === 'true',
      isSpam: raw.isSpam.trim() === 'true',
      isApproved: raw.isApproved.trim() !== 'false',
    });
  });
}

/** 公開的最新留言 RSS，只拿來找有留言的頁面（時間不準，也沒有回覆關係） */
export function parseRssLinks(xml) {
  const links = new Set();
  const path = [];
  let link = '';
  const parser = new Parser({
    onopentag(name) {
      path.push(name);
      link = '';
    },
    ontext(text) {
      if (path.join('/') === 'rss/channel/item/link') link += text;
    },
    onclosetag() {
      if (path.join('/') === 'rss/channel/item/link') links.add(link.trim().replace(/#.*$/, ''));
      path.pop();
    },
  }, { xmlMode: true });
  parser.end(xml);
  return [...links];
}

export function parseEmbed(html) {
  const json = html.match(/id="disqus-threadData">(.*?)<\/script>/s)?.[1];
  if (!json) throw new Error('Disqus 嵌入頁的格式變了，讀不到留言');
  const { cursor, response } = JSON.parse(json);
  if (cursor.hasNext) throw new Error('Disqus 嵌入頁有下一頁，請改用匯出檔');
  return response.posts.map(post => toPost({
    id: post.id,
    parentId: post.parent === null ? null : String(post.parent),
    link: response.thread.link,
    author: post.author.name,
    message: post.message,
    createdAt: post.createdAt,
    isDeleted: post.isDeleted,
    isSpam: post.isSpam,
    isApproved: post.isApproved,
  }));
}

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`讀不到 ${new URL(url).hostname}：HTTP ${response.status}`);
  return response.text();
}

export async function fetchPublicPosts(shortname) {
  const links = parseRssLinks(await fetchText(`https://${shortname}.disqus.com/latest.rss`));
  const posts = [];
  for (const link of links) {
    const query = new URLSearchParams({ base: 'default', f: shortname, t_u: link });
    posts.push(...parseEmbed(await fetchText(`https://disqus.com/embed/comments/?${query}`)));
  }
  return posts;
}
