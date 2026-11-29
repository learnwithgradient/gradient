# Building a hands-on sandbox

Read `src/sandboxes/README.md` first; it's the rulebook. This file covers how
the reference sandbox (Folding Space: `src/sandboxes/FoldingSandbox.jsx`,
`.css`, `foldNet.js`, `foldRender.js`) is built, so a new sandbox reuses the
same pieces and avoids bugs that have already been fixed once.

Folding Space comes in two versions from one component, chosen by its
`space` prop. `"line"` (Hands-On 2, `FoldingLineSandbox`) has one input, so
each neuron is a graph (`drawNeuronGraph`) over the number line
(`drawNumberLine`). `"plane"` (Hands-On 4) has two inputs, so each neuron is
a sheet over the grid. A simpler or harder variant of an existing sandbox
should be a mode of it like this, not a copy: it keeps one set of controls,
one tooltip system, one training loop and one map.

Hands-On 1, `SlopeSandbox.jsx`, is the smallest example of a sandbox of its
own: one activation and its slope, in SVG, with a morph between activations
(blend the old shape, as shown at that moment, into the new one). It was
picked on `/dev/gradient-flow`.

A sandbox that works differently (no training) gets its own component but
reuses the shared pieces in `src/sandboxes/sandboxUI.jsx` (controls, map,
readout, tooltip and its `useSandboxTooltip` hook, `useSandboxScale`,
canvas helpers) and the copy in `foldCopy.js`. Hands-On 3,
`BuildSandbox.jsx`, does this: the learner sets a real network's weights
and biases by hand. The network is plain arrays (`handNet`, `withWeight`,
`withNeuron`, `withDepth` in `foldNet.js`), turned into a model by
`handNetModel` so the shared map, number line and accuracy work on it. Its
graph is SVG (dots to drag), and its formula is KaTeX with `\htmlData`
markers on the numbers so dragging one finds which weight it is. The
weight-setting and layout choices were made on `/dev/build-ux` and
`/dev/build-layout`. Hands-On 5 (`BuildSpaceSandbox`) is the same component
with `space="plane"`: two inputs, the picked neuron drawn as a sheet with
`drawNeuronSurface` (passing `minRange` so the sheet keeps one height scale
while weights change), the grid as its answer. The sheet's gestures (turn,
hold for bird's-eye, double-click to fold, level planes) live in the shared
`useNeuronView` hook, which Hands-On 2 and 4 use too; reuse it for any new
neuron view instead of copying the handlers.

## Contents
- Structure
- Layout
- Controls
- Tooltips
- Canvases and drawing
- Gestures and hit-testing
- Labels and math on canvases
- 3D views
- The network map
- Training and readouts
- Before calling it done

## Structure

Split a sandbox into three layers, as Folding Space does:
- **Model** (`foldNet.js`): pure math, with no DOM. It holds datasets,
  activations (`ACTIVATIONS` with `fn`, `grad`, `creases`, `isLinear`), the
  network, training (`trainSteps`), evaluation (`evaluateGrid`,
  `getNeuronInput`, `getAccuracy`), and contours (`zeroContour`).
- **Renderer** (`foldRender.js`): canvas drawing from plain data. It returns
  hit-test helpers (`isOverSheet`, `levelLabelAt`, `inputLabelAt`, …) instead
  of handling events itself.
- **Component** (`FoldingSandbox.jsx`): state, controls, gestures, tooltips,
  and the training loop.

If a new sandbox needs pieces Folding Space already has (`SlidingPill`,
`ChoiceGroup`, `Stepper`, `Tooltip`, `renderTipText`, `crossfadeCanvas`,
`MathLabel`, `layoutMathLabel`), move them to a shared module rather than
copying them. Keep one implementation of each pattern.

## Layout

- The sandbox has one fixed layout (`SANDBOX_WIDTH` x `SANDBOX_HEIGHT`, 740 x
  540 for Folding Space, kept in sync with the CSS). A `ResizeObserver`
  scales it as a whole to fit the card, so there are no breakpoints and no
  fullscreen-specific rules.
- The viewport has a negative margin of `--info-card-extra-y/-x`, so in
  fullscreen it reaches the card's edges and corner pieces sit in the real
  corners.
