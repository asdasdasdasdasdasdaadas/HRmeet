// One entry per short-lived browser cookie, ordered by most recent ping.
export function createPresence(clock = Date.now) {
  const seen = new Map();
  function count() {
    const cutoff = clock() - 60000;
    for (const [id, at] of seen) {
      if (at > cutoff) break;
      seen.delete(id);
    }
    return seen.size;
  }
  return {
    count,
    touch(id) {
      count();
      seen.delete(id);
      if (seen.size >= 100000) seen.delete(seen.keys().next().value);
      seen.set(id, clock());
    },
  };
}
