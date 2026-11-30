# Sandbox standards

Every interactive sandbox in a lesson follows these rules, on top of the
site-wide ones in `DESIGN.md` (scaling between card and fullscreen, corners,
color tokens, motion). Check a new or changed sandbox against all of them
before calling it done. Above all: keep everything simple and consistent,
with as few moving parts as possible.

## One fixed layout that scales

- A sandbox has a single fixed layout (every Folding Space sandbox: 740 x
  540) that is scaled as a whole to fit the card. There are no breakpoints and nothing
  reflows between card mode and fullscreen.
- Canvases draw in layout units, so lines and dots scale with everything
  else, and redraw after a resize to stay sharp.

## Keep the card's corners clear

- **Top right:** the projector rope hangs there, and the checklist's toggle
  sits in the corner. Nothing in the sandbox may sit there or ever be hidden
  under either.
- **Top left:** the lesson plan toggle owns the corner. An overview map (like
  a network diagram) may sit just inside it, the same distance from the top
  and left edges (`--lesson-card-corner-inset`), and stays in the corner in
  fullscreen.
- **Left edge:** a thin strip along the card's left edge opens the plan; keep
  interactive content off the outermost few pixels.

## Keep the content centered

- The main views sit in the middle of the card. Never add a side rail or
  anything else that pushes them off-center or leaves a block of empty space
  on one side.

## Controls go in one bar along the bottom

- Never along the top, and not in a side rail.
- One centered bar of multiple-choice sections (for example Data, Activation,
  Layers), separated by thin vertical lines. Each section's short label sits
  under its controls, and both are centered in the section's space. Every
  section's controls sit on one shared line and every label on another,
  whatever the controls are. Labels say what the controls are
  ("Distribution types", "Activation functions").
- No buttons for things that already happen on their own: changing a setting
  retrains, and clicking the option that's already selected reruns it.
- Fold actions into the views themselves (drag to rotate, double-click to
  fold) and explain them in the view's tooltip, instead of adding a button or
  slider.

## Minimal text

- No titles, legends, captions, readouts or explanatory paragraphs on screen.
  Keep only the short labels needed to use the controls.
- Explanations and legends go in tooltips that appear when you hover over a
  view or control.
- A sandbox is for seeing and understanding, not a metrics dashboard: no
  statistics anywhere, tooltips included (no step counts, accuracy, loss or
  region counts). Tooltips explain what you're looking at.
- Write tooltips for beginners, the way a friendly teacher (think Khan
  Academy) would point at the picture and explain it: plain everyday words,
  natural sentences, two or three at most. Say what they're looking at, then
  what it means, then what they can do with it. What they can do goes in its
  own paragraph after a blank line ("\n\n"), starting "You can …". Walk
  through the reasoning one step at a time ("this, so that, which means"),
  e.g. "Without an activation function, there's no crease along the sheet,
  so there's no way to separate points. Thus, our final sheet will also be
  flat." Avoid jargon like "pre-activation" or "input space"; say "the
  grid on the right". Name the classes "Class 1" and "Class 2", written in
  their own colors.
- One name per view, everywhere: the 3D view is "the sheet" and the 2D view
  is "the grid" (never "the square"). With one input, the neuron's view is
  "the graph" (a line its activation bends) and the input space is "the
  number line".
- Use a colon only where it introduces something, like a displayed equation
  after a complete sentence ("Here's what that looks like:"). Don't use one
  to join an explanation onto a sentence; say it the way you'd say it out
  loud ("…is ReLU(z), which is z with everything below zero flattened").
  When the equation finishes the sentence ("The formula for sigmoid is …",
  "that's z = …"), it needs no colon.
- Where an idea is abstract, add a simple everyday analogy (no activation is
  like stacking ramps; ReLU is like pressing a sheet of paper onto a table).
- Explain, never coach: don't tell learners what to try ("add layers").
  State what happens ("Small networks get stuck here.") and let them work
  out the fix.

## Math is typeset like LaTeX

- Axis labels and other math ($x_1$, $x_2$, 0) use KaTeX's fonts the way
  LaTeX sets them: italic math letters, smaller lowered subscripts.
- Center a label as a whole, subscript included, by its ink
  (`layoutMathLabel` in `foldRender.js`).
