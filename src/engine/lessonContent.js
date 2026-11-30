import { ACTIVATION_PROBLEM_SETS } from "../problemSets/activationFunctions";
import { FOLD_TASKS } from "../sandboxes/foldTasks";
import { toKebabCase } from "./lessonRouting";

// Lessons with real content, keyed by "section/topic/subtopic" slugs. Lessons
// that aren't listed here show the "Coming soon" card.

// A lecture: a YouTube video. With `start` and `end` (in seconds) it plays
// just that part, and only that part counts toward its progress; leave them
// out to watch the whole video.
function youtubeLecture(id, label, { start = 0, end = null } = {}) {
  return {
    id: `lecture-${id}`,
    kind: "video",
    label,
    start,
    end,
    watchUrl: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ""}`,
    embedSrc: `https://www.youtube.com/embed/${id}?modestbranding=1&rel=0&start=${start}${end ? `&end=${end}` : ""}`,
  };
}

// A reading: the page itself, embedded in the card (served through
// app/api/reading, which reports how far it's been read), opened at the part
// to read. That part runs from `from` to `to` on the page, each an anchor's
// id or a CSS selector (like "h1" for a post's title); leave either out for
// the page's start or end.
// A reading written for the site (src/readings), shown as the site's own page.
function article(id, label, title) {
  return { id: `reading-${id}`, kind: "reading", label, title, article: id };
}

function reading(id, label, title, page, { from = null, to = null } = {}) {
  return { id: `reading-${id}`, kind: "reading", label, title, page, from, to };
}

// A problem set: multiple-choice questions (src/problemSets), on paper like a
// reading written for the site. Its progress is the share answered right.
function problemSet(id, label, set) {
  return { id: `problems-${id}`, kind: "problem-set", label, ...set };
}

const LESSON_CONTENT = {
  "machine-learning/neural-networks/activation-functions": [
    { id: "intro", kind: "intro", label: "Intro" },
    // Written for the site: what an activation function is, why a network
    // needs one, where they sit in a model, and why the choice matters.
    article("activation-basics", "Reading 1", "What's an activation function, and why every network needs one"),
    // Art of the Problem, "How Neural Networks Learn Concepts".
    youtubeLecture("e5xKayCBOeU", "Lecture 1"),
    // Required readings. Stanford CS231n's notes, at the activation functions.
    reading(
      "cs231n-activations",
      "Reading 2",
      "CS231n, Neural Networks Part 1: Commonly used activation functions",
      "https://cs231n.github.io/neural-networks-1/",
      { from: "commonly-used-activation-functions", to: "neural-network-architectures" }
    ),
    // Chris Olah, "Neural Networks, Manifolds, and Topology": how each layer
    // bends the data until a line can split it, from its title up to the
    // manifold hypothesis, where it moves past this lesson.
    reading(
      "olah-manifolds",
      "Reading 3",
      "Chris Olah, Neural Networks, Manifolds, and Topology",
      "https://colah.github.io/posts/2014-03-NN-Manifolds-Topology/",
      { from: "h1", to: "the-manifold-hypothesis" }
    ),
    // Welch Labs, "Why Deep Learning Works Unreasonably Well".
    youtubeLecture("qx7hirqgfuU", "Lecture 2"),
    {
      id: "activation-slope",
      kind: "sandbox",
      label: "Hands-On 1",
      sandbox: "activation-slope",
      // Tasks that tick themselves once done (src/sandboxes/foldTasks.js).
      checklist: FOLD_TASKS["slope"],
    },
    {
      id: "folding-line",
      kind: "sandbox",
      label: "Hands-On 2",
      sandbox: "folding-line",
      // Tasks that tick themselves once done (src/sandboxes/foldTasks.js).
      checklist: FOLD_TASKS["line"],
    },
    {
      id: "folding-build",
      kind: "sandbox",
      label: "Hands-On 3",
      sandbox: "folding-build",
      // Tasks that tick themselves once done (src/sandboxes/foldTasks.js).
      checklist: FOLD_TASKS["build-line"],
    },
    // Right after building bumps by hand: why enough of them can make any
    // curve, and why depth helps.
    reading(
      "mit-universal-approximation",
      "Reading 4",
      "MIT, Foundations of Computer Vision: Universal approximation",
      "https://visionbook.mit.edu/neural_nets.html",
      { from: "sec-neural_nets-universal_approximation", to: "deep-learning-learning-with-neural-nets" },
    ),
    {
      id: "folding-sandbox",
      kind: "sandbox",
      label: "Hands-On 4",
      sandbox: "folding-space",
      // Tasks that tick themselves once done (src/sandboxes/foldTasks.js).
      checklist: FOLD_TASKS["plane"],
    },
    {
      id: "folding-build-space",
      kind: "sandbox",
      label: "Hands-On 5",
      sandbox: "folding-build-space",
      // Tasks that tick themselves once done (src/sandboxes/foldTasks.js).
      checklist: FOLD_TASKS["build-plane"],
    },
    // Written for the site: the gated activation inside today's language
    // models, building on SiLU, slopes and the folding sheets.
    article("swiglu", "Reading 5", "SwiGLU, the activation inside today's language models"),
    // Last, to put it all together: the core ideas, then research math and
    // interview problems built on real results.
    problemSet("activation-core", "Problem Set 1", ACTIVATION_PROBLEM_SETS.core),
    problemSet("activation-research", "Problem Set 2", ACTIVATION_PROBLEM_SETS.research),
  ],
};

// A reading in any lesson, by its entry id (for app/api/reading).
export function findReading(id) {
  for (const entries of Object.values(LESSON_CONTENT)) {
    const found = entries.find((entry) => entry.kind === "reading" && entry.id === id);
    if (found) return found;
  }
  return null;
}

export function getLessonKey(lesson) {
  return [lesson.section, lesson.topic, lesson.subtopic].map(toKebabCase).join("/");
}

export function getLessonEntries(lesson) {
  return lesson ? LESSON_CONTENT[getLessonKey(lesson)] ?? null : null;
}

export function hasLessonContent(lesson) {
  return getLessonEntries(lesson) !== null;
}
