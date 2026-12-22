export const isFast = (j) => (j.owner ? j.fastReply === true : j.days <= 1);
export const speedMinutes = (j) =>
  j.owner ? (j.medianMinutes ?? Infinity) : j.days * 1440;
export const bySpeed = (a, b) => speedMinutes(a) - speedMinutes(b) || 0;
export function timeLabel(minutes) {
  if (!Number.isFinite(minutes)) return "Мало данных";
  if (minutes < 1) return "< 1 мин";
  if (minutes < 60) return minutes + " мин";
  if (minutes < 1440)
    return (
      Math.floor(minutes / 60) +
      " ч" +
      (minutes % 60 ? " " + (minutes % 60) + " мин" : "")
    );
  return (
    Math.floor(minutes / 1440) +
    " дн." +
    (minutes % 1440 >= 60 ? " " + Math.floor((minutes % 1440) / 60) + " ч" : "")
  );
}
