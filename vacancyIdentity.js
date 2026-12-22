// Canonical fields shared by the public catalogue and publication validation.
export const vacancyText = (value) => String(value ?? "").normalize("NFC").trim()
  .toLowerCase().replaceAll("ё", "е").replace(/[‐‑‒–—−]/g, "-")
  .replace(/\s*([/:,-])\s*/g, "$1").replace(/\s+/g, " ");

export const normalizedSchedule = (job) => vacancyText(job.passport?.schedule || job.schedule);
const city = (job) => vacancyText(job.city ?? job.location);

export function duplicatesOpenVacancy(existing, incoming) {
  if (city(existing) !== city(incoming) || !["title", "format"].every((field) => vacancyText(existing[field]) === vacancyText(incoming[field]))) return false;
  const oldContract = vacancyText(existing.contract);
  const newContract = vacancyText(incoming.contract);
  const oldSchedule = normalizedSchedule(existing);
  const newSchedule = normalizedSchedule(incoming);
  // A record without one of these fields isn't proof of a different opening.
  const different = (a, b) => a && b && a !== b;
  return !different(oldContract, newContract) && !different(oldSchedule, newSchedule);
}
