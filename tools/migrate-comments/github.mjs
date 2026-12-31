import { spawn } from 'node:child_process';

/** 用 gh 的登入狀態呼叫 API，腳本不碰權杖 */
export function ghApi(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn('gh', ['api', ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve(JSON.parse(stdout));
      else reject(new Error(`gh api 失敗：${stderr.trim()}`));
    });
    child.stdin.end(input ?? '');
  });
}

const graphqlWith = api => async (query, variables) => {
  const { data } = await api(['graphql', '--input', '-'], JSON.stringify({ query, variables }));
  return data;
};

async function allPages(fetchPage) {
  const nodes = [];
  let after = null;
  do {
    const page = await fetchPage(after);
    nodes.push(...page.nodes);
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);
  return nodes;
}

const PAGE = 'pageInfo { hasNextPage endCursor }';
const COMMENT = 'id body createdAt author { login }';

/** 只有讀取，擋下任何 mutation */
export function createReader({ owner, name, category }, api = ghApi) {
  const send = graphqlWith(api);
  const query = (text, variables) => {
    if (/\bmutation\b/.test(text)) throw new Error('讀取用的物件不可以送 mutation');
    return send(text, variables);
  };
  const repo = `repos/${owner}/${name}`;

  const listReplies = commentId => allPages(async after => (await query(
    `query($commentId: ID!, $after: String) { node(id: $commentId) { ... on DiscussionComment {
      replies(first: 100, after: $after) { ${PAGE} nodes { ${COMMENT} } } } } }`,
    { commentId, after },
  )).node.replies);

  const listComments = async discussionId => {
    const comments = await allPages(async after => (await query(
      `query($discussionId: ID!, $after: String) { node(id: $discussionId) { ... on Discussion {
        comments(first: 100, after: $after) { ${PAGE} nodes { ${COMMENT} replies { totalCount } } } } } }`,
      { discussionId, after },
    )).node.comments);
    const all = [];
    for (const { replies, ...comment } of comments) {
      all.push(comment);
      if (replies.totalCount) all.push(...await listReplies(comment.id));
    }
    return all;
  };

  return {
    async getTarget() {
      const { repository } = await query(
        `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {
          id hasDiscussionsEnabled discussionCategories(first: 100) { nodes { id name } } } }`,
        { owner, name },
      );
      return {
        repositoryId: repository.id,
        discussionsEnabled: repository.hasDiscussionsEnabled,
        categoryId: repository.discussionCategories.nodes.find(node => node.name === category)?.id ?? null,
      };
    },

    /** 直接列出整個分類，不用搜尋 API（剛寫入的內容可能還搜不到） */
    async listDiscussions(categoryId) {
      const discussions = await allPages(async after => (await query(
        `query($owner: String!, $name: String!, $categoryId: ID!, $after: String) {
          repository(owner: $owner, name: $name) { discussions(first: 100, after: $after, categoryId: $categoryId) {
            ${PAGE} nodes { id number url title body } } } }`,
        { owner, name, categoryId, after },
      )).repository.discussions);
      for (const discussion of discussions) discussion.comments = await listComments(discussion.id);
      return discussions;
    },

    async listIssueComments(issue) {
      const comments = await api([`${repo}/issues/${issue}/comments?per_page=100`]);
      return comments.map(({ body, created_at, user }) => ({ body, createdAt: created_at, author: { login: user.login } }));
    },

    /** 部署 repo 的檔案清單，就是線上現有的頁面 */
    async listSitePaths() {
      const { tree, truncated } = await api([`${repo}/git/trees/HEAD?recursive=1`]);
      if (truncated) throw new Error('檔案清單不完整，不能拿來對應網址');
      return tree.map(({ path }) => path);
    },
  };
}

export function createWriter(api = ghApi) {
  const send = graphqlWith(api);
  return {
    async createDiscussion(input) {
      const data = await send(
        'mutation($input: CreateDiscussionInput!) { createDiscussion(input: $input) { discussion { id } } }',
        { input },
      );
      return data.createDiscussion.discussion.id;
    },
    async updateDiscussion({ id, title, body }) {
      await send(
        'mutation($input: UpdateDiscussionInput!) { updateDiscussion(input: $input) { discussion { id } } }',
        { input: { discussionId: id, title, body } },
      );
    },
    async addComment({ discussionId, replyToId, body }) {
      const data = await send(
        'mutation($input: AddDiscussionCommentInput!) { addDiscussionComment(input: $input) { comment { id } } }',
        { input: { discussionId, replyToId, body } },
      );
      return data.addDiscussionComment.comment.id;
    },
  };
}
