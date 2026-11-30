---
name: gradient
description: How to build and change the Gradient learning site (this repo) the way Aryan wants it, without hand-holding. Covers lessons and their lesson cards, hands-on sandboxes and their visualizations, tooltips and explanation copy, colors, motion, the lesson plan and checklist sidebars, card/fullscreen behavior, readings and problem sets, testing in a headless browser, committing, and pushing and shipping to the live site (learnwithgradient.app). Use it for any work in the gradient repo, whether building a new lesson or sandbox, changing UI, writing or editing tooltip text, fixing a visual bug, or acting on a screenshot Aryan sends with a terse request like "fix this", "inc size slightly", "its off center". Use it even when the request seems small, and even if he doesn't name the skill.
---

# Gradient

Gradient is a Next.js site that teaches machine learning visually, for
beginners. The curriculum is sections, then chapters, then lessons. Each
lesson opens as a card holding a sequence of entries: an intro, lectures
(YouTube videos), and hands-on sandboxes (interactive visualizations). The
Activation Functions lesson and its Folding Space sandboxes are the
reference implementation. When unsure how something should look or behave,
make it match what's already there.

Aryan wants to say what he wants once and have it done right: built,
checked in the browser, committed, and reported briefly. Everything below
exists so that he never has to repeat a rule or walk you through the steps.

## Before you touch anything

1. Read `DESIGN.md` (site-wide rules) and, for sandbox work,
   `src/sandboxes/README.md`. They are the source of truth and Aryan keeps
   them current. If they disagree with this skill, they win.
2. Read the code you're changing and its neighbors. Most patterns already
   exist, such as the tooltip system, sliding pills, the crossfade, ink-centered
   math labels, the edge strips, and the scroll fades. Reuse them; don't invent
   a parallel version.
3. Pick the reference file for the job:
   - New lesson, lesson entries, lesson plan, or checklist:
     `references/lessons.md`
   - New or changed sandbox, canvas drawing, 3D views, or controls:
     `references/sandboxes.md`
   - Tooltip text, explanations, or any words a learner reads:
     `references/writing.md`
   - Checking your work in a headless browser, and testing pitfalls:
     `references/testing.md`

## The rules Aryan corrects most

These come up again and again. Each is explained in the docs above, and the
reason is given here so you can apply it to cases nobody has listed yet.

- **Simple, consistent, fewest moving parts.** This is the rule behind most
  of the others. Before adding a control, ask whether the thing can do it
  itself: a gesture on the object, explained in its tooltip. Don't add
  buttons for what already happens on its own.
- **Never change anything instantly.** Every visible change animates:
  colors transition, things fade or slide, numbers glide, and canvases
  crossfade. If you add state that changes what's on screen, add its
  animation in the same change. Opening and closing sidebars, hover states,
  selections, and swapped content all count.
- **Card and fullscreen only scale.** Content is laid out once at card size
  and zoomed. Nothing re-wraps, reorders, or reorients. Edge-anchored pieces
  may slide out to the card's edges using `--info-card-extra-x/-y`. Never
  write fullscreen-only layout.
- **Corners are equal and owned.** A corner-aligned thing sits the same
  distance from both edges, measured from the ink, not the box. The plan
  toggle owns the top-left and the projector rope owns the top-right, so
  nothing may sit under the rope (a passing note, up for a moment, draws
  over it instead).
- **Minimal text on screen; explanations in tooltips.** No titles, captions,
  legends, or stats on the page. A tooltip explains what you're looking at, in
  beginner prose (see `references/writing.md`).
- **Color means one thing everywhere.** Use the tokens in `:root`
  (`src/components/Navbar.css`): amber `--class-a` and plum `--class-b` for the
  two classes, cyan `--highlight` for the selected thing, green
  `--positive` and red `--negative` for signs (solid lines, never dashed for
  sign), orange `--bias` for a bias, `--line` ink, and `--surface` paper. Never
  hard-code a hex value a token already covers.
- **Direction means something.** Causes go on the left and effects on the
  right, with no arrows between them.
