import { firstReplyAt } from "../fairness.js";

const day = 86400000;
const moscow = 10800000;
const index = (time) => Math.floor((time + moscow) / day);

export function overview(get, all, days, now = Date.now()) {
  const start = index(now) - days * 2 + 1;
  const series = Array.from({ length: days * 2 }, (_, i) => ({
    date: (start + i) * day,
    views: 0,
    applications: 0,
    replies: 0,
    fast: 0,
  }));
  const ranking = new Map();
  for (const row of all(
    "SELECT day,sum(n) n FROM views WHERE day BETWEEN ? AND ? GROUP BY day",
    start,
    index(now),
  ))
    series[row.day - start].views = row.n;
  // Include replies to older applications. Never send message bodies or identities to the client.
  for (const { job, data } of all(
    `SELECT job,json_remove(data,'$.cv','$.letter','$.terms') AS data
    FROM applications WHERE json_extract(data,'$.sent') <= ?
    AND (json_extract(data,'$.sent') >= ? OR json_extract(data,'$.replyAt') >= ?
         OR json_extract(data,'$.replyAt') IS NULL)`,
    now,
    start * day - moscow,
    start * day - moscow,
  )) {
    const a = JSON.parse(data);
    if (!Number.isFinite(a.sent) || a.sent > now) continue;
    const i = index(a.sent) - start;
    if (i >= 0) series[i].applications++;
    if (i >= days) ranking.set(job, (ranking.get(job) || 0) + 1);
    const at = firstReplyAt(a);
    if (at === null || at > now || index(at) < start) continue;
    const d = series[index(at) - start];
    d.replies++;
    if (at - a.sent <= day) d.fast++;
  }
  const top = [...ranking]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 5)
    .map(([id, count]) => ({
      id,
      count,
      ...get(
        "SELECT json_extract(data,'$.title') title,json_extract(data,'$.company') company FROM vacancies WHERE id=?",
        id,
      ),
    }));
  const totals = get(`SELECT
    (SELECT count(*) FROM accounts WHERE employer=0) candidates,
    (SELECT count(*) FROM companies) companies,
    (SELECT count(*) FROM vacancies WHERE closed=0 AND NOT coalesce(json_extract(data,'$.blocked'),0)) active`);
  return { now, series, top, totals };
}
