"use client";

// How far through each lesson entry the learner is, 0 to 1, from what each
// kind of entry remembers in this browser:
// - a lecture: the share of the part to watch actually played (seconds
//   watched, so skipping ahead doesn't count; the whole video unless the
//   lecture has a start and end), with VIDEO_DONE_SHARE counting as all of
//   it, since videos end on credits;
// - a reading: how far through its part to read it's been scrolled;
// - a hands-on: the share of its checklist that's done;
// - a problem set: the share of its questions answered right.
// The intro and Next Up have nothing to finish.

export const VIDEO_DONE_SHARE = 0.95;

export const checklistStorageKey = (lesson, entry) =>
  `gradient.checklist.${lesson.section}.${lesson.topic}.${lesson.subtopic}.${entry.id}`;
export const readingStorageKey = (entry) => `gradient.reading.${entry.id}`;
export const problemSetStorageKey = (entry) => `gradient.problems.${entry.id}`;
const videoStorageKey = (entry) => `gradient.video.${entry.id}`;
const videoPositionKey = (entry) => `gradient.videoAt.${entry.id}`;

export function isTrackedEntry(entry) {
  if (entry?.kind === "video" || entry?.kind === "reading") return true;
  if (entry?.kind === "problem-set") return Boolean(entry.sections?.length);
  return entry?.kind === "sandbox" && Boolean(entry.checklist?.length);
}

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Remembering is a nicety; without storage progress just doesn't stick.
  }
}

const clampShare = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

// A reading counts as read from here on (a hair short of the very end still
// means the last lines were on screen).
const READING_DONE_SHARE = 0.99;
export const readingShare = (value) => {
  const share = clampShare(value);
  return share >= READING_DONE_SHARE ? 1 : share;
};

// ── Lectures: which seconds have been watched ──

export function loadVideoWatch(entry) {
  try {
    const saved = JSON.parse(readStorage(videoStorageKey(entry)) ?? "null");
    if (saved && saved.duration > 0 && typeof saved.watched === "string") {
      const seconds = new Uint8Array(Math.ceil(saved.duration));
      for (let k = 0; k < seconds.length && k < saved.watched.length; k += 1) {
        seconds[k] = saved.watched[k] === "1" ? 1 : 0;
      }
      return { duration: saved.duration, seconds };
    }
  } catch {
    // Unreadable: start over.
  }
  return { duration: 0, seconds: new Uint8Array(0) };
}

export function saveVideoWatch(entry, watch) {
  if (!watch.duration) return;
  writeStorage(videoStorageKey(entry), JSON.stringify({ duration: watch.duration, watched: watch.seconds.join("") }));
}

// Marks the seconds played between two moments of the video.
export function markWatched(watch, from, to) {
  for (let k = Math.max(0, Math.floor(from)); k <= Math.floor(to) && k < watch.seconds.length; k += 1) {
    watch.seconds[k] = 1;
  }
}

// Where a lecture was left, in seconds, so it picks up there again. A lecture
// left within a few seconds of the end of its part (or watched to the end)
// starts over instead, and one left at its start just starts there.
const RESUME_END_MARGIN_S = 5;

export function loadVideoPosition(entry) {
  try {
    const saved = JSON.parse(readStorage(videoPositionKey(entry)) ?? "null");
    const at = Number(saved?.at);
    const end = entry?.end ?? (Number(saved?.duration) || 0);
    if (!Number.isFinite(at) || at < (entry?.start ?? 0) + 1) return null;
    if (end && at >= end - RESUME_END_MARGIN_S) return null;
    return at;
  } catch {
    return null;
  }
}

export function saveVideoPosition(entry, at, duration) {
  if (!Number.isFinite(at)) return;
  writeStorage(videoPositionKey(entry), JSON.stringify({ at: Math.round(at * 10) / 10, duration: duration || 0 }));
}

export function clearVideoPosition(entry) {
  try {
    window.localStorage.removeItem(videoPositionKey(entry));
  } catch {
    // Without storage there's nothing to clear.
  }
}

// The share of the lecture's part to watch (from its start to its end, or
// the whole video) that's been played.
export function videoShare(watch, entry) {
  if (!watch.duration) return 0;
  const from = Math.max(0, Math.floor(entry?.start ?? 0));
  const to = Math.min(watch.seconds.length, Math.ceil(entry?.end ?? watch.seconds.length));
  if (to <= from) return 0;
  let watched = 0;
  for (let k = from; k < to; k += 1) watched += watch.seconds[k];
  return clampShare(watched / (to - from) / VIDEO_DONE_SHARE);
}

// ── Problem sets: the order each learner sees, and what they've picked ──
// The seed fixes the learner's shuffled order of questions and options; the
// picks are, per question id, the ids of the options picked so far, in order.

export function loadProblemSetState(entry) {
  try {
    const saved = JSON.parse(readStorage(problemSetStorageKey(entry)) ?? "null");
    if (saved && Number.isFinite(saved.seed) && saved.picks && typeof saved.picks === "object") {
      return { seed: saved.seed >>> 0, picks: saved.picks };
    }
  } catch {
    // Unreadable: start over.
  }
  return { seed: Math.floor(Math.random() * 2 ** 32), picks: {} };
}

export function saveProblemSetState(entry, state) {
  writeStorage(problemSetStorageKey(entry), JSON.stringify(state));
}

// The share of the set's questions answered right (in any number of tries).
export function problemSetShare(entry, picks) {
  const questions = entry.sections.flatMap((section) => section.questions);
  const solved = questions.filter((question) => picks[question.id]?.includes?.(question.answer)).length;
  return questions.length ? solved / questions.length : 0;
}

// ── Any entry ──

export function loadEntryProgress(lesson, entry) {
  if (!isTrackedEntry(entry)) return 0;
  if (entry.kind === "video") return videoShare(loadVideoWatch(entry), entry);
  if (entry.kind === "reading") return readingShare(Number(readStorage(readingStorageKey(entry))));
  if (entry.kind === "problem-set") return problemSetShare(entry, loadProblemSetState(entry).picks);
  try {
    const done = JSON.parse(readStorage(checklistStorageKey(lesson, entry)) ?? "[]");
    const ids = new Set(entry.checklist.map((task) => task.id));
    const count = Array.isArray(done) ? done.filter((id) => ids.has(id)).length : 0;
    return count / entry.checklist.length;
  } catch {
    return 0;
  }
}