- **Two views of one space match one-to-one.** They share the same grid, the
  same points, the same frame, the same size, and the same orientation.
- **Math is LaTeX.** Use KaTeX for every formula and axis label, with labels
  centered by their ink and a paper halo when drawn over a picture.
- **No focus outlines anywhere.** No middle dot "·" anywhere; use a comma
  instead ("Layer 1, Neuron 1").
- **Clean edges.** Nothing bleeds past its frame and no text overlaps or
  clips. Content stays centered with even spacing.
- **Stay in the lesson's scope.** Don't add ideas that belong to another
  lesson. For example, learning-rate controls don't go in Activation
  Functions, and a reading on weight initialization doesn't either.
- **Always say why, with every number shown.** In any explanation, each
  claim comes with its reason, and every number has a visible source.
  Qualitative words are specific ("a small negative number", never "almost
  nothing"), and terms are exact ("probability", not "chance").
- **Everything comes back where it was left.** Each lesson reopens on its
  last entry, at the same scroll and lecture time. Any new view that
  scrolls or plays keeps its place the same way.
- **Right and wrong are ink, not color.** Green and red already mean a
  sign, so a right answer is a drawn check and a wrong one a drawn cross.

When Aryan states a new general rule ("that should be a general rule",
"make that the standard", "never ... anywhere"), apply it across the whole
site, not just the spot he pointed at. Then write it into `DESIGN.md` or
`src/sandboxes/README.md` in the same turn, so it sticks.

## How to work

### Reading his requests

Aryan writes tersely and often sends a screenshot ("inc inp neu siz sligh",
"its off center bug fix it", "do the same for left sidebar asw"). Work out
what the screenshot shows, find the element in code, and act. Don't ask
clarifying questions when the intent is recoverable from the screenshot, the
code, or these rules. Messages often arrive while you're mid-task. Handle
each one, keep the earlier work going, and don't drop anything: keep a
running list of everything he's asked for in the session, since he checks
("what's everything I asked that you still haven't done?").

When he names a place, a size, a wording or a choice, do exactly that, not
your own variant. He asked for the task note in the top-right and got it
bottom-left once; that cost a round trip. When he rewrites a sentence, use
his version as written and apply its pattern everywhere else. When he says
he likes something as it is ("leave it as is"), don't change it.

"Do the same for X" means the same change, in full, on the mirror piece:
the left and right sidebars, Hands-On 2 and 4, the 1D and 2D versions of a
sandbox all get each other's fixes.

"Fix this" means fixing the root cause wherever it lives, not patching the
one pixel he circled. For example, the intro sat off-center because the
checklist's open state survived switching entries. The fix derived that
state from the entry, so it couldn't happen anywhere else either.

### When he asks for options, render them

"What are our options", "show me", "render a couple", "give me a preview",
"what are alternative designs": build a dev page at `app/dev/<topic>/page.jsx`
that shows every option side by side, using the real components, code and
tokens where possible. Existing examples are `app/dev/palettes`,
`app/dev/axis-labels`, `app/dev/weight-word` and `app/dev/build-ux`.

- **Make it interactive whenever the choice is about how something feels to
  use** (interactions, gestures, animation, layout that responds). Each
  option is a working prototype he can click, drag and play with, ideally on
  a small real task (like getting a dataset to 100%), not a static picture.
  Static side-by-side renders are only for purely visual choices (colors,
  type, label styles), shown at real size and enlarged.
- **Show each option where it will live.** Put every option inside a
  replica of the real thing it's for (the sandbox's card, layout, corner
  map and control bar, using the real components), not floating on its own,
  so he judges it in context.
- **Open it for him.** As soon as the page builds and you've checked it
  works headless, open it in a new tab in his Chrome (Claude in Chrome:
  `tabs_create_mcp`, then `navigate` to `http://localhost:3000/dev/<topic>`)
  and tell him which tab it's in. Never just hand him a URL. This is the
  only window you open on his Mac; all testing is headless.