- The main views go in the middle, sized with generous space around them and
  vertically centered in the area above the control bar. Cause goes on the
  left and effect on the right (the neuron's sheet, then the grid it
  reshapes). Views of the same space are the same size (the 3D sheet's
  footprint equals the 2D grid).
- The top-left holds an overview (the network map) at
  `--lesson-card-corner-inset`, measured from its ink. The top-right stays
  empty because the rope hangs there.
- Controls go in one bar at the bottom, centered. Nothing goes along the top
  or in a side rail.

## Controls

- Each control is a labelled section (Data, Activation, Layers, Neurons),
  separated by thin vertical lines.
- Choices are pills in a row. The selected one gets a dark `SlidingPill` that
  slides to the new option with a slight rubber-band
  (`cubic-bezier(0.3, 1.45, 0.55, 1)`, its leading edge first, then its
  trailing edge). It never fades between options. Text is centered exactly,
  with all-caps labels trimmed to cap height.
- Counts use a `Stepper` ("−  2  +").
- Changing anything retrains on its own, and clicking the selected option
  again reruns it with new random weights (say so in that option's tooltip).
  There are no Start, Reset, or Fold buttons.
- If the bar gets crowded (seven activations), tighten pill padding and gaps
  rather than wrapping or shrinking the text.

## Tooltips

- Mark anything explainable with `data-tip="kind"` or `"kind:arg"` (for
  example `surface`, `input-space`, `node:1:2`, `dataset:xor`, `input:0`).
  One shared `Tooltip` renders through a portal. It waits about 280ms, fades
  in and out (160ms), follows the pointer, and flips near the window's edges.
  A big `switch` turns the tip key into `{ title, body }`.
- `renderTipText` supports `{Class 1}` / `{Class 2}` (in class colors),
  `{weight}` / `{weights}` (the word split diagonally, green top-left and red
  bottom-right), `{bias}` (orange), `$…$` inline math, `$$…$$` for a displayed
  equation on its own centered line, and `\n\n` for a new paragraph.
- Numbers in formulas get colors through KaTeX `\htmlClass` (allowed by
  `trust`): `tip-weight-positive`, `tip-weight-negative`, and `tip-bias`.
  Tooltip colors are lifted toward the paper so they read on the dark
  tooltip.
- A canvas view's tooltip shows only while the pointer is over what's drawn
  (the sheet), not anywhere in its box.
- Tooltips go away as soon as the layout shifts (scroll, resize, keydown).
- The words follow `writing.md`.

## Canvases and drawing

- Draw in layout units. `prepareCanvas` sizes the backing store for the
  device pixel ratio and the current scale, and every view redraws after a
  resize so it stays sharp. Never leave a canvas at `width/height: auto`:
  it fed back into its own size and grew to 16,777,216px.
- On a discrete change (another neuron, another setup), crossfade with
  `crossfadeCanvas`. It copies the old picture onto an overlay canvas that
  fades out over the new one. Continuous changes (folding, turning,
  training) just redraw each frame.
- Clip each plot's contents to its frame so lines, caps, and points never
  bleed past the border, and draw the frame last.
- Keep line weights consistent: a grid line inside a box matches the box's
  own visual weight.
- Draw points as fixed-size flat dots: a lighter tint of the class color with
  a darker border of the same hue. On a 3D surface they're painted onto it,
  never standing off it.
- Watch the temporal dead zone: module constants used by other constants
  must be defined first.
- A halo drawn with `strokeText` must respect the current `globalAlpha`;
  don't reset it, or fading labels keep a solid halo.

## Gestures and hit-testing

- Drag to turn a 3D view. It works anywhere in the view, so it's easy to
  grab.
- Double-click the sheet itself to fold or unfold it. The animation runs
  about 1.1s with ease in and out.
- Hold the pointer on the sheet (320ms, 5px slop) to turn the view to a
  bird's-eye view matching the 2D grid (520ms). Releasing turns it back.
- Double-click a level label (0, 1, −1) to fade its plane in or out.
- Hit-test what's drawn, never the element's box. Convert client
  coordinates through the card's tilt and scale (`toCanvasLayoutPoint`
  undoes the rotation and scaling), then ask the renderer's hit-test
  helpers. This fixed "the sheet folds when I click near it" and "the
  tooltip shows when I'm not over the sheet".
