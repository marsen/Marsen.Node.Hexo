import { findDisqusId } from './format.mjs';
import { migrate } from './migrate.mjs';
import { planDisqus, planGitalk, writeBlockers } from './plan.mjs';
import { renderReport } from './report.mjs';
import { DISQUS_REVIEWED, GITALK_ISSUES } from './reviewed.mjs';

/** createWriter 是 null 就是試跑：只讀取、只列清單 */
export async function run({ source, loadPosts, reader, createWriter, print, reviewed = DISQUS_REVIEWED, issues = GITALK_ISSUES }) {
  const posts = await loadPosts();
  const target = await reader.getTarget();
  const discussions = target.categoryId ? await reader.listDiscussions(target.categoryId) : [];
  const disqus = planDisqus({ posts, reviewed, sitePaths: await reader.listSitePaths(), discussions });
  const gitalk = planGitalk({ issues, discussions });
  for (const item of gitalk) {
    // 轉換後 issue 的留言在討論裡，和搬過來的 Disqus 留言放在一起
    item.comments = item.discussion?.comments.filter(({ body }) => !findDisqusId(body))
      ?? await reader.listIssueComments(item.issue);
  }

  const blockers = writeBlockers({ target, disqus, gitalk });
  print(renderReport({ source, target, disqus, gitalk, discussions, blockers }));

  if (!createWriter) return;
  if (blockers.length) throw new Error(`還不能寫入：\n${blockers.join('\n')}`);
  await migrate({ target, disqus, gitalk, discussions, reader, writer: createWriter(), log: print });
}
