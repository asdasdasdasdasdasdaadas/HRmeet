// Store only counts. Hour numbers use Moscow wall time on a UTC scale.
const HOUR = 3600000;
const moscowHour = ms => Math.floor(ms / HOUR) + 3;

export function createTraffic(db, clock = Date.now) {
  db.exec(`CREATE TABLE IF NOT EXISTS traffic_hours (
    hour INTEGER PRIMARY KEY, visits INTEGER NOT NULL
  )`);
  db.prepare("INSERT OR IGNORE INTO traffic_hours VALUES (?,0)").run(moscowHour(clock()));
  const increment = db.prepare(`INSERT INTO traffic_hours VALUES (?,1)
    ON CONFLICT(hour) DO UPDATE SET visits=visits+1`);
  const history = db.prepare("SELECT hour, visits FROM traffic_hours WHERE hour BETWEEN ? AND ?");
  const first = db.prepare("SELECT min(hour) AS start FROM traffic_hours");
  function report() {
    const now = moscowHour(clock());
    const date = new Date(now * HOUR);
    const today = now - date.getUTCHours();
    const { start } = first.get();
    const periods = {};
    function series(name, size, at) {
      periods[name] = Array.from({length:size}, (_,i) => ({
        time: at(i)*HOUR, visits: at(i+1) <= start ? null : 0
      }));
    }
    series("day",24,i => now-23+i);
    series("week",7,i => today+(i-6)*24);
    series("month",30,i => today+(i-29)*24);
    series("year",12,i => Date.UTC(date.getUTCFullYear(),date.getUTCMonth()-11+i,1)/HOUR);
    for (const {hour, visits} of history.all(periods.year[0].time/HOUR,now)) {
      for (const rows of Object.values(periods)) {
        const row = rows.findLast(r => r.time <= hour*HOUR);
        if (row) row.visits += visits;
      }
    }
    return { periods, start:start*HOUR };
  }
  return { report, visit: () => increment.run(moscowHour(clock())) };
}
