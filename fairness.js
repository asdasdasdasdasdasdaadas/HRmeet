const day = 86400000;
export const originalDue = (a, x) =>
  a.firstDueAt ?? a.dueAt ?? a.sent + x.days * day;
const afterSent = (a, t) => Number.isFinite(t) && t >= a.sent;
export const decisionAt = (a) =>
  ["Приглашение", "Отказ"].includes(a.status) && afterSent(a, a.decided)
    ? a.decided
    : null;

export function firstReplyAt(a) {
  if (afterSent(a, a.replyAt)) return a.replyAt;
  // Older threads may have a dated reply but no stored replyAt.
  const times = [
    decisionAt(a),
    a.previous?.at,
    ...(a.messages || []).filter((m) => m.employer).map((m) => m.at),
    ...(a.feedback || [])
      .filter((f) => f.kind !== "deadline" && !f.until)
      .map((f) => f.at),
  ].filter((t) => afterSent(a, t));
  return times.length ? Math.min(...times) : null;
}

export function firstReplyDeadline(a) {
  const deadlines = [a.firstDueAt ?? a.dueAt];
  for (const f of a.feedback || [])
    if (
      f.until &&
      (!a.firstDueAt ||
        !Number.isFinite(a.appeal?.replied) ||
        f.at < a.appeal.replied)
    )
      deadlines.push(f.dueAt ?? new Date(f.until + "T23:59:59").getTime());
  const known = deadlines.filter((t) => afterSent(a, t));
  return known.length ? Math.min(...known) : null;
}

export function firstReplyOutcome(
  a,
  now = Date.now(),
  due = firstReplyDeadline(a),
) {
  if (!Number.isFinite(due)) return null;
  const reply = firstReplyAt(a);
  if (reply !== null && reply <= now) return reply <= due ? "onTime" : "late";
  if (a.status === "Отозван") return null;
  return now > due ? "overdue" : "pending";
}
export function snapshot(x) {
  return {
    skills: x.skills,
    exp: x.exp,
    format: x.format,
    task: x.task,
    min: x.min,
    max: x.max,
  };
}
// Demo rows can have only an estimate. Real deadlines are saved with the application.
export const promiseDate = (a, x) =>
  firstReplyDeadline(a) ?? (x && !x.owner ? originalDue(a, x) : null);
export function noticeBlock(a, x, now = Date.now()) {
  if (a.status) return "Решение принято";
  if (firstReplyAt(a) !== null) return "Первый ответ уже отправлен";
  if (a.feedback?.some((f) => f.kind === "deadline" || f.until))
    return "Срок уже сообщён";
  if (!Number.isFinite(promiseDate(a, x))) return "Срок не указан";
  if (promiseDate(a, x) < now) return "Срок прошёл";
  return "";
}
export const displayDue = (time) =>
  new Date(time).toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
export function makeNotice(a, x, at) {
  const dueAt = originalDue(a, x);
  const until = new Date(dueAt).toISOString().slice(0, 10);
  return {
    kind: "deadline",
    dueAt,
    at,
    until,
    text:
      "Групповое уведомление компании. Первый ответ по вакансии «" +
      x.title +
      "» ожидается до " +
      displayDue(dueAt) +
      ". Это уведомление не считается первым ответом или решением и не подтверждает просмотр резюме.",
  };
}
export function evidence(reason, x) {
  switch (reason) {
    case "Опыт работы":
      return x.exp;
    case "Профессиональные навыки":
      return x.skills;
    case "График или формат работы":
      return x.format;
    case "Условия оплаты":
      return (
        [x.min, x.max]
          .map((n) => (n * 1000).toLocaleString("ru-RU"))
          .join(" – ") + " ₽"
      );
    default:
      return x.task;
  }
}
function words(text) {
  return new Set(
    text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/ё/g, "е")
      .match(/\p{L}{3,}/gu) || [],
  );
}
export function similar(a, b) {
  const left = words(a),
    right = words(b);
  if (!left.size || !right.size) return false;
  const shared = [...left].filter((w) => right.has(w)).length;
  return shared / Math.max(left.size, right.size) >= 0.85;
}
export function refusalIssue(message, others) {
  if (words(message).size < 4)
    return "Опишите конкретный факт из резюме и объясните, как он связан с вакансией.";
  if (
    /(?:ваканси[яю]|набор|позици[яю])\s+(?:уже\s+)?(?:закры|приостанов)|закрыли\s+(?:набор|вакансию)/iu.test(
      message,
    )
  )
    return "Вакансия ещё открыта. Если подбор завершён, закройте набор в разделе «Вакансии».";
  if (others.some((a) => a.explanation && similar(message, a.explanation)))
    return "Такое объяснение уже отправляли другому кандидату. Укажите, что именно в этом отклике повлияло на решение.";
  return "";
}
