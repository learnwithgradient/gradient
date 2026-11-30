# Writing for learners

Covers tooltips, explanations, checklist items, and any other words a learner
reads. The audience is a curious beginner. Write the way a good Khan Academy
teacher talks while pointing at the picture: plain everyday words, natural
sentences, and the reasoning walked through one step at a time. Be concise,
but never terse or full of jargon, and never write an essay.

## Shape of a tooltip

1. What you're looking at.
2. What it means and why, walked through step by step ("this, so that,
   which means…").
3. Optionally, what you can do with it, in its own paragraph after a blank
   line (`\n\n`), starting "You can …".

Two or three sentences is typical. Add a displayed equation where the idea
has a formula.

**Example: the sheet, folded with ReLU**
> Each spot on this sheet matches a spot on the grid on the right, and its
> height is this neuron's value there. ReLU flattens everything below zero,
> so the sheet folds along the cyan line.
>
> You can double-click to unfold it, drag to turn it around, or press and
> hold to see it from above, lined up with the grid.

## Walk through the reasoning

Aryan's model rewrite shows the pattern. Before:
> With no activation nothing bends it, so it stays flat, and flat sheets
> stacked on flat sheets stay flat.

After (his version):
> Without an activation function, there's no crease along the sheet, so
> there's no way to separate points. Thus, our final sheet will also be flat.

Each clause leads to the next one, and the cause comes before the effect.

## Rules, with the reason for each

- **Describe what's on screen.** If the graph shows ReLU(z), say "what you see
  on the sheet is ReLU(z)", not "the height goes from z to ReLU(z)". The
  learner can only see what's drawn.
- **Explain surprises.** If a neuron is zero everywhere, say why: everything
  feeding into it adds up to a negative number at every spot, so ReLU
  flattens all of it.
- **Use an analogy when the idea is abstract**, and check that it's accurate.
  For example, no activation is like stacking ramps, since you only ever get
  another ramp, and ReLU is like pressing a sheet of paper onto a table. If
  Aryan offers an analogy that's slightly wrong ("averaging slopes"), correct
  it and use the right one.
- **Explain, never coach.** Say "Small networks get stuck here." Don't say
  "Try adding more layers." Learners work out the fix themselves.
- **No statistics in tooltips.** Step counts, region counts, loss, and
  accuracy turn an explanation into a dashboard.
- **No jargon.** Avoid "pre-activation" and "input space". Say "the grid on
  the right" and "everything feeding into this neuron".
- **One name per thing, everywhere.** The 3D view is "the sheet" and the 2D
  view is "the grid", never "the square". With one input, the neuron's view is
  "the graph" (a line that bends, like a hockey stick for ReLU) and the input
  space is "the number line". Classes are "Class 1" and
  "Class 2", written `{Class 1}` / `{Class 2}` so they show in their colors.
  Never say "amber" or "plum".
- **Color the terms.** Write `{weight}` / `{weights}` (the word splits
  diagonally, green top-left and red bottom-right) and `{bias}` (orange). In a
  formula, color each weight's number by its sign and the bias orange (see
  `neuronFormula`).

## Math

- **Every number has a source the learner can see.** Never use a number
  that isn't on screen or worked out right there. Name each weight and bias
  when it's used ("adds its bias, −1.0"), show every step of a calculation
  (sigmoid's formula, then $e^{4} \approx 54.6$, then $1/55.6 \approx 0.018$),
  and in a figure write each weight beside its line and each bias, in words,
  beside its neuron ("bias −1"), never as an unexplained badge or symbol.
  Where something is multiplied, show the two numbers. If a learner could
  ask "where did that come from?", answer it in place.
- **Labels never touch lines.** A number for a line sits just above it, with
  room to spare, and no label overlaps a line, a shape or another label.
- **Names on top.** In a figure, every shape's name ("gate", "value",
  "SiLU", "output") sits above it, and a neuron's bias sits under it.
- **Captions say what happens, in plain words.** The figure already shows
  the numbers, so a caption explains what's going on qualitatively, the way
  you'd say it out loud ("the gate is negative this time, so SiLU turns it
  into a small negative number"), not a list of figures or a recap of the
  math.
- **Always say why.** Every claim comes with its reason, right there: not
  just that the last layer of a price predictor has no activation, but that
  the answer could be any size or even negative, so bending it would only
  get in the way. If a learner could ask "why?", answer it in place.
- **Use the right term.** Plain words are good, but not when they blur
  what a thing is: sigmoid gives a probability between 0 and 1, not a
  "chance"; softmax gives probabilities that add up to 1.
- **Qualitative, but specific.** Say what a thing actually is, "a small
  negative number", "0", "a little less than the value", never a vague
  "almost nothing" or "hardly anything".
- Use KaTeX for all math: `$z$` inline, and a displayed equation as
  `$$…$$` on its own centered line, with its closing punctuation inside the
  math.
- Introduce a formula naturally. Write "The formula for sigmoid is
  $$\sigma(z) = \frac{1}{1+e^{-z}}.$$" rather than "In symbols:". After a
  first sentence that names a quantity, add the specific one, as in "For this
  neuron, that's $$z = 1.3x_1 - 0.8x_2 + 0.2.$$"
- Hidden neurons say "Here's what that looks like:" before their formula.
  The output neuron explains that it adds up the last layer the same way and
  then applies sigmoid ($\hat{y} = \sigma(z)$) for two classes, noting that
  many classes would use softmax instead.
- Show every term, even one that rounds to 0.0, so the formula always has
  each weight and the bias the text mentions.

## Punctuation and typography

- **Colons:** use one only when a complete sentence introduces something,
  like a displayed equation ("Here's what that looks like:"). Never use one
  to bolt an explanation onto a sentence. Write "…is ReLU(z), which is z with
  everything below zero flattened", not "…is ReLU(z): z with…". When the
  equation finishes the sentence ("The formula for ReLU is …"), it needs no
  colon.
- **No middle dot "·" anywhere.** Use a comma instead: "Layer 1, Neuron 1".
- **Capitalize** neuron titles as "Layer 1, Neuron 1" and the output's as
  "Output".

## Problem sets

- Every question takes thought: no answer can be lifted straight from a
  sentence in the lesson. Easy sets test the ideas without heavy math;
  hard sets mix rigorous math research leans on with interview-style
  scenarios built on real results (a paper, an incident), each checked.
- Every wrong option is one specific, plausible mistake. A wrong number is
  what you'd get by slipping at one step and doing the rest right (never
  just the answer plus or minus one), and a wrong statement is mostly true
  with one thing wrong.
- Word options in a question are the same length (within a few
  characters), and the right one is never the odd one out by length.
- A wrong option's `why` says what's wrong with it, and its `hint` points
  toward the right way of thinking, often as a question, without naming
  the answer. The right option's `explain` walks through why it's right,
  with every number shown. Options are shuffled, so never refer to one by
  its letter.
- Check every number by computing it before it ships.

## Checklist items

These are short, concrete things to do, one per line, in the same voice:
natural, concise prose with no period at the end and no parentheses. They
state the goal ("Get Middle to 99% with Tanh"), naming datasets and
activations the way the control bar does. They don't give away how to get
there, and they stay within the lesson's topic. Since each one ticks itself
(see `lessons.md`), it has to be a state the sandbox can check, not
something to notice.
