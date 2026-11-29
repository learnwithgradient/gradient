import { toKebabCase } from "./lessonRouting";

// Lessons with real content, keyed by "section/topic/subtopic" slugs. Lessons
// that aren't listed here show the "Coming soon" card.

function youtubeLecture(id, label, startSeconds = 0) {
  return {
    id: `lecture-${id}`,
    kind: "video",
    label,
    watchUrl: `https://www.youtube.com/watch?v=${id}`,
    embedSrc: `https://www.youtube.com/embed/${id}?modestbranding=1&rel=0&start=${startSeconds}`,
  };
}

const LESSON_CONTENT = {
  "machine-learning/neural-networks/activation-functions": [
    { id: "intro", kind: "intro", label: "Intro" },
    // Art of the Problem, "How Neural Networks Learn Concepts".
    youtubeLecture("e5xKayCBOeU", "Lecture 1"),
    // Welch Labs, "Why Deep Learning Works Unreasonably Well".
    youtubeLecture("qx7hirqgfuU", "Lecture 2"),
    { id: "folding-sandbox", kind: "sandbox", label: "Sandbox", sandbox: "folding-space" },
  ],
};

export function getLessonKey(lesson) {
  return [lesson.section, lesson.topic, lesson.subtopic].map(toKebabCase).join("/");
}

export function getLessonEntries(lesson) {
  return lesson ? LESSON_CONTENT[getLessonKey(lesson)] ?? null : null;
}

export function hasLessonContent(lesson) {
  return getLessonEntries(lesson) !== null;
}
