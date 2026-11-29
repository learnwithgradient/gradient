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
      // Things to try before the sandbox is done (filler for now).
      checklist: [
        "Filler exercise one. Something to try with the graph.",
        "Filler exercise two. Something to try with the number line.",
        "Filler exercise three. Something to try with the activations.",
        "Filler exercise four. Something to try with layers and neurons.",
        "Filler exercise five. Something to try with the data.",
      ],
    },
    {
      id: "folding-build",
      kind: "sandbox",
      label: "Hands-On 2",
      sandbox: "folding-build",
      // Things to try before the sandbox is done (filler for now).
      checklist: [
        "Filler exercise one. Something to build on the graph.",
        "Filler exercise two. Something to try with the number line.",
        "Filler exercise three. Something to try with the activations.",
        "Filler exercise four. Something to try with the data.",
      ],
    },
    {
      id: "folding-sandbox",
      kind: "sandbox",
      label: "Hands-On 3",
      sandbox: "folding-space",
      // Things to try before the sandbox is done (filler for now).
      checklist: [
        "Filler exercise one. Something to try with the sheet.",
        "Filler exercise two. Something to try with the grid.",
        "Filler exercise three. Something to try with the activations.",
        "Filler exercise four. Something to try with layers and neurons.",
        "Filler exercise five. Something to try with the data.",
        "Filler exercise six. Something to try with the sheet.",
        "Filler exercise seven. Something to try with the grid.",
        "Filler exercise eight. Something to try with the activations.",
        "Filler exercise nine. Something to try with layers and neurons.",
        "Filler exercise ten. Something to try with the data.",
      ],
    },
    {
      id: "folding-build-space",
      kind: "sandbox",
      label: "Hands-On 4",
      sandbox: "folding-build-space",
      // Things to try before the sandbox is done (filler for now).
      checklist: [
        "Filler exercise one. Something to build on the sheet.",
        "Filler exercise two. Something to try with the grid.",
        "Filler exercise three. Something to try with the activations.",
        "Filler exercise four. Something to try with the data.",
      ],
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
