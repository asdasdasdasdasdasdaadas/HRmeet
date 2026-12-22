export function validInn(n) {
  if (!/^\d{10}(\d{2})?$/.test(n) || /^0+$/.test(n)) return false;
  const test = (w) =>
    (w.reduce((t, v, i) => t + v * Number(n[i]), 0) % 11) % 10 ===
    Number(n[w.length]);
  return n.length === 10
    ? test([2, 4, 10, 3, 5, 9, 4, 6, 8])
    : test([7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) &&
        test([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8]);
}
