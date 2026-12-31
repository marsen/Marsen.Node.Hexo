#!/usr/bin/env node
// 把舊留言搬到 giscus 用的 GitHub Discussions。預設只列清單，不寫入。
//   node tools/migrate-comments/index.mjs                             讀公開的 Disqus 留言
//   node tools/migrate-comments/index.mjs --export <匯出檔.xml>        讀匯出檔
//   node tools/migrate-comments/index.mjs --export <匯出檔.xml> --write 寫入
import { readFileSync } from 'node:fs';
import { parseOptions } from './options.mjs';
import { fetchPublicPosts, parseExport } from './disqus.mjs';
import { createReader, createWriter } from './github.mjs';
import { run } from './run.mjs';

const REPO = { owner: 'marsen', name: 'marsen.github.io', category: 'Announcements' };

const { exportPath, write } = parseOptions(process.argv.slice(2));
await run({
  source: exportPath ? '匯出檔' : '公開的嵌入頁（正式搬移以匯出檔為準）',
  loadPosts: () => (exportPath ? parseExport(readFileSync(exportPath, 'utf8')) : fetchPublicPosts('marsenlin')),
  reader: createReader(REPO),
  createWriter: write ? createWriter : null,
  print: text => process.stdout.write(`${text}\n`),
});
