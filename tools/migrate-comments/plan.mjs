import { commentBody, findDisqusId, findSha1, hasPersonalData, sha1 } from './format.mjs';

const SITE = 'https://blog.marsen.me';
const NOT_FOUND_PAGE = '404.html';

/** 去掉網域和日期。日期會因時區差一天，不拿來比對。404 頁不是文章，用檔名，和 giscus.ejs 的對應值相同 */
export function slugFromUrl(url) {
  if (!URL.canParse(url)) return null;
  const path = new URL(url).pathname;
  if (path === `/${NOT_FOUND_PAGE}`) return NOT_FOUND_PAGE;
  return path.match(/^\/\d{4}\/\d{2}\/\d{2}\/(.+?)\/?$/)?.[1] ?? null;
}

/** 剛好一筆才算找到，不猜 */
export function liveUrl(slug, sitePaths) {
  if (slug === NOT_FOUND_PAGE) return sitePaths.includes(slug) ? `${SITE}/${slug}` : null;
  const found = sitePaths.filter(path => path.endsWith(`/${slug}/index.html`));
  return found.length === 1 ? `${SITE}/${found[0].replace(/index\.html$/, '')}` : null;
}

/** GitHub 只有兩層，掛到最上層那則有搬的留言 */
function topMovedAncestor(post, postsById, moved) {
  let top = null;
  for (let id = post.parentId; id; id = postsById.get(id)?.parentId) {
    if (moved.has(id)) top = id;
  }
  return top;
}

export function planDisqus({ posts, reviewed, sitePaths, discussions }) {
  const ok = posts.filter(post => post.state === 'ok').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const postsById = new Map(posts.map(post => [post.id, post]));
  const moved = new Set(ok.filter(post => reviewed[post.id]?.move).map(post => post.id));
  const existing = new Set(discussions.flatMap(d => d.comments).map(c => findDisqusId(c.body)).filter(Boolean));

  const comments = ok.map(post => {
    const slug = slugFromUrl(post.link);
    const decision = reviewed[post.id];
    return {
      ...post,
      slug,
      url: slug && liveUrl(slug, sitePaths),
      status: !decision ? 'new' : !decision.move ? 'skip' : existing.has(post.id) ? 'done' : 'move',
      reason: decision?.reason ?? '新的，要人看過',
      replyTo: topMovedAncestor(post, postsById, moved),
      body: commentBody(post),
    };
  });

  const expected = Object.keys(reviewed).filter(id => reviewed[id].move);
  return {
    comments,
    ignored: posts.filter(post => post.state !== 'ok'),
    missing: expected.filter(id => !moved.has(id)),
  };
}

/** 轉換後標題和 sha1 還沒補，用內文第一個網址認是哪一篇 */
export function planGitalk({ issues, discussions }) {
  return issues.map(item => {
    if (!item.move) return { ...item, status: 'skip' };
    const hash = sha1(item.slug);
    const found = discussions.filter(d => findSha1(d.body) === hash
      || slugFromUrl(d.body.match(/https?:\/\/[^\s<>)]+/)?.[0]) === item.slug);
    if (found.length !== 1) return { ...item, status: found.length ? 'ambiguous' : 'waiting' };
    const [discussion] = found;
    const done = discussion.title === item.slug && findSha1(discussion.body) === hash;
    return { ...item, status: done ? 'done' : 'retitle', discussion };
  });
}

/** 擋下寫入的理由。空的才可以寫 */
export function writeBlockers({ target, disqus, gitalk }) {
  const blockers = [];
  if (!target.discussionsEnabled) blockers.push('留言 repo 還沒開啟 Discussions');
  else if (!target.categoryId) blockers.push('找不到 Announcements 分類');
  for (const item of gitalk) {
    if (item.status === 'waiting') blockers.push(`#${item.issue} 還沒轉到 Announcements`);
    if (item.status === 'ambiguous') blockers.push(`#${item.issue} 對到不只一個討論`);
  }
  for (const comment of disqus.comments) {
    if (comment.status === 'new') blockers.push(`留言 ${comment.id} 是新的，要人看過並加進 reviewed.mjs`);
    if (comment.status !== 'move') continue;
    if (!comment.url) blockers.push(`留言 ${comment.id} 對不到唯一一頁`);
    if (hasPersonalData(comment.body)) blockers.push(`留言 ${comment.id} 疑似有 email 或 IP`);
  }
  for (const id of disqus.missing) blockers.push(`來源裡沒有應搬的留言 ${id}`);
  return blockers;
}