Let him pick, then apply the choice and update the docs. Keep the dev page;
it's a useful record.

### When he asks a conceptual question, answer it like a teacher

He asks things like "is it averaging slopes or a function of a function?",
"what is that called?", and "train or test accuracy?". Answer accurately and
plainly, and correct him gently if his framing is off. He wants the right
model, not agreement. If the answer suggests a change to the site, say so,
and make it if he agrees, or make it right away if it's clearly what he's after.

### Verify in the browser, every time

Nothing is done until you've seen it in a headless browser at
`http://localhost:3000` (dev server: `.claude/launch.json`, `npm run dev`).
Never open windows or tabs on Aryan's Mac to test; drive headless Chromium
from a script and send him the screenshots worth seeing. Check it:

- in card mode with the lesson plan **open** and **closed**,
- in **fullscreen** (double-click the card),
- after the interaction, not just at rest: hover, click, drag, scroll,
  switch entries, switch options,
- with numbers rather than eyeballing for centering, gaps, and sizes. Use
  `getBoundingClientRect` and compare centers and gaps to the pixel.

Zoom screenshots on the thing you changed. `references/testing.md` has the
recipes and the traps, such as synthetic events React ignores, Fast Refresh
resetting the card, and the tilted card's bounding boxes.

### Commit as you go, without asking

Commit each verified change as its own atomic commit, with a short
imperative subject in the repo's style ("Make the map's output neuron as
wide as an input square"). If the body is needed, say why. Never ask whether
to commit. The working tree often holds other people's uncommitted work, so
stage only your hunks. Build a partial patch (`git diff` → keep your hunks →
`git apply --cached`) instead of `git add`-ing whole files, and leave
unrelated changes alone.

### Edit safely

For edits with `$`, backslashes, or many replacements (KaTeX strings, regexes,
multi-file changes), write a small Python script to the scratchpad that
asserts each old string occurs exactly once, then run it with
`python3 -I <file>`. Shell heredocs with those characters can trip the
sandbox's safety checks.

### Ship to the live site when he asks

Commit as you go, but push only when he asks ("push everything", "make
the live site reflect this"). Then:

1. Merge `origin/dev` into `dev` first (`git fetch`, `git merge --no-edit
   origin/dev`), since he sometimes edits on GitHub.
2. Build for production without touching the running dev server's `.next`:
   `git worktree add --detach <scratchpad>/buildcheck HEAD`, symlink the
   repo's `node_modules` into it, run `npx next build` there, then remove
   the worktree. Fix anything that fails before pushing.
3. `git push origin dev`. Vercel builds a preview of every push to `dev`;
   wait for its commit status (`gh api repos/learnwithgradient/gradient/commits/<sha>/status`)
   to turn `success`.
4. The live site, `https://learnwithgradient.app`, is Vercel's production
   build of the `prod` branch. Open a pull request from `dev` to `prod`
   (`gh pr create --base prod --head dev`), and once it's mergeable and the
   preview passed, merge it with a merge commit (`gh pr merge --merge`).
5. Wait for the production deployment of the merge commit to succeed, then
   run a headless check against the live URL (the lesson's entries, the
   newest feature, an API route, no console errors).

The GitHub Pages workflow (`.github/workflows/deploy-pages.yml`, on
`main`/`master`) is a leftover and deploys nothing. Never push other
people's uncommitted changes in the working tree; mention them instead.

### Report briefly

Lead with what changed and what you checked. Mention anything you couldn't
verify, any judgment call he might want to reverse, and real follow-ups,
offered once. No recaps of the process.

## Done means

- [ ] Matches `DESIGN.md` and `src/sandboxes/README.md`
- [ ] Every visible change animates; nothing blinks
- [ ] Looks right in card mode (plan open and closed) and fullscreen,
      checked headless, with measurements where alignment matters
- [ ] Words follow `references/writing.md`
- [ ] No console errors from your change
- [ ] Any new general rule is written into the docs
- [ ] Committed atomically, with only your hunks
