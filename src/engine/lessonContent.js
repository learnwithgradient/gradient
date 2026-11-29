import { FOLD_TASKS } from "../sandboxes/foldTasks";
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
    {
      id: "folding-line",
      kind: "sandbox",
      label: "Hands-On 1",
      sandbox: "folding-line",
      // Tasks that tick themselves once done (src/sandboxes/foldTasks.js).
      checklist: FOLD_TASKS["line"],
    },
    {
      id: "folding-build",
      kind: "sandbox",
      label: "Hands-On 2",
      sandbox: "folding-build",
      // Tasks that tick themselves once done (src/sandboxes/foldTasks.js).
      checklist: FOLD_TASKS["build-line"],
    },
    {
      id: "folding-sandbox",
      kind: "sandbox",
      label: "Hands-On 3",
      sandbox: "folding-space",
      // Tasks that tick themselves once done (src/sandboxes/foldTasks.js).
      checklist: FOLD_TASKS["plane"],
    },
    {
      id: "folding-build-space",
      kind: "sandbox",
      label: "Hands-On 4",
      sandbox: "folding-build-space",
      // Tasks that tick themselves once done (src/sandboxes/foldTasks.js).
      checklist: FOLD_TASKS["build-plane"],
    },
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
