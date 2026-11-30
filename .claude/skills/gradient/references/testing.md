# Checking your work in a headless browser

Test in headless Chromium, driven by a Node script, at
`http://localhost:3000`. Never open windows or tabs on Aryan's Mac to test
(not Claude in Chrome, not chrome-devtools pages, not the browser pane): he
asked for headless only. If the dev server isn't running, start it with the
`gradient-dev` entry in `.claude/launch.json` (`npm run dev`). The Activation
Functions lesson is at
`/machine-learning/neural-networks/activation-functions`.

## Running headless

Playwright isn't a dependency of the repo; use the copy in the npx cache
and the headless shell Playwright already downloaded:

- `ls -d ~/.npm/_npx/*/node_modules/playwright` finds the package; run the
  script with `NODE_PATH` set to that `node_modules` folder.
- `ls ~/Library/Caches/ms-playwright` shows the downloaded browsers. If the
  package wants a newer one than is there, pass `executablePath` to
  `chromium.launch` pointing at
  `chromium_headless_shell-<n>/chrome-headless-shell-mac-arm64/chrome-headless-shell`.
- Use a 1383×800 viewport with `deviceScaleFactor: 2` (his display), write
  the script to the scratchpad, save screenshots there, and `Read` them.
- Each run starts with empty storage, so his progress is never touched.
- `page.frames()` reaches into a reading's iframe (headless Playwright can
  evaluate across origins), e.g. to scroll it to the end.
- Ignore the readings' own console errors about `localStorage` in a
  sandboxed document; those come from the third-party page, not the site.
- To catch something brief (a note sliding by), install a recorder with
  `page.evaluate` first (a `requestAnimationFrame` loop or a
  `MutationObserver` on the element's `style`), trigger it, then read the
  samples back.
- For rendering that has to match real Chrome (text, layers, fullscreen),
  launch the full Chromium Playwright downloaded, still headless:
  `chromium-<n>/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`.
- Capture a part of the page with `page.screenshot({ clip })` around its
  box, not `elementHandle.screenshot()`: inside the scaled card the latter
  can draw SVG text in the wrong place.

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

- **SVG text keeps the zoom it was first laid out at.** Text in an SVG
  inside the card that isn't restyled after the card goes fullscreen is
  drawn at its card-size positions (about 0.73 of the way to where it
  belongs). Give such text `text-rendering: geometricPrecision`, as the
  readings' figures do. (The sandboxes redraw on every rescale, so theirs
  are fine.)
- **Pressing in the card closes the plan,** which slides the content over.
  Anything dragged must re-map the pointer every frame while held (the
  SwiGLU reading's map does), and a test's first hover may land before the
  slide ends, so move the pointer once and wait first.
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

## Checking things that need more content

- To check how a list scrolls or fades with more items than it has,
  temporarily double its items, check, then take them back out.
- To check the live site after a deploy, run the same kind of headless
  script against `https://learnwithgradient.app` (read-only: open entries,
  scroll, reload; never sign in or submit anything).

## What to look at

- Zoom into the changed area of a screenshot. Most bugs Aryan finds are
  small: an arrowhead hidden by the sheet, a label touching the map, a
  zero cut off, an x not optically centered.
- Check card mode with the plan open and closed, fullscreen, and every
  path into the state (the plan, the navbar, a reload).
- Collect console errors (`page.on("console")` and `page.on("pageerror")`)
  while exercising the change.
- When the change is visual and Aryan isn't watching, send him a screenshot.
- To show him an animation, record it headless: a browser context with
  `recordVideo: { dir }` writes a video of the page. Drive the interaction
  (add a temporary dot that moves to each click so the viewer can follow),
  close the context to finish the file, then trim it and turn it into a GIF
  with ffmpeg and send it with `SendUserFile`.
