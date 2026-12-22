// "20 min" under an hour, "2h 5m" beyond that; null once the start time has arrived (or there is none).
export function countdownTime(isoDate, now = Date.now()) {
  if (!isoDate) return null;
  const diffMs = new Date(isoDate).getTime() - now;
  if (!(diffMs > 0)) return null;
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
}
