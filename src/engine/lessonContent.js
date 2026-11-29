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
    youtubeLecture("8AbchWSd9cs", "Lecture 1"),
    { id: "folding-sandbox", kind: "sandbox", label: "Sandbox", sandbox: "folding-space" },
    // Welch Labs, from "How Activation Functions Fold Space" (9:15).
    youtubeLecture("qx7hirqgfuU", "Lecture 2", 555),
    // Art of the Problem, from the paper-folding analogy for depth.
    youtubeLecture("e5xKayCBOeU", "Lecture 3", 455),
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
