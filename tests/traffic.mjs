import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createTraffic } from "../server/traffic.mjs";
const db = new DatabaseSync(":memory:");
let now = Date.parse("2026-12-31T20:59Z");
const traffic = createTraffic(db,()=>now);
traffic.visit();
traffic.visit();
now += 60000;
traffic.visit();
const { periods } = createTraffic(db,()=>now).report();
for (const rows of Object.values(periods)) {
  assert.deepEqual(rows.slice(-3).map(r=>r.visits),[null,2,1]);
}
now += 24*3600000;
assert.equal(traffic.report().periods.day.reduce((n,r)=>n+r.visits,0),0);
now = Date.parse("2027-12-01T00:00Z");
assert.equal(traffic.report().periods.year[0].visits,1);
db.close();
