# Lessons, lesson cards, and the sidebars

## Where things live

- `src/engine/Lessons.js`: the curriculum. `PROJECTOR_SECTIONS` holds the
  five sections (Fundamentals, Data Science, Machine Learning, Research,
  Engineering). `PROJECTOR_TOPICS[section]` holds each section's chapters
  (`{ topic, subtopics }`), and the subtopics are the lessons. An empty
  section shows "Coming soon!".
- `src/engine/lessonContent.js`: `LESSON_CONTENT`, keyed by
  `section/topic/subtopic` in kebab case (`toKebabCase` in
  `lessonRouting.js`, so `&` becomes `and`). A lesson with no key shows the
  "Coming soon" card.
- `src/views/LessonCard.jsx` / `.css`: the lesson card. It holds the plan
  on the left, the entry's content in the middle, and the checklist on the
  right. `SANDBOXES` at the top maps a sandbox key to its component.
- `src/components/InfoCard.jsx`: the card shell. It deals the card in,
  toggles fullscreen on double-click, scales the content, and reports
  `--info-card-extra-x/-y` (spare room in fullscreen).
- `src/components/Navbar.jsx`: the projector (section menu, whiteboard,
  rope). It deals the next card, and when a card is fullscreen it first
  dispatches `EXIT_FULLSCREEN_EVENT` and waits `FULLSCREEN_ANIMATION_MS`,
  so the old card never stays fullscreen underneath the new one.

## Adding a lesson's content

```js
"machine-learning/neural-networks/activation-functions": [
  { id: "intro", kind: "intro", label: "Intro" },
  youtubeLecture("e5xKayCBOeU", "Lecture 1"),
  youtubeLecture("qx7hirqgfuU", "Lecture 2"),
  { id: "activation-slope", kind: "sandbox", label: "Hands-On 1", sandbox: "activation-slope", checklist: [/* … */] },
  {
    id: "folding-line",
    kind: "sandbox",
    label: "Hands-On 2",
    sandbox: "folding-line",           // key in SANDBOXES (LessonCard.jsx)
    checklist: FOLD_TASKS["line"],     // optional: the right-side drawer (tasks that tick themselves)
  },
  { id: "folding-build", kind: "sandbox", label: "Hands-On 3", sandbox: "folding-build", checklist: [/* … */] },
  { id: "folding-sandbox", kind: "sandbox", label: "Hands-On 4", sandbox: "folding-space", checklist: [/* … */] },
  { id: "folding-build-space", kind: "sandbox", label: "Hands-On 5", sandbox: "folding-build-space", checklist: [/* … */] },
],
```

- Name the entries "Intro", "Lecture 1", "Lecture 2", …, and "Hands-On 1",
  "Hands-On 2", …. Never "Sandbox" and never the video's own title. Order
  hands-ons simplest first, renumbering the later ones when a simpler one
  goes in front, but keep each entry's `id`, since saved checklist ticks are
  keyed by it. The
  plan shows them in capitals, and "Next Up" is added at the end
  automatically.
- Lectures are `youtubeLecture(id, "Lecture N", { start, end })` (seconds;
  only that part plays and counts). When Aryan gives video links, order the
  lectures as he lists them.
- Picking lectures and readings: research first (YouTube and the web,
  with subagents for a wide search), then let him choose. Lectures should
  be "messy and useful": human-made by reputable creators, with clear
  visuals, original ideas and a real narrator, never AI-generated or
  unreviewed. Each one adds something distinct; some overlap is fine, but
  never two that explain the same thing the same way. Readings come from
  respected sources (Stanford, MIT, well-known authors) and must suit a
  beginner; when the good ones are all too hard, write one for the site.
  Keep each within the lesson's scope.
- A new sandbox is a component in `src/sandboxes/`, registered in
  `SANDBOXES`, and referenced by `sandbox:`. See `sandboxes.md`.