- Labels drawn over a picture get a paper-colored halo, so any line passing
  behind a label breaks around the text instead of running through it. A
  label gets one halo around the whole thing: draw every piece's halo before
  any piece's ink, so a subscript's halo never cuts into its letter.
- In tooltips, an equation goes on its own centered line (`$$…$$`), like a
  displayed equation in a LaTeX document, with its punctuation inside.

## Direction carries meaning

- We read left to right, so **causes go on the left and effects on the
  right**. For example, a neuron's fold (the cause) goes left of the input
  space it reshapes (the effect).
- No arrow or other connector between the two; their order already says
  which way it goes.

## Color carries meaning

- Use the site's color tokens (`DESIGN.md`); never hard-code a data color.
- In Folding Space: amber is class A, plum is class B, cyan is the selected
  neuron, and ink is the decision boundary. In the network map, green lines
  are positive weights, red lines negative ones (all solid), darker and thicker
  lines stronger ones, and a faded neuron (with the lines it feeds) is off
  everywhere in the input space. The map's tooltip says so.
- Never use a color for decoration if it already means something.

## Views of the same thing look the same

- When two views show the same space (a 3D sheet over the input square and
  the 2D input square), mark them identically: the same grid lines at the
  same coordinates, the same points, the same frame, the same line styles,
  and the same starting orientation. They should read as one-to-one.
- With one input, the graph's plot and the number line are the same width,
  with the same grid lines, bend marks and points, and the number line sits
  level with the graph's zero line.
- Points are a lighter tint of their class color with a darker border of the
  same hue, in every view. On a 3D surface they are flat dots painted onto
  it, not discs standing off it.
- Where an activation has bounds (sigmoid's 1, tanh's 1 and −1), a folded
  sheet is scaled to them: the 1 level sits 85% of the way up the height
  arrow, so 0 and 1 always read as far apart.

## Building by hand

- What learners build by hand works exactly like a real network, never a
  simplified stand-in: every neuron adds up its inputs, each times its
  weight, plus its bias, then passes the total through the activation, and
  the layers are fully connected.
- Hands-On 1 (`SlopeSandbox`) is an activation and its slope, side by side,
  sharing z: drag along either graph to move a point, with the tangent line
  on the activation (green going up, red going down) and the slope's value
  on the slope graph; where the slope is nearly zero, both are shaded.
  Switching activations morphs each curve into the next (values, ranges,
  levels and all), and everything is clipped inside each graph's frame.
- Hands-On 3 (building a classifier) is laid out in three columns, cause to
  effect: the network (click a neuron to pick it), the picked neuron, and
  the answer on the number line. The picked neuron's graph shows each input
  times its weight (green or red) and its bias (orange) as thin lines, each
  with one dot to drag up or down, their sum as a thin gray line, and what
  the neuron passes on in cyan (the picked thing). Its formula sits under
  the graph in plain LaTeX, and dragging a number in it sideways changes the
  same weight or bias. Only the dots and the formula's numbers drag; neurons
  are only clicked.
- Parts nobody has touched pass things through: Layer 1 starts at zero,
  later layers start as identity, and the output starts by adding up the
  last layer. So what you build reaches the answer right away, and adding a
  layer changes nothing until you change it.
- Hands-On 5 is the same with two inputs (one `BuildSandbox` with
  `space="plane"`, like Folding Space's two versions). The picked neuron is
  a sheet over the grid, drawn as big as the grid, with every gesture
  Hands-On 4's sheet has (drag to turn, press and hold for the bird's-eye
  view, double-click to fold), and its weights and bias are set by dragging
  the formula's numbers. Its datasets are the grid's, minus Spiral, which
  takes far more neurons than anyone sets by hand.
- The graph never rescales under the pointer, and the sheet keeps one
  height scale until it reaches past ±2.
- A Restart button sits after Neurons in the control bar, and its arrow
  spins a full turn backwards each time it's clicked (clicking the
  selected dataset again does the same). Delete or Backspace removes the
  picked hidden neuron.

## Size and spacing

- The main views are capped in size and have generous space around them.
  They never run edge to edge.
- Leave clear gaps between views, between the views and the controls, and
  between the controls and the card's edge.

## Keep it clean

- Everything drawn stays inside its own frame: clip plot contents to the
  plot, so lines, caps and points never bleed past a border.
- Text never overlaps, clips or overflows its box.
- Check the sandbox in card mode with the lesson plan open and closed, and in
  fullscreen.
