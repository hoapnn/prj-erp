// Documents analysis (pure): library by status, category and folder, expiring documents, reviews waiting, storage,
// stale documents and activity by month. Documents arrive already filtered to what the person may see.
import { bucketMonths, groupSum, monthKeys, share } from '../../platform/report/aggregate';
import { dayDiffISO, plusDays } from '../../platform/report/dates';

export const EXPIRING_DAYS = 45;
export const STALE_DAYS = 180;

const currentVersion = (d) => d.versions[d.versions.length - 1];
const sizeOf = (d) => Number(currentVersion(d)?.size) || 0;
const totalSize = (d) => d.versions.reduce((s, v) => s + (Number(v.size) || 0), 0);

/** The top-level folder a folder sits in, as { id, name } */
export function rootOf(folderId, folders) {
  let f = folders.find((x) => x.id === folderId);
  while (f && f.parent && folders.some((x) => x.id === f.parent)) f = folders.find((x) => x.id === f.parent);
  return f || null;
}

/** docs: [{ ...doc }], folders: all folders the person may see; today as ISO day */
export function docsReport({ docs, folders, today, expiringDays = EXPIRING_DAYS, staleDays = STALE_DAYS }) {
  const live = docs.filter((d) => d.status !== 'archived');
  const status = { draft: 0, in_review: 0, approved: 0, rejected: 0, archived: 0 };
  for (const d of docs) status[d.status] = (status[d.status] || 0) + 1;

  const expiring = live
    .filter((d) => d.expires && dayDiffISO(today, d.expires) <= expiringDays)
    .map((d) => ({ id: d.id, number: d.number, name: d.name, owner: d.owner, expires: d.expires, daysLeft: dayDiffISO(today, d.expires) }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const waiting = docs
    .filter((d) => d.status === 'in_review' && d.review)
    .map((d) => ({ id: d.id, number: d.number, name: d.name, requester: d.review.requester, approvers: d.review.approvers || [], at: d.review.at, age: dayDiffISO(d.review.at, today) }))
    .sort((a, b) => b.age - a.age);

  const decided = docs.flatMap((d) => (d.reviews || []).map((r) => r.status));
  const cutoff = plusDays(today, -staleDays);
  const stale = live.filter((d) => d.updatedAt && d.updatedAt < cutoff).map((d) => ({ id: d.id, number: d.number, name: d.name, owner: d.owner, updatedAt: d.updatedAt, age: dayDiffISO(d.updatedAt, today) })).sort((a, b) => b.age - a.age);

  const bytes = live.reduce((s, d) => s + totalSize(d), 0);
  const months = monthKeys(12, today);
  const events = docs.flatMap((d) => d.versions.map((v) => ({ at: v.at })));
  return {
    total: docs.length,
    live: live.length,
    status,
    byCategory: groupSum(live, (d) => d.category || 'other'),
    byFolder: groupSum(live, (d) => rootOf(d.folder, folders)?.name || '—'),
    byOwner: groupSum(live, (d) => d.owner),
    expiring,
    expired: expiring.filter((x) => x.daysLeft < 0).length,
    waiting,
    oldestWaiting: waiting.length ? waiting[0].age : 0,
    reviewOutcome: { approved: decided.filter((s) => s === 'approved').length, rejected: decided.filter((s) => s === 'rejected').length },
    approvalRate: decided.length ? share(decided.filter((s) => s === 'approved').length, decided.length) : null,
    bytes,
    currentBytes: live.reduce((s, d) => s + sizeOf(d), 0),
    versionsPerDoc: live.length ? Math.round((live.reduce((s, d) => s + d.versions.length, 0) / live.length) * 10) / 10 : null,
    storageByCategory: groupSum(live, (d) => d.category || 'other', totalSize),
    stale,
    unshared: live.filter((d) => !(d.share || []).length).length,
    months,
    uploadsByMonth: bucketMonths(events, (e) => e.at, () => 1, months),
  };
}