- A reading is `reading(id, label, title, page, { from, to })` ("Reading
  1", …): the page itself, filling the card right out to its frame (and
  over to the plan's divider while the plan is open), with nothing around
  it, opened at the anchor `from`. The part to read runs from `from` to
  `to` (anchors on the page; leave one out for the page's start or end).
  It's served through `app/api/reading`, which passes the page through
  sandboxed with a `<base>` and a small script that reports how far the
  part has been read. It also gives the page a stand-in for browser storage
  (a sandboxed page can't read its own, and the error stops its scripts
  partway, which is what broke the MIT book's layout) and Bootstrap's icon
  font from a copy any page may load (its own site's copy shows as empty
  boxes). A bar along the card's bottom edge shows the
  furthest point (remembered per reading). Check the page's anchors before
  using them. Readings go right before what they prepare for, or right
  after the hands-on they explain (Reading 4, on universal approximation,
  follows building bumps by hand). Activation Functions opens with one
  written for the site (Reading 1), before any lecture, on what the topic
  is, why it matters and where it shows up.
- When nothing out there fits a beginner, write the reading for the site:
  `article(id, label, title)` in `lessonContent.js`, a component in
  `src/readings/` registered in `ARTICLES` (`src/readings/index.js`), styled
  by `src/readings/Reading.css`. It shows in the same reading pane, on
  paper, as one centered column of fixed width (so it never re-wraps when
  the plan opens or the card goes fullscreen), and its bar fills as the
  pane is scrolled to its end. Write it in the tooltips' voice (see
  `writing.md`), with paragraphs in their markup (`$…$`, `$$…$$`,
  `{weights}`, `{bias}`) through `renderTipText`. Use analogies, a section
  that works the math through an example or two, and figures that show
  each step with real numbers. In a figure, center labels by their ink
  (`InkText`), compute every number from the example's inputs so it always
  matches the text, let it play out in order when it comes into view (a
  click plays it again), and give every number a tooltip with the exact
  operation that made it. The SwiGLU reading (`SwigluReading.jsx`) is the
  model.
- A problem set is `problemSet(id, label, set)` ("Problem Set 1", …), with
  its questions in a data file in `src/problemSets/` (Activation
  Functions': `activationFunctions.js`), shown by `ProblemSet.jsx` on paper
  in the reading pane's fixed-width column. Each question is multiple
  choice: a prompt, options with stable ids, the right one's id, and an
  `explain`; every wrong option has a `why` (what's wrong with it) and a
  `hint` that turns the learner toward the right one without giving it
  away. Each learner sees the questions (within each section) and their
  options in an order shuffled once and kept (a seed saved with their
  picks under `gradient.problems.<entry id>`). A wrong pick is crossed out
  and its note grows open under it, and they can try again; the right
  one is checked and its explanation grows open. Its progress, in the plan
  and in the bar along the bottom edge, is the share answered right, so
  finishing shows "Module complete!". A wrong pick's note stays open after
  the question is solved, as its history (Aryan's call; don't fold them
  away). The note and the explanation share one soft paper box. Problem
  sets go at the end of the lesson. For a hard set, research real
  interview questions (frontier labs, quant firms) and documented results
  with subagents, and build each problem on one. See `writing.md` for how
  to write them.
- A checklist is a list of tasks the learner can't tick: each is
  `{ id, text, test }`, and it ticks itself once its `test` has passed on
  the sandbox's report for half a second straight (`TASK_HOLD_MS` in
  `src/engine/lessonTasks.js`). A sandbox takes an `onTaskState` prop and
  calls it with its state (dataset, activation, accuracy, layer widths, off
  neurons, picked neuron, and the hand-set weights where there are any)
  whenever that changes. Folding Space's tasks are in
  `src/sandboxes/foldTasks.js`.
- Order the tasks easy first (a dataset to 99% with a given activation),
  then the ones that take thought (a neuron that's off everywhere, the
  fewest neurons that still work). Hand-check that every task is possible
  before adding it: run the real training headless for a sandbox that
  trains (the default seed, or a rerun or two), or build the solution
  within the sandbox's limits for one built by hand. A task nobody can
  finish is worse than no task. Simpler hands-ons get two to six tasks,
  hands-ons built by hand get more. Keep each task's `id` once it ships,
  since done tasks are saved by id. Decide new exercises with Aryan if he
  hasn't given them.

## How the lesson card behaves

Read `DESIGN.md` ("Lesson plan sidebar", "Card mode and fullscreen") first.
The behaviors below were each tuned through several rounds of feedback, so
keep them as they are.

**Coming back where you left off.** Each lesson remembers the entry it was
left on (`gradient.entry.<section>.<topic>.<subtopic>`; never Next Up) and
the card opens on it again, after leaving the lesson or reloading. Like a
pick from the plan, the plan then folds away once the pointer reaches the
main area. The server sends the page on the first entry, so the card's
contents (`.lesson-card-split`) stay hidden until the right entry is in
place, then fade in; nothing flashes. Every reading and problem set keeps
its scroll (`gradient.scroll.<entry id>`, `src/engine/rememberedScroll.js`):
the site's own pages are put back before their first paint (and again
once fonts load, unless the learner has scrolled), and another site's page
reports where it's scrolled and is sent back there once it has loaded,
held there while its images and math settle. A lecture opens at the
second it was left (`gradient.videoAt.<entry id>`, saved each second as it
plays or is moved, and when it closes; the embed's `start` is set to it),
unless it was watched to the end or left in its last 5 seconds, when it
starts over. Going Back in the browser
shows the earlier card exactly as it was, since it's still in the deck.

**Lesson plan (left).**
- Each entry with something to finish (lectures, readings, hands-ons with a
  checklist) shows its progress as a bar along its box's bottom edge, and a
  small check that draws itself in the box's top-right corner once done
  (both in the box's text color). `src/engine/lessonProgress.js` works it
  out from what each entry remembers: a lecture, the seconds actually
  played (95% counts as all of it, since videos end on credits); a reading,
  how far through its part it's been scrolled; a hands-on, the share of its
  checklist done. It only ever grows. The options were compared on
  `/dev/plan-progress`.
- Picking an entry other than the intro collapses the plan, but only once
  the pointer reaches the main area (`collapseOnMainRef`). It never
  collapses on the click itself, and never while the pointer stays over the
  plan. Picking the intro never collapses it.
- When a lecture video ends, the plan opens again so the next entry is easy
  to pick.
- With the plan collapsed, resting the pointer against the card's left edge
  opens it. The edge strip is the frame plus about 12px (wide enough to hit,
  narrow enough to stay clear of content), and the pointer has to dwell
  there 240ms. The edge stays inert for 500ms after any press or release.
  It never opens during a drag, and never when the pointer only sweeps past.
- It collapses again only on a real pointer move into the main area, clear
  of the plan. A synthetic or zero-distance move doesn't count, which fixed
  "clicking the sandbox collapses the sidebar by itself".
- The toggle in the top-left corner shows only when the pointer comes near.
  It's a chevron.
- Opening the plan slides the content right when there's room (fullscreen)
  instead of shrinking it. In card mode the content fits beside the plan.

**Checklist (right).** It's on hands-on entries that have a `checklist`.
- It mirrors the plan exactly. It opens when the pointer rests at the right
  edge, with the same strip width, dwell, and press guards. It closes when
  the pointer moves into the main area, and it closes when you pick another
  entry. It grows in from the edge (its width animates, while its contents
  stay put at full width, fading and sliding in), with a 2px divider like the
  plan's. It pushes the content left rather than covering it.
- Its open state is derived from whether the current entry has a checklist
  (`isChecklistShown`), so no path that switches entries (the plan, a
  playlist reset, Fast Refresh) can leave the content making room for a
  checklist that isn't there.
- Its toggle mirrors the plan's: hidden until the pointer comes near, in the
  top-right corner when closed (pointing left) and just left of the
  checklist when open (pointing right). Opened by the toggle, it stays open
  until the toggle closes it.
- When a task ticks, a small ink note (a bold "Item completed!" over the
  task) slides in from
  the card's right edge by the top-right corner, where the checklist lives,
  stays a moment and slides back out; several queue up. It sits in the
  top-right corner with equal gaps above and to its right (the corner
  toggle's gap), or just left of the open checklist. Clicking it opens the checklist, scrolls
  that task to the middle and flashes it in cyan. Since it's only up for a
  moment, it draws over everything, the projector rope included (which the
  card itself sits under): the note in the card is an unseen stand-in that
  does the sliding, and the seen one, portaled to the page, copies its
  place every frame with the card's tilt and scale and is cut off at the
  card's edge (`placeTaskToast` in `LessonCard.jsx`). It's removed when its
  slide out ends, so it never vanishes partway.
- When any entry (lecture, reading or hands-on) reaches 100% while the card
  is open, "Module complete!" over "Move on to" the next entry (or the next
  lesson) slides in the same way, and clicking it goes there. An entry
  that was already done when the card opened shows nothing.
- Done tasks are saved in `localStorage` per lesson entry (by task id),
  with every access wrapped in try/catch. The header shows "Checklist" and
  "N of M" at the card's top edge, level with the checklist's toggle (its
  row is the toggle's size, which LessonCard copies over, since the toggle
  sizes to the content area). The list scrolls up under it; once scrolled,
  paper fades in behind the header and fades out just above where the list
  rests. The list rests clear of the projector rope, which hangs into the
  card in fullscreen. Each item's box fills with ink while its check draws
  itself in when the task ticks. Done items fade to `--text-fade`. Items aren't
  buttons: there's nothing to click.

**Scrolling lists (plan and checklist).** They scroll with no scrollbar.
The plan's list has no fade at all (Aryan had its top fade removed); the
checklist's header gets paper fading in behind it once its list is
scrolled under it. At the bottom there is no fade: the list runs into the
card's edge, and at
the end of the scroll the last item rests where the list used to stop
(extra bottom padding equal to the card padding plus `--info-card-extra-y`).

**Lectures.** The video fills the card's width with black bars above and
below. Its label ("Lecture 1") sits bottom-right in white, at the same
distance from both edges. The card mustn't flash black while the video loads.
In fullscreen the black screen stretches to the card's edges.

**Intro.** The title is centered in the content area, so check it stays
centered when sidebars open and close and after switching entries.

## The projector and section menu (Navbar)

- Hovering the section names browses them, with hover intent: a fast slide
  across items toward the menu bar mustn't switch sections, but a slow
  hover does.
- Clicking a section locks it. Clicking the empty whiteboard area unlocks
  hover browsing again.
- The rope hangs at the top-right. It has no box or outline around it, and
  nothing goes under it.
