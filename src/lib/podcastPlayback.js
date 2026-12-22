// Rules for the podcast player's skip, speed and resume features. No native imports, so node can test them.
export const SKIP_SECONDS = 30;
export const SPEEDS = [1, 1.25, 1.5, 2];
export const MAX_SAVED_POSITIONS = 50;
const MIN_SAVED_SECONDS = 10;   // less than this is not worth coming back to
const FINISHED_WITHIN_SECONDS = 30;

export function nextSpeed(speed) {
  return SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
}

export function parseSpeed(text) {
  const speed = Number(text);
  return SPEEDS.includes(speed) ? speed : 1;
}

export function skipTarget(position, duration, delta) {
  const target = Math.max(0, position + delta);
  return duration > 0 ? Math.min(target, duration) : target;
}

// The native player stays at the end after an episode finishes; play() there does nothing until it is rewound.
export function isAtEnd(position, duration) {
  return duration > 0 && duration - position < 1;
}

// Returns the new { guid: seconds } map, or the same object when there is nothing to change.
export function rememberPosition(positions, guid, position, duration) {
  const finished = duration > 0 && duration - position < FINISHED_WITHIN_SECONDS;
  if (!finished && !(position >= MIN_SAVED_SECONDS)) return positions;
  const { [guid]: previous, ...rest } = positions;
  if (finished) return previous === undefined ? positions : rest;
  const entries = [...Object.entries(rest), [guid, Math.floor(position)]];
  return Object.fromEntries(entries.slice(-MAX_SAVED_POSITIONS));
}

export function parsePositions(text) {
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, seconds]) => Number.isFinite(seconds)));
  } catch {
    return {};
  }
}
