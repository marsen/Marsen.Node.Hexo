import { realpathSync } from 'node:fs';
import { relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const PROJECT = realpathSync(fileURLToPath(new URL('../../', import.meta.url)));

export function parseOptions(args, project = PROJECT) {
  const { values } = parseArgs({ args, options: { export: { type: 'string' }, write: { type: 'boolean', default: false } } });
  if (values.write && !values.export) throw new Error('--write 要和 --export <匯出檔> 一起用');
  if (values.export === undefined) return { exportPath: null, write: false };

  const exportPath = realpathSync(values.export);
  const fromProject = relative(project, exportPath);
  if (!fromProject.startsWith('..') && !isAbsolute(fromProject)) {
    throw new Error('匯出檔有 email 和 IP，不可以放在專案目錄裡');
  }
  return { exportPath, write: values.write };
}
