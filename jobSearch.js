// Use the same spelling rules in autocomplete, history, ranking and search.
export const normalizeQuery = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[\s\u2010-\u2015-]+/gu, " ")
    .trim();

export function jobMatcher(query) {
  const words = normalizeQuery(query).split(" ").filter(Boolean);
  return (job) => {
    if (!words.length) return true;
    const text = normalizeQuery(
      [
        job.title,
        job.company,
        job.skills,
        job.contract,
        job.test,
        job.city,
        job.format,
        job.exp,
        /^стаж[её]р/i.test(job.title) ? "стажировка стажировки" : "",
        job.part ? "частичная занятость подработка" : "полная занятость",
      ].join(" "),
    );
    return words.every((word) => text.includes(word));
  };
}
