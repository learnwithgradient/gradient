# Checking your work in Chrome

Use Claude in Chrome (Aryan's real Chrome, where he's watching) at
`http://localhost:3000`. If the dev server isn't running, start it with the
`gradient-dev` entry in `.claude/launch.json` (`npm run dev`). The Activation
Functions lesson is at
`/machine-learning/neural-networks/activation-functions`.

## Getting the card into each state

- **Pick an entry:** click the plan item, or from JS run
  `[...document.querySelectorAll('.lesson-card-plan-item')].find(b => /Hands-On/.test(b.getAttribute('aria-label'))).click()`.
- **Collapse or open the plan:** `.lesson-card-plan-toggle` (`.click()` works
  even while it's hidden).
- **Open the checklist:** dispatch a `pointermove` on
  `.lesson-card-edge-zone.is-right` and wait past the 240ms dwell.
- **Fullscreen:** double-click the card's empty area (a real
  `double_click`, or a `dblclick` MouseEvent on `.info-card-shell`).
  Escape exits it.
- **Fold or unfold the sheet:** a real double-click on the sheet.

## Traps that cost time before

- **React ignores a synthetic `pointerenter`.** Dispatch `pointermove`
  (bubbling, with clientX and clientY inside the element) to trigger
  pointer-enter logic.
- **Fast Refresh resets the card.** After an edit, LessonCard often comes back
  on the intro with its sidebars reset. Reselect the entry before measuring,
  or reload. If something looks impossible right after an edit, rule this out
  first. A "Maximum update depth exceeded" right after a hot reload went away
  on a fresh load.
- **The card is tilted in card mode.** `getBoundingClientRect` returns the
  rotated box's bounds, so compare centers, or measure in fullscreen where
  it's upright. Convert pointer coordinates through the tilt the way
  `toCanvasLayoutPoint` does.
- **Screenshot coordinates are scaled.** They map to client pixels by the
  viewport ratio (about 1383/1512 on Aryan's display). Use the frame size the
  screenshot reports.
- **Clicks during a test count as pointer movement.** A click on the map can
  close a sidebar, which is correct behavior. Reopen it before measuring.
- **Aryan may be using the same tab.** If state changed unexpectedly (a
  checkbox unchecked, another dataset), he probably did it. Don't "fix" it.
- **Avoid triggering `alert`/`confirm`;** it blocks the extension.

## Measure, don't eyeball

```js
const r = (sel) => { const b = document.querySelector(sel).getBoundingClientRect();
  return { l: Math.round(b.left), r: Math.round(b.right), c: Math.round((b.left + b.right) / 2) }; };
({ card: r('.info-card-shell'), content: r('.lesson-card-content-pane'), title: r('.lesson-card-intro-title') })
```

- **Centering:** the content's center should be within a pixel of the space
  it's centered in.
- **Corners:** the gaps from the ink to both edges should be equal.
- **Sizes:** "same size as X" means equal measured widths. For example, the
  output neuron and an input square are both 22px.
- **Overflow:** `scrollWidth` > `clientWidth` on a text element means it's
  truncated. Open the plan first, since a collapsed plan reports 0.
- **Animation:** sample a property over time to confirm it animates, for
  example pane width every 80ms after opening (0 → 149 → 189 → 200).
- **Frame time:** record `requestAnimationFrame` deltas during the action.
  Frames of about 8 to 17ms are fine; sustained frames over 30ms need work.

## What to look at

- Zoom into the changed area of a screenshot. Most bugs Aryan finds are
  small: an arrowhead hidden by the sheet, a label touching the map, a
  zero cut off, an x not optically centered.
- Check card mode with the plan open and closed, fullscreen, and every
  path into the state (the plan, the navbar, a reload).
- Read the console errors (`read_console_messages`, `onlyErrors`) after
  exercising the change.
- When the change is visual and Aryan isn't watching, send him a screenshot.
- Claude in Chrome is Aryan's own browser, so its `localStorage` (checklist
  ticks, reading and lecture progress) is his. To test from a clean slate,
  save the `gradient.*` keys first and put them back after, or use the
  chrome-devtools MCP's `new_page` with an `isolatedContext`.
- To show him an animation, record it: open the page with the
  chrome-devtools MCP (`new_page` in an isolated context for clean storage),
  `screencast_start` with no path (it only writes to its own temp folder),
  drive the interaction with `evaluate_script` (add a temporary dot that
  moves to each click so the viewer can follow), `screencast_stop`, then
  trim and turn it into a GIF with ffmpeg and send it with `SendUserFile`.
