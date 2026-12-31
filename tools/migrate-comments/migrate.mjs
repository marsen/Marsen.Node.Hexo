import { discussionBody, findDisqusId, findSha1, sha1, sha1Marker } from './format.mjs';

/**
 * 實際寫入。每一步寫之前都已對過現況，所以失敗後重跑會從沒完成的地方接續。
 * writer 是唯一能改 GitHub 的物件，試跑不會建立它。
 */
export async function migrate({ target, disqus, gitalk, discussions, reader, writer, log }) {
  for (const item of gitalk.filter(({ status }) => status === 'retitle')) {
    const { id, body } = item.discussion;
    const hash = sha1(item.slug);
    await writer.updateDiscussion({
      id,
      title: item.slug,
      body: findSha1(body) === hash ? body : `${body}\n\n${sha1Marker(item.slug)}`,
    });
    log(`#${item.issue} 已補標題和 sha1`);
  }

  const discussionIds = new Map(discussions.map(d => [findSha1(d.body), d.id]));
  for (const { slug, discussion } of gitalk) if (discussion) discussionIds.set(sha1(slug), discussion.id);
  const commentIds = new Map(discussions.flatMap(d => d.comments).map(c => [findDisqusId(c.body), c.id]));

  for (const comment of disqus.comments.filter(({ status }) => status === 'move')) {
    const hash = sha1(comment.slug);
    if (!discussionIds.has(hash)) {
      discussionIds.set(hash, await writer.createDiscussion({
        repositoryId: target.repositoryId,
        categoryId: target.categoryId,
        title: comment.slug,
        body: discussionBody(comment.slug, comment.url),
      }));
      log(`已建立討論 ${comment.slug}`);
    }
    commentIds.set(comment.id, await writer.addComment({
      discussionId: discussionIds.get(hash),
      replyToId: comment.replyTo ? commentIds.get(comment.replyTo) : null,
      body: comment.body,
    }));
    log(`已搬留言 ${comment.id}`);
  }

  verify({ disqus, gitalk, discussions: await reader.listDiscussions(target.categoryId) });
  log('核對完成：應搬的留言都在對應的討論裡，沒有重複');
}

/** 重新讀一次 GitHub，確認每則應搬的留言剛好一份，而且在對的討論裡 */
export function verify({ disqus, gitalk, discussions }) {
  const problems = [];
  const slugs = new Set();
  for (const comment of disqus.comments.filter(({ status }) => status === 'move' || status === 'done')) {
    slugs.add(comment.slug);
    const places = discussions.flatMap(d => d.comments
      .filter(c => findDisqusId(c.body) === comment.id)
      .map(() => findSha1(d.body)));
    if (places.length !== 1 || places[0] !== sha1(comment.slug)) problems.push(`留言 ${comment.id} 應該剛好一份，找到 ${places.length} 份`);
  }
  for (const item of gitalk.filter(({ move }) => move)) slugs.add(item.slug);
  for (const slug of slugs) {
    const count = discussions.filter(d => d.title === slug && findSha1(d.body) === sha1(slug)).length;
    if (count !== 1) problems.push(`${slug} 應該剛好一個討論，找到 ${count} 個`);
  }
  if (problems.length) throw new Error(`核對沒過：\n${problems.join('\n')}`);
}
