/* ============================================================
   report/index.js — the report stage front door.

   reconcile() first (it is the thing that can fail), then the page.
   Both are also exported on their own so the CLI can run either.
   ============================================================ */

import { ctxLog } from './_common.js';
import { reconcile } from './reconcile.js';
import { buildReport } from './report.js';

export { reconcile, readSource } from './reconcile.js';
export { buildReport, buildTree, surveyMetaKeys } from './report.js';

export const descriptor = {
  name: 'report',
  requires: ['load'],
  writes: ['report.html', 'report.json'],
};

/**
 * @returns {Promise<{reconcile:object, report:{html:string,json:object,files:string[]}}>}
 */
export async function runReport(ctx, opts = {}) {
  const log = ctxLog(ctx, 'report');
  const recon = await reconcile(ctx, opts);
  const report = await buildReport(ctx, { ...opts, reconcile: recon });
  log.info(`reconciliation ${recon.status} · report: ${report.files[0]}`);
  return { reconcile: recon, report };
}