- Gestures never conflict with the sidebars' edge strips, which stay inert
  while a button is held or right after a press.

## Labels and math on canvases

- Load KaTeX's fonts (`document.fonts.load("italic 15px KaTeX_Math")`,
  `"15px KaTeX_Main"`), then redraw, so labels never stay in a fallback font.
- Set math the way LaTeX does: italic letters and smaller, lowered
  subscripts. Center the whole label, subscript included, by its ink, using
  the `MATH_GLYPHS` metrics table with `layoutMathLabel`, `drawMathRuns`, and
  `measureMathRuns`. Centering by the text box looks off.
- Give labels over a picture a paper halo, so lines behind them break around
  the text. Draw every piece's halo before any piece's ink, so a label has one
  halo and a subscript's halo never cuts into its letter.
- Avoid collisions explicitly. Labels slide along their edge to clear each
  other (`MAX_LABEL_SLIDE`), and a `keepClear` rect (such as the network
  map's box, projected into canvas space) pushes labels out of overlays.
  When collisions are possible, render the options on a dev page and let
  Aryan choose. That's how "halo" was picked.
- Position the axis labels (x₁, x₂, and their arrows) identically relative to
  the plot in every view that shows the same space.

## 3D views

- Use a fixed projector scale. The sheet is drawn at the 2D grid's size
  (`unitScale` = half the grid's size) and never rescales to fit its canvas
  as it turns or folds. Size the canvas for the largest footprint.
- The height scale eases between the range of z and the range of the
  activation's output as the sheet folds, so a folded sigmoid isn't squashed
  flat.
- Depth is a banded painter's algorithm. Split the drawing at the level
  planes (0, plus ±1 for bounded activations), draw the bands bottom to top,
  and draw each plane after the band below it, so a solid plane hides what's
  beneath it.
- Cut each grid cell exactly along the creases, both the selected neuron's
  and every earlier neuron's for ReLU or Leaky ReLU, layer by layer. Compute
  each new corner with the network itself. Then every flat facet gets one
  even shade, and the folds meet in straight lines. Shading whole cells
  made patchy, stair-stepped facets.
- The vertical axis stands at the corner where x₁ and x₂ are labelled. It
  stops just past what's drawn, its arrowhead visible above the sheet, and
  it fades out as the view turns straight down. Its label names what the
  height is (z unfolded, ReLU(z) folded) and keeps clear of the map.
- Draw the other neurons' creases dashed, so they read differently from the
  sheet's grid lines. Lines that show sign (weights) stay solid.

## The network map

- Inputs are rounded squares holding x₁ and x₂, a little bigger than the
  hidden neurons. The output neuron is a circle as wide as an input square,
  holding ŷ (italic y with a hat placed the way LaTeX skews accents).
- Edge color shows the weight's sign (green or red). Opacity and width show
  its strength.
- A neuron that's off everywhere fades by mixing its colors toward the paper,
  not by turning see-through, so lines under it don't show through. The lines
  it feeds fade too.
- The selected neuron is filled cyan, and color changes between selections
  animate.

## Training and readouts

- Train in a `requestAnimationFrame` loop, a few steps per frame. Stop when
  the network fits, hits the step limit, or gets stuck, and refresh the map
  every few frames rather than every frame.
- The only number on screen is the training accuracy, in the grid's
  bottom-right corner in the site's title font with a paper halo. It glides
  between values and rounds down, so it shows 100% only when every point is
  right.
- Don't add controls that belong to another lesson (learning rate, optimizer,
  and so on). When something like oscillating accuracy comes up, explain it
  but don't add a knob for it.

## Before calling it done

Go through `src/sandboxes/README.md` item by item. Then check in Chrome:
- card mode with the plan open and closed, and fullscreen,
- every control (the pill slides, it retrains, reselecting reruns),
- every tooltip (hover the drawn thing, then just next to it),
- every gesture (drag, double-click, hold, label double-clicks),
- the hardest setting (spiral, deepest, widest), watching frame times (see
  `testing.md`) and looking for patchiness or label collisions.
