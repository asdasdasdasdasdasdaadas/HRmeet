export function coordinates(value) {
  if (
    typeof value !== "string" ||
    !/^\s*-?\d+(?:\.\d+)?(?:\s*,\s*|\s+)-?\d+(?:\.\d+)?\s*$/.test(value)
  )
    return null;
  const [lat, lon] = value
    .trim()
    .split(/[,\s]+/)
    .map(Number);
  return Math.abs(lat) <= 85.05 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}
export function workplace(input, check, str) {
  if (input.format === "Удалённо") return {};
  const point = str(input.point ?? "", 80, 0),
    address = str(input.address ?? "", 200, 0);
  check(
    !point || coordinates(point),
    400,
    "Укажите широту и долготу через запятую, например 55.7558, 37.6178",
  );
  return { point, address };
}
export function km([a, b], [c, d]) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((a - c) * r) / 2) ** 2 +
    Math.cos(a * r) * Math.cos(c * r) * Math.sin(((b - d) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(h, 1)));
}
