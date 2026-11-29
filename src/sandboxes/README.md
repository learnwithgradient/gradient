# Sandbox standards

Every interactive sandbox in a lesson follows these rules. Check a new or
changed sandbox against all of them before calling it done. Above all: keep
everything simple and consistent everywhere.

## Keep the card's corners clear

- **Top right:** the projector rope hangs from the top bar over the top-right
  of the lesson card, most of all in fullscreen. Nothing may sit there, and
  nothing may ever be hidden under the rope.
- **Bottom left:** the lesson plan toggle lives there. Leave it free.
- The top left is free for an overview map, like a network diagram.

## Keep the content centered

- The main views sit in the middle of the card. Never add a side rail or
  anything else that pushes them off-center or leaves a block of empty space
  on one side.

## Controls go in one bar along the bottom

- Never along the top, and not in a side rail.
- One centered bar of multiple-choice sections (for example Data, Activation,
  Layers), each with a short label, separated by thin vertical lines.
- The primary action (for example Train) sits at the bottom-right end of the
  bar.
- A control tied to one view, like a slider for one panel, sits directly
  below that view.

## Minimal text

- No titles, legends, captions, readouts or explanatory paragraphs on screen.
  Keep only the short labels needed to use the controls.
- Explanations, live numbers (accuracy, regions, status) and legends go in
  tooltips that appear when you hover over a view or control.

## Direction carries meaning

- We read left to right, so **causes go on the left and effects on the
  right**. For example, a neuron's fold (the cause) goes left of the input
  space it reshapes (the effect).
- Connect cause and effect with an arrow.

## Color carries meaning

- Each color means one thing everywhere in the sandbox: in every view, the
  map and the controls.
- In Folding Space: gold is class A, teal is class B, coral is the selected
  neuron, and ink is the decision boundary.
- Never use a color for decoration if it already means something.

## Views of the same thing look the same

- When two views show the same space (a 3D sheet over the input square and
  the 2D input square), mark them identically: the same grid lines at the
  same coordinates, the same points, the same frame, the same line styles,
  and the same starting orientation. They should read as one-to-one.
- Points on a 3D surface are flat dots painted onto it, not discs standing
  off it.

## Size and spacing

- The main views are capped in size and have generous space around them.
  They never run edge to edge.
- Leave clear gaps between views, between the views and the controls, and
  between the controls and the card's edge.

## Keep it clean

- Everything drawn stays inside its own frame: clip plot contents to the
  plot, so lines, caps and points never bleed past a border.
- Text never overlaps, clips or overflows its box at any card size,
  including fullscreen and with the lesson plan open.
- Check the sandbox at the normal card size, with the lesson plan open and
  closed, and in fullscreen.
