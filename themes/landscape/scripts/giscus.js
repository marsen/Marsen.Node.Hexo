'use strict';

// 在這裡檢查，不寫在模板：模板丟錯時 hexo generate 只印錯誤、產出空白頁，exit code 仍是 0
const REQUIRED = ['repo', 'repo_id', 'category'];

hexo.extend.filter.register('before_generate', function() {
  const giscus = this.config.giscus;
  if (!giscus || !giscus.category_id) return;
  const missing = REQUIRED.filter(key => !giscus[key]);
  if (missing.length) throw new Error(`_config.yml 的 giscus 缺少：${missing.join('、')}`);
});
