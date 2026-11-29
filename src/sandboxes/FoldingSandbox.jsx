import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import katex from "katex";
import {
  ACTIVATIONS,
  ACTIVATION_IDS,
  DATASETS,
  DATASET_IDS,
  LINE_DATASETS,
  LINE_DATASET_IDS,
  createModel,
  createRng,
  findOffNeurons,
  getAccuracy,
  trainSteps,
} from "./foldNet";
import {
  drawInputSpace,
  drawNeuronGraph,
  drawNeuronSurface,
  drawNumberLine,
  layoutMathLabel,
} from "./foldRender";
// KaTeX's fonts, for axis labels typeset the way LaTeX sets them.
import "katex/dist/katex.min.css";

const EXTENT = 1.2;
const STEPS_PER_FRAME = 2;
const LEARNING_RATE = 0.03;
const MAX_STEPS = 6000;
const FIT_LOSS = 0.01;
// While training, the map re-renders this often so its weight lines follow along.
const MAP_REFRESH_FRAMES = 6;
const FOLD_ANIMATION_MS = 1100;
const TOOLTIP_DELAY_MS = 280;
// The sandbox's fixed layout size, in CSS pixels before scaling. Keep in sync
// with .fold-sandbox in FoldingSandbox.css.
const SANDBOX_WIDTH = 740;
const SANDBOX_HEIGHT = 540;

const ACTIVATION_SHORT_LABELS = { leaky: "Leaky" };

// Explanations live in hover tooltips so the sandbox itself stays nearly
// text-free (see README.md). They're written for beginners: plain words that
// walk through the reasoning one step at a time ("this, so that, which means").
const DATASET_TIPS = {
  split:
    "{Class 1} and {Class 2} sit on opposite sides, so one straight line can separate them. That means even a network without an activation function can get this one right.",
  xor: "{Class 1} and {Class 2} each sit in opposite corners, so no single straight line can separate them. The network has to fold space to get this one right.",
  circle:
    "{Class 1} is surrounded by {Class 2}, so a straight line won't work. The network has to fold space enough to draw a loop around the middle.",
  spiral:
    "{Class 1} and {Class 2} wind around each other, so the network has to fold space many times to pull them apart. Small networks get stuck here.",
};

// The same, for the one-input sandbox, where the points sit on a number line.
const LINE_DATASET_TIPS = {
  split:
    "{Class 1} is on the left and {Class 2} is on the right, so the network only has to split the line in one place. That means even a network without an activation function can get this one right.",
  middle:
    "{Class 1} sits in the middle with {Class 2} on both sides, so the network has to split the line in two places. A straight line can only cross zero once, so the network has to bend it to get this one right.",
  stripes:
    "{Class 1} and {Class 2} take turns along the line, so the network has to split it in many places. That takes a lot of bends, so small networks get stuck here.",
};

const RERUN_TIP = "\n\nYou can click it again to start over with new random {weights}.";

// Each one says what the activation does, then its formula on its own
// centered line ("The formula for sigmoid is $$…$$"), like a displayed
// equation in LaTeX.
const ACTIVATION_TIPS = {
  none: "Without an activation function, each neuron passes on $z$, the sum of everything feeding into it, unchanged. The formula is just $$f(z) = z.$$ So each neuron is just a flat, tilted sheet. Adding flat sheets together is like stacking ramps. You only ever get another flat ramp, just tilted a new way. So however many layers you add, the network can only draw one straight line.",
  relu: "ReLU flattens everything below zero. The formula for ReLU is $$\\mathrm{ReLU}(z) = \\max(0, z).$$ It's like pressing a tilted sheet of paper onto a table. The part that would go under the table lies flat on it, and the sheet creases where it meets the table. Later layers fold the already-folded sheet again, so their creases can bend.",
  leaky:
    "Leaky ReLU is like ReLU, but instead of flattening everything below zero, it just makes it much shallower. The formula for Leaky ReLU is $$\\mathrm{LeakyReLU}(z) = \\max(0.1z, z).$$ So there's still a crease, but nothing gets squashed completely flat.",
  tanh: "Tanh squeezes each neuron's sheet between a floor and a ceiling. The formula for tanh is $$\\tanh(z) = \\frac{e^{z} - e^{-z}}{e^{z} + e^{-z}}.$$ Instead of a sharp crease, the sheet bends smoothly, so the dividing line comes out curved with no sharp corners.",
  sigmoid:
    "Sigmoid bends smoothly like Tanh, but squeezes every value between 0 and 1. The formula for sigmoid is $$\\sigma(z) = \\frac{1}{1 + e^{-z}}.$$ That makes the sheets flatter, so the network usually learns more slowly.",
  gelu: "GELU is like a smooth ReLU. Instead of a sharp crease, it rounds the bend, and just below zero it dips a little before flattening out. The formula for GELU is $$\\mathrm{GELU}(z) = z\\,\\Phi(z),$$ where $\\Phi(z)$ is how much of a bell curve lies to the left of $z$. It's what most language models, like GPT, use.",
  silu: "SiLU, also called Swish, is another smooth ReLU, with almost the same shape as GELU. The formula for SiLU is $$\\mathrm{SiLU}(z) = z\\,\\sigma(z),$$ which is $z$ times the sigmoid of $z$. It's the activation inside SwiGLU, the layer that models like LLaMA use.",
};

// The activations, for the one-input sandbox, where each neuron is a line.
const LINE_ACTIVATION_TIPS = {
  none: "Without an activation function, each neuron passes on $z$, the sum of everything feeding into it, unchanged. The formula is just $$f(z) = z.$$ So each neuron's graph is a straight line. Adding straight lines together is like stacking ramps. You only ever get another straight ramp, so the network can only split the number line in one place.",
  relu: "ReLU flattens everything below zero. The formula for ReLU is $$\\mathrm{ReLU}(z) = \\max(0, z).$$ So each neuron's straight line gets one bend where it crosses zero, like a hockey stick. Adding bent lines together lets the network's answer go up and down, so it can cross zero in many places.",
  leaky:
    "Leaky ReLU is like ReLU, but instead of flattening everything below zero, it just makes it much shallower. The formula for Leaky ReLU is $$\\mathrm{LeakyReLU}(z) = \\max(0.1z, z).$$ So each line still bends, but nothing gets squashed completely flat.",
  tanh: "Tanh squeezes each neuron's line between a floor and a ceiling. The formula for tanh is $$\\tanh(z) = \\frac{e^{z} - e^{-z}}{e^{z} + e^{-z}}.$$ Instead of bending sharply, the line curves smoothly, like a stretched-out letter S.",
  sigmoid:
    "Sigmoid curves smoothly like Tanh, but squeezes every value between 0 and 1. The formula for sigmoid is $$\\sigma(z) = \\frac{1}{1 + e^{-z}}.$$ That makes the curves flatter, so the network usually learns more slowly.",
  gelu: "GELU is like a smooth ReLU. Instead of a sharp bend, it rounds the corner, and just below zero it dips a little before flattening out. The formula for GELU is $$\\mathrm{GELU}(z) = z\\,\\Phi(z),$$ where $\\Phi(z)$ is how much of a bell curve lies to the left of $z$. It's what most language models, like GPT, use.",
  silu: "SiLU, also called Swish, is another smooth ReLU, with almost the same shape as GELU. The formula for SiLU is $$\\mathrm{SiLU}(z) = z\\,\\sigma(z),$$ which is $z$ times the sigmoid of $z$. It's the activation inside SwiGLU, the layer that models like LLaMA use.",
};

function getNeuronLabel(selected, outputLayer) {
  if (selected.layer === outputLayer) return "Output";
  return `Layer ${selected.layer + 1}, Neuron ${selected.index + 1}`;
}

// One labelled multiple-choice section of the control bar.
const PILL_LEAD_MS = 360;
const PILL_TRAIL_DELAY_MS = 70;
const PILL_EASE = "cubic-bezier(0.3, 1.45, 0.55, 1)";

// The selected option's pill. When the choice changes it slides over with a
// rubber-band feel: the edge facing the new option sets off first, the other
// follows a beat later, so the pill stretches toward its target and both
// edges overshoot slightly before settling.
function SlidingPill({ value }) {
  const pillRef = useRef(null);
  const [box, setBox] = useState(null);

  useLayoutEffect(() => {
    const container = pillRef.current?.parentElement;
    const active = container?.querySelector(`[data-choice="${CSS.escape(String(value))}"]`);
    if (!container || !active) return;
    const left = active.offsetLeft;
    const right = container.clientWidth - (active.offsetLeft + active.offsetWidth);
    setBox((previous) => ({
      left,
      right,
      direction: previous ? Math.sign(left - previous.left) : 0,
    }));
  }, [value]);

  let transition = "none";
  if (box && box.direction !== 0) {
    const leading = box.direction > 0 ? "right" : "left";
    const trailing = box.direction > 0 ? "left" : "right";
    transition = `${leading} ${PILL_LEAD_MS}ms ${PILL_EASE}, ${trailing} ${PILL_LEAD_MS}ms ${PILL_EASE} ${PILL_TRAIL_DELAY_MS}ms`;
  }

  return (
    <span
      ref={pillRef}
      className="fold-sandbox-choice-pill"
      style={box ? { left: box.left, right: box.right, transition } : { visibility: "hidden" }}
      aria-hidden="true"
    />
  );
}

function ChoiceGroup({ label, tipPrefix, options, value, onChange, onReselect }) {
  return (
    <div
      className="fold-sandbox-section"
      role="group"
      aria-label={label}
      data-tip={`${tipPrefix}:${value}`}
    >
      <span className="fold-sandbox-section-label">{label}</span>
      <div className="fold-sandbox-choices">
        <SlidingPill value={value} />
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`fold-sandbox-choice${option.id === value ? " is-active" : ""}`}
            aria-pressed={option.id === value}
            data-tip={`${tipPrefix}:${option.id}`}
            data-choice={option.id}
            onClick={() => (option.id === value ? onReselect?.() : onChange(option.id))}
          >
            <span className="fold-sandbox-choice-label">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Stepper({ label, tip, value, min, max, onChange }) {
  return (
    <div className="fold-sandbox-section" role="group" aria-label={label} data-tip={tip}>
      <span className="fold-sandbox-section-label">{label}</span>
      <div className="fold-sandbox-choices">
        <button
          type="button"
          className="fold-sandbox-choice"
          aria-label={`Fewer ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <span key={value} className="fold-sandbox-stepper-value" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          className="fold-sandbox-choice"
          aria-label={`More ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}

// The training accuracy in the grid's corner, in the site's title font. The
// number glides to each new value rather than jumping.
function AccuracyReadout({ value }) {
  const [shown, setShown] = useState(value ?? 0);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  useEffect(() => {
    if (value === null) return undefined;
    const from = shownRef.current;
    const start = performance.now();
    let frame = 0;
    const step = (now) => {
      const progress = Math.min(1, (now - start) / ACCURACY_GLIDE_MS);
      const eased = 1 - (1 - progress) ** 3;
      setShown(from + (value - from) * eased);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <span
      className={`fold-sandbox-accuracy${value === null ? " is-waiting" : ""}`}
      data-tip="accuracy"
      aria-label={value === null ? undefined : `Training accuracy ${Math.floor(value * 100 + 1e-6)} percent`}
    >
      {Math.floor(shown * 100 + 1e-6)}%
    </span>
  );
}

const ACCURACY_GLIDE_MS = 260;

// ŷ (LaTeX's \hat{y}) from KaTeX's fonts, as fractions of the font size: the
// italic y's ink runs 0.019 to 0.496 across, and from 0.442 above to 0.205
// below the baseline; the hat (ˆ) sits 0.0506 right of the y's origin (LaTeX's
// accent skew for y), its ink reaching 0.694 above the baseline. Together
// their ink is centered 0.2575 right of the y's origin and 0.2445 above the
// baseline.
const Y_HAT = { inkCenterX: 0.2575, inkCenterAboveBaseline: 0.2445, hatOffset: 0.0506 };

// An axis label typeset the way LaTeX sets it ($x_1$): an italic math x with
// a smaller upright subscript, in KaTeX's fonts (see .fold-math).
function MathLabel({ base, sub }) {
  return (
    <span className="fold-math">
      <span className="fold-math-base">{base}</span>
      {sub ? <span className="fold-math-sub">{sub}</span> : null}
    </span>
  );
}


// Wiring diagram of the network. Hidden and output neurons are buttons that
// choose which neuron the 3D view shows. Neurons that are off everywhere in
// the input space fade, along with the lines they feed.
export function NetworkDiagram({ model, selected, offNeurons, onSelect }) {
  const fadeIf = (isOff, color) =>
    isOff ? `color-mix(in srgb, ${color} 40%, var(--surface))` : color;
  // The viewBox hugs what's drawn (the outermost nodes and the labels), so the
  // map's visible edges are its box edges and it can sit evenly in a corner.
  const span = 248;
  const columns = model.sizes.length;
  const widest = Math.max(...model.sizes);
  const spacing = Math.min(26, 96 / Math.max(1, widest - 1));
  const radius = Math.min(8, spacing * 0.36);
  // Input squares are a little bigger than the neurons' circles, and the
  // output neuron (ŷ) is as wide as an input square.
  const inputHalf = radius * 1.2;
  const outputRadius = inputHalf;
  const xOf = (column) => (column * span) / (columns - 1);
  const yOf = (index, count) => (index - (count - 1) / 2) * spacing;
  const pad = 1.5;
  const inputCount = model.sizes[0];
  const nodeExtent =
    Math.max(((widest - 1) / 2) * spacing + radius, ((inputCount - 1) / 2) * spacing + inputHalf) + pad;
  const labelY = nodeExtent + 16;
  const viewBox = [
    -inputHalf - pad,
    -nodeExtent,
    span + inputHalf + outputRadius + 2 * pad,
    nodeExtent + labelY + 3,
  ].join(" ");

  const edges = [];
  model.layers.forEach((layer, l) => {
    for (let j = 0; j < layer.fanOut; j += 1) {
      for (let i = 0; i < layer.fanIn; i += 1) {
        const weight = layer.W[j * layer.fanIn + i];
        const strength = Math.min(1, Math.abs(weight) / 2);
        const isFromOff = l > 0 && offNeurons.has(`${l - 1}:${i}`);
        edges.push(
          <line
            key={`${l}-${j}-${i}`}
            className={`fold-sandbox-diagram-edge${isFromOff ? " is-off" : ""}`}
            x1={xOf(l)}
            y1={yOf(i, layer.fanIn)}
            x2={xOf(l + 1)}
            y2={yOf(j, layer.fanOut)}
            style={{ stroke: weight < 0 ? "var(--negative)" : "var(--positive)" }}
            strokeOpacity={0.16 + 0.55 * strength}
            strokeWidth={0.5 + 1.7 * strength}
          />
        );
      }
    }
  });

  return (
    <svg
      className="fold-sandbox-diagram"
      viewBox={viewBox}
      role="group"
      aria-label="Network diagram. Choose a neuron to inspect."
      data-tip="map"
    >
      {edges}
      {Array.from({ length: inputCount }, (_, i) => (
        <rect
          key={`input-${i}`}
          x={xOf(0) - inputHalf}
          y={yOf(i, inputCount) - inputHalf}
          width={inputHalf * 2}
          height={inputHalf * 2}
          rx={2}
          style={{ fill: "var(--surface)", stroke: "var(--line)" }}
          strokeWidth={1.5}
          data-tip={`input:${i}`}
        />
      ))}
      {/* x₁ and x₂ in the input squares, typeset like LaTeX and centered as
          a whole (subscript included) by their ink. */}
      {Array.from({ length: inputCount }, (_, i) => {
        const sub = String(i + 1);
        const layout = layoutMathLabel({ base: "x", sub }, inputHalf * 1.3);
        const cx = xOf(0);
        const cy = yOf(i, inputCount);
        return (
          <g key={`input-label-${i}`} className="fold-sandbox-diagram-input-label">
            <text
              x={cx + layout.base.x}
              y={cy + layout.base.y}
              className="fold-math-base"
              style={{ fontSize: layout.base.size }}
            >
              x
            </text>
            <text x={cx + layout.sub.x} y={cy + layout.sub.y} style={{ fontSize: layout.sub.size }}>
              {sub}
            </text>
          </g>
        );
      })}
      {model.layers.map((layer, l) =>
        Array.from({ length: layer.fanOut }, (_, j) => {
          const isSelected = selected.layer === l && selected.index === j;
          const isOff = offNeurons.has(`${l}:${j}`);
          const isOutput = l === model.layers.length - 1;
          const label = isOutput ? "Output" : `Layer ${l + 1}, neuron ${j + 1}`;
          return (
            <circle
              key={`${l}-${j}`}
              className={`fold-sandbox-diagram-node${isOff ? " is-off" : ""}`}
              cx={xOf(l + 1)}
              cy={yOf(j, layer.fanOut)}
              r={isOutput ? outputRadius : radius}
              // An off neuron fades by mixing its colors toward the paper,
              // not by turning see-through, so the lines under it stay hidden.
              style={{
                fill: isSelected ? fadeIf(isOff, "var(--highlight)") : "var(--surface)",
                stroke: fadeIf(isOff, "var(--line)"),
              }}
              strokeWidth={1.6}
              role="button"
              tabIndex={0}
              aria-label={label}
              aria-pressed={isSelected}
              data-tip={`node:${l}:${j}`}
              onClick={() => onSelect({ layer: l, index: j })}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect({ layer: l, index: j });
                }
              }}
            />
          );
        })
      )}
      {/* ŷ in the output neuron, set like LaTeX's \hat{y}: an italic y with a
          hat placed the way LaTeX skews accents over italic letters, the two
          centered together by their ink. */}
      {(() => {
        // The same size as the x in the input squares.
        const size = inputHalf * 1.3;
        const yOriginX = xOf(columns - 1) - Y_HAT.inkCenterX * size;
        const baseline = Y_HAT.inkCenterAboveBaseline * size;
        return (
          <g className="fold-sandbox-diagram-input-label" style={{ fontSize: size }}>
            <text x={yOriginX} y={baseline} className="fold-math-base">
              y
            </text>
            <text x={yOriginX + Y_HAT.hatOffset * size} y={baseline}>
              ˆ
            </text>
          </g>
        );
      })()}
      {model.sizes.map((_, column) => (
        <text
          key={`label-${column}`}
          x={xOf(column)}
          y={labelY}
          textAnchor="middle"
          className="fold-sandbox-diagram-label"
        >
          {column === 0 ? "In" : column === columns - 1 ? "Out" : `L${column}`}
        </text>
      ))}
    </svg>
  );
}

const TOOLTIP_FADE_MS = 160;

const ZERO_PLANE_FADE_MS = 420;

// Press and hold on the sheet: how long before the bird's-eye view, how far
// the pointer may drift first (more is a drag), and how long the turn takes.
const HOLD_MS = 320;
const HOLD_SLOP_PX = 5;
const VIEW_TURN_MS = 520;

// For the height axis's tooltip: how each activation's name is written in
// its label, and what it does to z.
const HEIGHT_LABEL_NAMES = {
  relu: "\\mathrm{ReLU}",
  leaky: "\\mathrm{LeakyReLU}",
  tanh: "\\tanh",
  sigmoid: "\\sigma",
  gelu: "\\mathrm{GELU}",
  silu: "\\mathrm{SiLU}",
};
const HEIGHT_LABEL_EFFECTS = {
  relu: "$z$ with everything below zero flattened",
  leaky: "$z$ with everything below zero made much shallower",
  tanh: "$z$ squeezed between a floor and a ceiling",
  sigmoid: "$z$ squeezed between 0 and 1",
  gelu: "$z$ with everything below zero smoothly flattened",
  silu: "$z$ with everything below zero smoothly flattened",
};

const CROSSFADE_MS = 320;

// Where a screen point falls on a canvas, in the canvas's layout pixels. The
// browser's own offsetX/Y is unreliable under the card's tilt and scaling, so
// undo them here: the canvas is a square, so its on-screen bounding box is
// centered on it, and the only rotation is the card's tilt.
// An element's box in a canvas's layout pixels (from its on-screen corners,
// so it holds under the card's tilt and scaling).
function mapRectOnCanvas(element, canvas) {
  const rect = element.getBoundingClientRect();
  const corners = [
    [rect.left, rect.top],
    [rect.right, rect.top],
    [rect.left, rect.bottom],
    [rect.right, rect.bottom],
  ].map(([x, y]) => toCanvasLayoutPoint(canvas, x, y));
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

function toCanvasLayoutPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const card = canvas.closest(".info-card-shell");
  const matrix = card ? new DOMMatrixReadOnly(getComputedStyle(card).transform) : null;
  const angle = matrix ? Math.atan2(matrix.b, matrix.a) : 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const width = canvas.offsetWidth || 1;
  const height = canvas.offsetHeight || 1;
  const scale = rect.width / (width * Math.abs(cos) + height * Math.abs(sin)) || 1;
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height / 2);
  return [(dx * cos + dy * sin) / scale + width / 2, (-dx * sin + dy * cos) / scale + height / 2];
}

function crossfadeCanvas(canvas, layer) {
  if (!canvas || !layer || !canvas.width || !canvas.height) return;
  layer.width = canvas.width;
  layer.height = canvas.height;
  const ctx = layer.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, layer.width, layer.height);
  ctx.drawImage(canvas, 0, 0);
  layer.style.transition = "none";
  layer.style.opacity = "1";
  layer.getBoundingClientRect();
  layer.style.transition = `opacity ${CROSSFADE_MS}ms ease`;
  layer.style.opacity = "0";
}

// The shared tooltip. It fades in, follows the pointer, and when it's
// dismissed keeps its last content just long enough to fade back out.
// KaTeX may add CSS classes (\htmlClass), which color a formula's weights and
// bias like the words that name them.
const KATEX_OPTIONS = {
  throwOnError: false,
  trust: (context) => context.command === "\\htmlClass",
};

// Tooltip text: "{weight}" and "{bias}" (or plurals) are shown in their
// colors, like the numbers in formulas;
// "{Class 1}" and "{Class 2}" are shown in that class's color,
// so the words match the points they name; $...$ is inline math and $$...$$
// is an equation on its own centered line, both typeset like LaTeX by KaTeX.
function renderTipText(text) {
  return text.split(/(\{Class [12]\}|\{(?:weights?|bias(?:es)?)\}|\$\$[^$]+\$\$|\$[^$]+\$)/).map((part, i) => {
    const termMatch = /^\{((weight)s?|(bias)(?:es)?)\}$/.exec(part);
    if (termMatch) {
      return (
        <span key={i} className={`fold-sandbox-tooltip-term is-${termMatch[2] ? "weight" : "bias"}`}>
          {termMatch[1]}
        </span>
      );
    }
    if (/^\$\$[^$]+\$\$$/.test(part)) {
      const html = katex.renderToString(part.slice(2, -2), { ...KATEX_OPTIONS, displayMode: true });
      return <span key={i} className="fold-sandbox-tooltip-display" dangerouslySetInnerHTML={{ __html: html }} />;
    }
    const classMatch = /^\{Class ([12])\}$/.exec(part);
    if (classMatch) {
      return (
        <span key={i} className={`fold-sandbox-tooltip-class is-class-${classMatch[1]}`}>
          Class {classMatch[1]}
        </span>
      );
    }
    if (/^\$[^$]+\$$/.test(part)) {
      const html = katex.renderToString(part.slice(1, -1), KATEX_OPTIONS);
      return <span key={i} className="fold-sandbox-tooltip-math" dangerouslySetInnerHTML={{ __html: html }} />;
    }
    return part;
  });
}

// A hidden neuron's z written out with its current weights, in TeX, like
// "z = 1.3x_1 - 0.8x_2 + 0.2". Past the first layer its inputs are the
// previous layer's neurons, h_1, h_2, ...
function neuronFormula(model, layerIndex, index) {
  const layer = model.layers[layerIndex];
  const symbol = (i) => (layerIndex === 0 ? `x_{${i + 1}}` : `h_{${i + 1}}`);
  const terms = Array.from({ length: layer.fanIn }, (_, i) => ({
    value: layer.W[index * layer.fanIn + i],
    symbol: symbol(i),
  }));
  terms.push({ value: layer.b[index], symbol: "" });
  // Every term is shown, even one that rounds to 0.0, so the formula always
  // has each weight and the bias the text talks about.
  return terms.reduce((tex, { value, symbol: name }, k) => {
    // Each weight in its line's color (green if it adds, red if it
    // subtracts), and the bias (the term with no input) in orange.
    const kind = name ? (value < 0 ? "tip-weight-negative" : "tip-weight-positive") : "tip-bias";
    const magnitude = `\\htmlClass{${kind}}{${Math.abs(value).toFixed(1)}}`;
    if (k === 0) return `${tex} ${value < 0 ? "-" : ""}${magnitude}${name}`;
    return `${tex} ${value < 0 ? "-" : "+"} ${magnitude}${name}`;
  }, "z =");
}

function Tooltip({ tip, content }) {
  const lastRef = useRef(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [, setRemoved] = useState(0);
  const isShown = Boolean(tip && content);
  if (isShown) lastRef.current = { tip, content };

  useEffect(() => {
    if (isShown) {
      setIsLeaving(false);
      return undefined;
    }
    if (!lastRef.current) return undefined;
    setIsLeaving(true);
    const timer = window.setTimeout(() => {
      lastRef.current = null;
      setRemoved((count) => count + 1);
    }, TOOLTIP_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [isShown]);

  const shown = lastRef.current;
  if (!shown) return null;
  const flipX = shown.tip.x > window.innerWidth - 300;
  const flipY = shown.tip.y > window.innerHeight - 170;
  return createPortal(
    <div
      className={`fold-sandbox-tooltip${flipX ? " is-flipped-x" : ""}${flipY ? " is-flipped-y" : ""}${
        isLeaving && !isShown ? " is-leaving" : ""
      }`}
      style={{ left: shown.tip.x, top: shown.tip.y }}
      role="tooltip"
    >
      {shown.content.title ? (
        <strong className="fold-sandbox-tooltip-title">{shown.content.title}</strong>
      ) : null}
      {/* A blank line in the text ("\n\n") starts a new paragraph, e.g. to
          set what you can do apart from what you're looking at. */}
      {shown.content.body
        .split("\n\n")
        .filter(Boolean)
        .map((paragraph) => (
          <span key={paragraph} className="fold-sandbox-tooltip-paragraph">
            {renderTipText(paragraph)}
          </span>
        ))}
    </div>,
    document.body
  );
}

// `space` is what the network's inputs are: "plane" (two inputs, x₁ and x₂:
// each neuron is a sheet over the grid) or "line" (one input, x₁: each neuron
// is a graph over the number line). Everything else works the same way.
function FoldingSandbox({ space = "plane" }) {
  const isLine = space === "line";
  const datasets = isLine ? LINE_DATASETS : DATASETS;
  const datasetIds = isLine ? LINE_DATASET_IDS : DATASET_IDS;
  const [datasetId, setDatasetId] = useState(isLine ? "middle" : "xor");
  const [activationId, setActivationId] = useState("relu");
  // The line starts with one layer, where each neuron's graph is one bend.
  const [depth, setDepth] = useState(isLine ? 1 : 2);
  const [width, setWidth] = useState(4);
  const [seed, setSeed] = useState(1);
  const [isTraining, setIsTraining] = useState(true);
  const [selected, setSelected] = useState({ layer: 0, index: 0 });
  const [foldT, setFoldT] = useState(1);
  // How solid each level's plane in the 3D view is, by value (0, and 1 or −1
  // where the activation has them): 0 = not shown, 1 = shown.
  const [planes, setPlanes] = useState({ 0: 0, 1: 0, "-1": 0 });
  // Bumped while training so the network map redraws with the new weights.
  const [, setTrainingFrame] = useState(0);
  // Training accuracy: the share of the points (the same ones it trains on)
  // the network currently puts in the right class. Null before it starts.
  const [accuracy, setAccuracy] = useState(null);
  const [tip, setTip] = useState(null);
  // Hidden neurons that are off everywhere in the input space, as a
  // comma-joined key so redraws that find the same ones don't re-render.
  const [offKey, setOffKey] = useState("");
  const offNeurons = useMemo(() => new Set(offKey ? offKey.split(",") : []), [offKey]);

  const planeCanvasRef = useRef(null);
  const surfaceCanvasRef = useRef(null);
  const planeFadeRef = useRef(null);
  const surfaceFadeRef = useRef(null);
  const hasDrawnRef = useRef(false);
  const fieldCanvasRef = useRef(null);
  const viewportRef = useRef(null);
  const sandboxRef = useRef(null);
  // Starts nearly square-on so the sheet lines up with the input space.
  const viewRef = useRef({ yaw: -0.22, elevation: 0.62 });
  const dragRef = useRef(null);
  // Press and hold on the sheet: the pending timer, and (while held) the view
  // to return to on release.
  const holdTimerRef = useRef(0);
  const heldFromRef = useRef(null);
  const viewAnimationRef = useRef(0);
  const foldAnimationRef = useRef(0);
  const planeAnimationsRef = useRef({});
  const lossHistoryRef = useRef([]);
  const tipPointerRef = useRef({ id: null, x: 0, y: 0 });
  const surfaceHitRef = useRef(null);
  const mapRef = useRef(null);
  const tipTimerRef = useRef(0);

  const points = useMemo(
    () => datasets[datasetId].generate(createRng(7 + datasetIds.indexOf(datasetId))),
    [datasetId]
  );

  // Changing anything about the setup starts again from fresh weights.
  const model = useMemo(
    () => createModel({ depth, width, activation: activationId, seed, inputs: isLine ? 1 : 2 }),
    [depth, width, activationId, seed, points]
  );

  const outputLayer = model.layers.length - 1;
  const safeSelected =
    selected.layer <= outputLayer && selected.index < model.layers[selected.layer].fanOut
      ? selected
      : { layer: 0, index: 0 };

  const latestRef = useRef({});
  latestRef.current = { model, points, selected: safeSelected, foldT, planes };

  const drawSurface = useCallback(() => {
    const canvas = surfaceCanvasRef.current;
    if (!canvas) return;
    const latest = latestRef.current;
    if (isLine) {
      surfaceHitRef.current = drawNeuronGraph(canvas, {
        model: latest.model,
        points: latest.points,
        extent: EXTENT,
        selected: latest.selected,
        foldT: latest.foldT,
        // The graph is exactly as wide as the number line beside it.
        plotSize: planeCanvasRef.current ? planeCanvasRef.current.offsetWidth : undefined,
      });
      return;
    }
    surfaceHitRef.current = drawNeuronSurface(canvas, {
      model: latest.model,
      points: latest.points,
      extent: EXTENT,
      selected: latest.selected,
      foldT: latest.foldT,
      yaw: viewRef.current.yaw,
      elevation: viewRef.current.elevation,
      planes: latest.planes,
      // The sheet is drawn exactly as big as the input square beside it.
      unitScale: planeCanvasRef.current ? planeCanvasRef.current.offsetWidth / 2 : undefined,
      // Where the network map sits over this canvas, so labels keep clear of it.
      keepClear: mapRef.current ? mapRectOnCanvas(mapRef.current, canvas) : null,
    });
  }, []);

  const drawPlane = useCallback(() => {
    const canvas = planeCanvasRef.current;
    if (!canvas) return null;
    if (!fieldCanvasRef.current) fieldCanvasRef.current = document.createElement("canvas");
    const latest = latestRef.current;
    const grid = (isLine ? drawNumberLine : drawInputSpace)(canvas, {
      model: latest.model,
      points: latest.points,
      extent: EXTENT,
      selected: latest.selected,
      fieldCanvas: fieldCanvasRef.current,
    });
    setOffKey(findOffNeurons(latest.model, grid).join(","));
    return grid;
  }, []);

  // Picking another neuron, or changing the setup, crossfades both views: the
  // old picture is copied onto a layer on top that fades out while the new
  // one is drawn underneath. (Runs before the redraw effects below.)
  useLayoutEffect(() => {
    if (!hasDrawnRef.current) {
      hasDrawnRef.current = true;
      return;
    }
    crossfadeCanvas(surfaceCanvasRef.current, surfaceFadeRef.current);
    crossfadeCanvas(planeCanvasRef.current, planeFadeRef.current);
  }, [safeSelected.layer, safeSelected.index, model]);

  // Fresh model: reset the history and start training.
  useEffect(() => {
    lossHistoryRef.current = [];
    setAccuracy(null);
    setIsTraining(true);
  }, [model]);

  useEffect(() => {
    if (safeSelected !== selected) setSelected(safeSelected);
  }, [safeSelected, selected]);

  useEffect(() => {
    if (!isTraining) return undefined;
    let frameId = 0;
    let frame = 0;

    const tick = () => {
      const { model: current, points: data } = latestRef.current;
      const loss = trainSteps(current, data, STEPS_PER_FRAME, LEARNING_RATE);
      const history = lossHistoryRef.current;
      if (current.step % 100 === 0) history.push(loss);

      let status = "training";
      if (loss < FIT_LOSS) {
        status = "fit";
      } else if (current.step >= MAX_STEPS) {
        status = "limit";
      } else if (current.step >= 600 && current.step % 100 === 0 && history.length > 4) {
        const earlier = history[history.length - 5];
        if (earlier - loss < 0.002 && loss > 0.05) status = "stuck";
      }

      drawPlane();
      drawSurface();
      frame += 1;

      if (status !== "training") {
        setTrainingFrame((count) => count + 1);
        setAccuracy(getAccuracy(current, data));
        setIsTraining(false);
        return;
      }
      if (frame % MAP_REFRESH_FRAMES === 0) {
        setTrainingFrame((count) => count + 1);
        setAccuracy(getAccuracy(current, data));
      }
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [isTraining, model, drawPlane, drawSurface]);

  // The 3D view's axis labels use KaTeX's fonts, which load on demand: load
  // them, then redraw so the labels never stay in a fallback font.
  useEffect(() => {
    if (typeof document === "undefined" || !document.fonts) return undefined;
    let isCurrent = true;
    Promise.all([
      document.fonts.load("italic 15px KaTeX_Math"),
      document.fonts.load("15px KaTeX_Main"),
    ]).then(() => {
      if (isCurrent) drawSurface();
    });
    return () => {
      isCurrent = false;
    };
  }, [drawSurface]);

  // Redraw for anything that changes the picture while training is stopped.
  useEffect(() => {
    if (isTraining) return;
    drawPlane();
    drawSurface();
  }, [isTraining, safeSelected, foldT, planes, model, points, drawPlane, drawSurface]);

  // The sandbox has one fixed layout (SANDBOX_WIDTH x SANDBOX_HEIGHT) that is
  // scaled as a whole to fit the card, so card and fullscreen show the same
  // arrangement at different sizes. After a size change the canvases redraw
  // to stay sharp at the new scale.
  useEffect(() => {
    const viewport = viewportRef.current;
    const sandbox = sandboxRef.current;
    if (!viewport || !sandbox || typeof ResizeObserver === "undefined") return undefined;
    let frameId = 0;
    const observer = new ResizeObserver(() => {
      const scale = Math.min(
        viewport.clientWidth / SANDBOX_WIDTH,
        viewport.clientHeight / SANDBOX_HEIGHT
      );
      // Set on the viewport so the sandbox and the corner map share it.
      viewport.style.setProperty("--fold-scale", String(Math.max(scale, 0.01)));
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        drawPlane();
        drawSurface();
      });
    });
    observer.observe(viewport);
    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [drawPlane, drawSurface]);

  useEffect(
    () => () => {
      cancelAnimationFrame(foldAnimationRef.current);
      Object.values(planeAnimationsRef.current).forEach(cancelAnimationFrame);
      cancelAnimationFrame(viewAnimationRef.current);
      window.clearTimeout(holdTimerRef.current);
      window.clearTimeout(tipTimerRef.current);
    },
    []
  );

  // Any change of setup retrains from fresh weights on its own. Clicking the
  // option that's already selected reruns the same setup with new weights.
  const rerun = () => setSeed((current) => current + 1);

  const animateFold = () => {
    cancelAnimationFrame(foldAnimationRef.current);
    const from = foldT;
    const to = foldT > 0.5 ? 0 : 1;
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / FOLD_ANIMATION_MS);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
      setFoldT(from + (to - from) * eased);
      if (progress < 1) foldAnimationRef.current = requestAnimationFrame(step);
    };
    foldAnimationRef.current = requestAnimationFrame(step);
  };

  // Double-clicking a level's label in the 3D view (the 0, or a 1 or −1)
  // fades that level's plane in or out.
  const togglePlane = (value) => {
    if (isLine) return;
    const key = String(value);
    cancelAnimationFrame(planeAnimationsRef.current[key]);
    const from = planes[key] ?? 0;
    const to = from > 0.5 ? 0 : 1;
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / ZERO_PLANE_FADE_MS);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
      setPlanes((current) => ({ ...current, [key]: from + (to - from) * eased }));
      if (progress < 1) planeAnimationsRef.current[key] = requestAnimationFrame(step);
    };
    planeAnimationsRef.current[key] = requestAnimationFrame(step);
  };

  // ── Tooltips: one shared tooltip, shown a beat after the pointer settles on
  //    anything with a data-tip, and right away on keyboard focus. ──

  const hideTip = () => {
    window.clearTimeout(tipTimerRef.current);
    tipPointerRef.current.id = null;
    setTip(null);
  };

  // A visible tooltip goes away as soon as anything shifts the layout under it.
  useEffect(() => {
    if (!tip) return undefined;
    const dismiss = () => {
      window.clearTimeout(tipTimerRef.current);
      tipPointerRef.current.id = null;
      setTip(null);
    };
    window.addEventListener("keydown", dismiss);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [tip]);

  const handleTipPointerMove = (event) => {
    if (event.pointerType === "touch") return;
    if (dragRef.current) {
      hideTip();
      return;
    }
    const target = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
    let id = target ? target.getAttribute("data-tip") : null;
    // The 3D view's canvas is larger than the sheet drawn on it; only the sheet
    // itself (and the 0 beside it) shows a tooltip.
    if (id === "surface") {
      const [x, y] = toCanvasLayoutPoint(target, event.clientX, event.clientY);
      const level = surfaceHitRef.current?.levelLabelAt(x, y);
      if (level !== null && level !== undefined) id = `level:${level}`;
      else if (surfaceHitRef.current?.isOverHeightLabel(x, y)) id = "height";
      else if (surfaceHitRef.current?.inputLabelAt(x, y) != null) {
        id = `input:${surfaceHitRef.current.inputLabelAt(x, y)}`;
      }
      else if (!surfaceHitRef.current?.isOverSheet(x, y)) id = null;
    }
    const pointer = tipPointerRef.current;
    pointer.x = event.clientX;
    pointer.y = event.clientY;

    if (id !== pointer.id) {
      window.clearTimeout(tipTimerRef.current);
      pointer.id = id;
      setTip(null);
      if (id) {
        tipTimerRef.current = window.setTimeout(() => {
          setTip({ id, x: pointer.x, y: pointer.y });
        }, TOOLTIP_DELAY_MS);
      }
      return;
    }
    if (id) {
      setTip((visible) => (visible ? { ...visible, x: pointer.x, y: pointer.y } : visible));
    }
  };

  const handleTipFocus = (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
    if (!target || !event.target.matches(":focus-visible")) return;
    const rect = target.getBoundingClientRect();
    window.clearTimeout(tipTimerRef.current);
    tipPointerRef.current.id = target.getAttribute("data-tip");
    setTip({ id: tipPointerRef.current.id, x: rect.left, y: rect.bottom });
  };

  // The 3D view's canvas is larger than the sheet drawn on it. Dragging to
  // turn it (and pressing and holding for the bird's-eye view) works anywhere
  // in the view; double-clicking to fold and the sheet's tooltip only apply on
  // the sheet itself.
  const isOnSheet = (event) => {
    const [x, y] = toCanvasLayoutPoint(event.currentTarget, event.clientX, event.clientY);
    return Boolean(surfaceHitRef.current?.isOverSheet(x, y));
  };
  // The level label (0, 1 or −1) under the pointer, or null.
  const levelAt = (event) => {
    const [x, y] = toCanvasLayoutPoint(event.currentTarget, event.clientX, event.clientY);
    return surfaceHitRef.current?.levelLabelAt(x, y) ?? null;
  };
  const surfaceCursor = (event) => {
    return levelAt(event) !== null ? "pointer" : "grab";
  };

  // Turns the camera smoothly to a view.
  const animateViewTo = (target) => {
    cancelAnimationFrame(viewAnimationRef.current);
    const from = { ...viewRef.current };
    const start = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - start) / VIEW_TURN_MS);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
      viewRef.current = {
        yaw: from.yaw + (target.yaw - from.yaw) * eased,
        elevation: from.elevation + (target.elevation - from.elevation) * eased,
      };
      drawSurface();
      if (progress < 1) viewAnimationRef.current = requestAnimationFrame(step);
    };
    viewAnimationRef.current = requestAnimationFrame(step);
  };

  // Pressing and holding the sheet (without dragging) turns it to a bird's-eye
  // view lined up with the square on the right: looking straight down, x₁ to
  // the right and x₂ up. Letting go turns it back.
  const showBirdsEye = () => {
    holdTimerRef.current = 0;
    heldFromRef.current = { ...viewRef.current };
    const turns = Math.round(viewRef.current.yaw / (2 * Math.PI));
    animateViewTo({ yaw: turns * 2 * Math.PI, elevation: Math.PI / 2 });
  };

  const handleSurfacePointerDown = (event) => {
    hideTip();
    if (isLine) return;
    cancelAnimationFrame(viewAnimationRef.current);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.style.cursor = "grabbing";
    dragRef.current = { x: event.clientX, y: event.clientY, ...viewRef.current };
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(showBirdsEye, HOLD_MS);
  };

  const handleSurfacePointerMove = (event) => {
    if (isLine) return;
    const drag = dragRef.current;
    if (!drag) {
      event.currentTarget.style.cursor = surfaceCursor(event);
      return;
    }
    // While held in the bird's-eye view, the sheet stays put.
    if (heldFromRef.current) return;
    // Moving before the hold kicks in makes it a drag instead.
    if (holdTimerRef.current) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < HOLD_SLOP_PX) return;
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = 0;
    }
    viewRef.current = {
      yaw: drag.yaw + (event.clientX - drag.x) * 0.01,
      elevation: Math.min(1.5, Math.max(0.12, drag.elevation + (event.clientY - drag.y) * 0.008)),
    };
    drawSurface();
  };

  const handleSurfacePointerUp = (event) => {
    if (isLine) return;
    dragRef.current = null;
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = 0;
    if (heldFromRef.current) {
      animateViewTo(heldFromRef.current);
      heldFromRef.current = null;
    }
    event.currentTarget.style.cursor = surfaceCursor(event);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const isOutputSelected = safeSelected.layer === outputLayer;
  const activation = ACTIVATIONS[activationId];
  const neuronLabel = getNeuronLabel(safeSelected, outputLayer);
  // Only a hidden neuron with an activation has a fold to show.
  const canFold = !isOutputSelected && !activation.isLinear;
  const isSelectedOff = offNeurons.has(`${safeSelected.layer}:${safeSelected.index}`);

  // The graph's tooltip in the one-input sandbox: what you're looking at, what
  // the activation does to it, and what you can do.
  const lineGraphTip = () => {
    const graph =
      "Each spot on this graph lines up with a spot on the number line on the right, and its height is this neuron's value there.";
    let body;
    if (isOutputSelected) {
      body =
        "This graph is the network's final answer. Where it's above zero, the network says {Class 1}, and where it's below zero, it says {Class 2}. The dark lines mark where the answer switches.";
    } else if (activation.isLinear) {
      body = `${graph} Without an activation function, nothing bends the line, so it stays straight. A straight line can only cross zero once, so the network can only split the number line in one place.`;
    } else if (!surfaceHitRef.current?.hasCrease && !isSelectedOff) {
      // Its bend is off past the end of the number line.
      body = `${graph} This neuron's line stays ${
        surfaceHitRef.current?.side < 0 ? "below" : "above"
      } zero all along the number line, so the place where ${activation.label} bends it is out past the end.`;
    } else if (isSelectedOff) {
      body = `${graph} Everything feeding into this neuron adds up to a negative number everywhere on the number line, so ${
        activationId === "leaky"
          ? "Leaky ReLU makes the whole line much shallower"
          : "ReLU flattens the whole line"
      }. That means there's no bend here.`;
    } else if (activationId === "relu") {
      body = `${graph} ReLU flattens everything below zero, so the line bends where it crosses zero, at the cyan line.`;
    } else if (activationId === "leaky") {
      body = `${graph} Leaky ReLU makes everything below zero much shallower, so the line bends where it crosses zero, at the cyan line.`;
    } else if (activationId === "gelu" || activationId === "silu") {
      body = `${graph} ${activation.label} smoothly flattens everything below zero, so the line curves around the cyan line instead of bending sharply.`;
    } else {
      body = `${graph} ${activation.label} squeezes the line between a floor and a ceiling, so it curves smoothly around the cyan line instead of bending sharply.`;
    }
    const gesture = canFold ? `\n\nYou can double-click to ${foldT > 0.5 ? "unfold" : "fold"} it.` : "";
    return `${body}${gesture}`;
  };

  // What the two views are called: the neuron's view and the input space.
  const view = isLine ? "graph" : "sheet";
  const inputSpace = isLine ? "number line" : "grid";
  const everywhere = isLine ? "everywhere on the number line" : "at every spot on the grid";
  const datasetTips = isLine ? LINE_DATASET_TIPS : DATASET_TIPS;
  const activationTips = isLine ? LINE_ACTIVATION_TIPS : ACTIVATION_TIPS;

  const getTipContent = (id) => {
    const [kind, first, second] = id.split(":");
    switch (kind) {
      case "surface": {
        if (isLine) return { title: neuronLabel, body: lineGraphTip() };
        const sheet =
          "Each spot on this sheet matches a spot on the grid on the right, and its height is this neuron's value there.";
        let body;
        if (isOutputSelected) {
          body =
            "This sheet is the network's final answer. Where it's above zero, the network says {Class 1}, and where it's below zero, it says {Class 2}. The dark line is where the answer switches.";
        } else if (activation.isLinear) {
          body = `${sheet} Without an activation function, there's no crease along the sheet, so there's no way to separate points. Thus, our final sheet will also be flat.`;
        } else if (!surfaceHitRef.current?.hasCrease && !isSelectedOff) {
          // Its crease is off past the edge of the grid.
          body = `${sheet} This neuron's sheet stays ${
            surfaceHitRef.current?.side < 0 ? "below" : "above"
          } zero over the whole grid, so the place where ${activation.label} folds it is out past the edge.`;
        } else if (isSelectedOff) {
          body = `${sheet} Everything feeding into this neuron adds up to a negative number at every spot on the grid, so ${
            activationId === "leaky"
              ? "Leaky ReLU makes the whole sheet much shallower"
              : "ReLU flattens the whole sheet"
          }. That means there's nothing to fold here.`;
        } else if (activationId === "relu") {
          body = `${sheet} ReLU flattens everything below zero, so the sheet folds along the cyan line.`;
        } else if (activationId === "leaky") {
          body = `${sheet} Leaky ReLU makes everything below zero much shallower, so the sheet bends along the cyan line.`;
        } else if (activationId === "gelu" || activationId === "silu") {
          body = `${sheet} ${activation.label} smoothly flattens everything below zero, so the sheet bends around the cyan line with a rounded fold instead of a sharp crease.`;
        } else {
          body = `${sheet} ${activation.label} squeezes the sheet between a floor and a ceiling, so instead of a sharp fold, it bends smoothly around the cyan line.`;
        }
        const gestures = canFold
          ? `\n\nYou can double-click to ${foldT > 0.5 ? "unfold" : "fold"} it, drag to turn it around, or press and hold to see it from above, lined up with the grid.`
          : "\n\nYou can drag to turn it around, or press and hold to see it from above, lined up with the grid.";
        return { title: neuronLabel, body: `${body}${gestures}` };
      }
      case "height": {
        if (isOutputSelected) {
          return {
            title: "Height",
            body: "The height is $z$, the output neuron's score at each spot. Where it's above zero, $\\hat{y} = \\sigma(z)$ is over one half, so the network says {Class 1}. Where it's below zero, it says {Class 2}.",
          };
        }
        const layer = model.layers[safeSelected.layer];
        const formula = neuronFormula(model, safeSelected.layer, safeSelected.index);
        // The equation gets its own centered line, like a displayed equation in
        // LaTeX, with its punctuation inside.
        const z =
          safeSelected.layer === 0
            ? `$z$ is everything feeding into this neuron, added up. For this neuron, that's $$${formula}.$$`
            : `$z$ is everything feeding into this neuron, added up. For this neuron, that's $$${formula},$$ where $h_1$ to $h_{${layer.fanIn}}$ are what Layer ${safeSelected.layer}'s neurons pass on.`;
        if (activation.isLinear) {
          return {
            title: "Height",
            body: `${z}\n\nWithout an activation function, nothing changes $z$, so what you see on the ${view} is $z$ itself.`,
          };
        }
        const name = HEIGHT_LABEL_NAMES[activationId];
        return {
          title: "Height",
          // Says what the sheet is showing right now: folded, the activation's
          // output; unfolded, z itself.
          body:
            foldT > 0.5
              ? `${z}\n\nWhat you see on the ${view} is $${name}(z)$, which is ${HEIGHT_LABEL_EFFECTS[activationId]}.`
              : `${z}\n\nWhat you see on the ${view} is $z$ itself, before ${activation.label}.`,
        };
      }
      case "level": {
        const value = Number(first);
        const action = (planes[first] ?? 0) > 0.5 ? "hide" : "show";
        if (value === 0) {
          const toggle = isLine
            ? ""
            : `\n\nYou can double-click the 0 to ${action} the zero level as a flat plane.`;
          return {
            title: "Zero",
            body: `This is the zero level. Wherever the ${view} is above it, the value is positive, and wherever it's below, the value is negative.${toggle}`,
          };
        }
        const label = value < 0 ? "−1" : "1";
        const range = activationId === "tanh" ? "between −1 and 1" : "between 0 and 1";
        const limit =
          value < 0
            ? `${activation.label} never goes below it`
            : `${activation.label} never goes past it`;
        return {
          title: value < 0 ? "Minus one" : "One",
          body: `This is where the height is ${label}. ${limit}, so the whole folded ${view} stays ${range}.${
            isLine ? "" : `\n\nYou can double-click the ${label} to ${action} this level as a flat plane.`
          }`,
        };
      }
      case "input-space": {
        if (isLine) {
          const cuts = activation.isLinear
            ? "The dark line is where the network switches from {Class 1} to {Class 2}. Without an activation function, it can only switch once."
            : `The dark lines are where the network switches between {Class 1} and {Class 2}. The thin dashed lines are where its neurons bend${
                isOutputSelected ? "." : ", and the cyan one belongs to the neuron you picked."
              }`;
          return {
            body: `Each dot is a point, placed by its one input number. The network shades every spot on the line by the class it would guess there, so you can see its answer everywhere, not just at the dots.\n\n${cuts}`,
          };
        }
        const lines = activation.isLinear
          ? "The dark line is where the network switches from {Class 1} to {Class 2}. Without an activation function, it can only ever be a straight line."
          : `The dark line is where the network switches from {Class 1} to {Class 2}. The thin dashed lines are the creases its folds leave behind${
              isOutputSelected ? "." : ", and the cyan one belongs to the neuron you picked."
            }`;
        return {
          body: `Each dot is a point, placed by its two input numbers. The network shades every spot by the class it would guess there, so you can see its answer everywhere, not just at the dots.\n\n${lines}`,
        };
      }
      case "data":
        return {
          title: datasets[first].label,
          body: `${datasetTips[first]}${first === datasetId ? RERUN_TIP : ""}`,
        };
      case "activation":
        return {
          title: ACTIVATIONS[first].label,
          body: `${activationTips[first]}${first === activationId ? RERUN_TIP : ""}`,
        };
      case "layers":
        return {
          title: "Layers",
          body: isLine
            ? "How many layers of neurons sit between the input and the answer. Each layer bends what the layer before it already bent, so more layers can make more complicated shapes."
            : "How many layers of neurons sit between the input and the answer. Each layer folds what the layer before it already folded, so more layers can make more complicated shapes.",
        };
      case "neurons":
        return {
          title: "Neurons",
          body: isLine
            ? "How many neurons each layer has. Each neuron adds one more bend, so more neurons give the network more ways to bend its answer."
            : "How many neurons each layer has. Each neuron adds one more crease, so more neurons give the network more ways to fold.",
        };
      case "accuracy":
        return {
          title: "Training accuracy",
          body: "This is how many of the points the network currently puts in the right class. They're the same points it's learning from, so this is its training accuracy. It climbs as the network trains.",
        };
      case "map":
        return {
          title: "Network",
          body: `Each line is a {weight}. Green ones add to the next neuron and red ones subtract from it, and darker, thicker lines count for more.${
            offNeurons.size > 0
              ? ` Faded neurons add up to a negative number ${everywhere}, so they're turned off and pass nothing on.`
              : ""
          }\n\nYou can click a neuron to see its ${view} on the left.`,
        };
      // The map's input squares and both views' x₁ and x₂ labels.
      case "input": {
        if (isLine) {
          return {
            title: "Input x₁",
            body: "$x_1$ is your input neuron's value. Here, each point's input is where it sits on the number line, so $x_1$ is how far left or right the point is.",
          };
        }
        const n = first === "0" ? 1 : 2;
        return {
          title: `Input x${n === 1 ? "₁" : "₂"}`,
          body: `$x_${n}$ is your ${n === 1 ? "first" : "second"} input neuron's value. Here, we use each point's coordinates as its inputs, so $x_${n}$ is how far ${
            n === 1 ? "left or right" : "up or down"
          } the point sits on the grid.`,
        };
      }
      case "node": {
        const layer = Number(first);
        const index = Number(second);
        const isPicked = safeSelected.layer === layer && safeSelected.index === index;
        const offNote = offNeurons.has(`${layer}:${index}`)
          ? `\n\nEverything feeding into this neuron adds up to a negative number ${everywhere}. ${
              activationId === "leaky"
                ? "Leaky ReLU shrinks negative numbers to a tenth, so it's almost off everywhere. That means it has no crease and passes on only a little."
                : "ReLU turns negative numbers into zero, so it's off everywhere. That means it has no crease, passes nothing on, and gets nothing to learn from, so it stays off."
            }`
          : "";
        const sum = neuronFormula(model, layer, index).replace(/^z = /, "");
        const fanIn = model.layers[layer].fanIn;
        const action = isPicked
          ? `Its ${view} is the one on the left.`
          : `You can click it to see its ${view} on the left.`;
        if (layer === outputLayer) {
          const instead = activation.isLinear ? "It then" : `Instead of ${activation.label}, it then`;
          return {
            title: "Output",
            body: `The output neuron adds up what the last layer passes on, each times its {weight}, plus a {bias}, the same way the other neurons do. For this network, that's $$z = ${sum},$$ where $h_1$ to $h_{${fanIn}}$ are what Layer ${layer}'s neurons pass on.\n\n${instead} uses sigmoid to squeeze $z$ between 0 and 1: $$\\hat{y} = \\sigma(z) = \\frac{1}{1 + e^{-z}}.$$ That's how likely the network thinks the point is {Class 1}. Sigmoid fits because there are two classes. With more, networks use softmax instead, which turns one score per class into chances that add up to 1.\n\n${action}`,
          };
        }
        const inputs =
          layer === 0 ? "" : ` Here, $h_1$ to $h_{${fanIn}}$ are what Layer ${layer}'s neurons pass on.`;
        const formula = activation.isLinear
          ? `$$${sum}.$$`
          : `$$${HEIGHT_LABEL_NAMES[activationId]}(${sum}).$$`;
        const what = activation.isLinear
          ? "This neuron adds up everything feeding into it, each times its {weight}, plus a {bias}. Here's what that looks like:"
          : `This neuron adds up everything feeding into it, each times its {weight}, plus a {bias}, and then passes the total through ${activation.label}. Here's what that looks like:`;
        return {
          title: getNeuronLabel({ layer, index }, outputLayer),
          body: `${what} ${formula}${inputs}${offNote}\n\n${action}`,
        };
      }
      default:
        return null;
    }
  };

  // Layout (see README.md): the network map top left (the rope hangs top
  // right), the cause (one neuron's fold) left of its effect (the input
  // space), and every control in one centered bar along the bottom.
  return (
    <div
      className="fold-sandbox-viewport"
      ref={viewportRef}
      role="group"
      aria-label={isLine ? "Folding line sandbox" : "Folding space sandbox"}
      onPointerMove={handleTipPointerMove}
      onPointerLeave={hideTip}
      onPointerDown={hideTip}
      onFocus={handleTipFocus}
      onBlur={hideTip}
    >
      {/* Sits in the card's top-left corner, the same distance from the top
          and left edges, outside the centered sandbox layout. */}
      <div ref={mapRef} className="fold-sandbox-map">
        <NetworkDiagram
          model={model}
          selected={safeSelected}
          offNeurons={offNeurons}
          onSelect={setSelected}
        />
      </div>
    <div ref={sandboxRef} className="fold-sandbox">
      <div className={`fold-sandbox-stage${isLine ? " is-line" : ""}`}>
        <figure className="fold-sandbox-panel is-surface">
          <div className="fold-sandbox-canvas-shell is-surface">
            <canvas
              ref={surfaceCanvasRef}
              className={`fold-sandbox-canvas${isLine ? "" : " is-draggable"}`}
              role="img"
              aria-label={isLine ? `Graph of ${neuronLabel}` : `3D view of ${neuronLabel}`}
              data-tip="surface"
              tabIndex={canFold ? 0 : undefined}
              onPointerDown={handleSurfacePointerDown}
              onPointerMove={handleSurfacePointerMove}
              onPointerUp={handleSurfacePointerUp}
              onPointerCancel={handleSurfacePointerUp}
              onContextMenu={(event) => event.preventDefault()}
              onMouseDown={(event) => {
                // Keep a double-click on the sheet or a level label from also
                // toggling fullscreen.
                if (event.detail >= 2 && (isOnSheet(event) || levelAt(event) !== null)) {
                  event.stopPropagation();
                }
              }}
              onDoubleClick={(event) => {
                const level = levelAt(event);
                if (level !== null) {
                  event.stopPropagation();
                  togglePlane(level);
                  return;
                }
                if (!isOnSheet(event)) return;
                event.stopPropagation();
                if (canFold) animateFold();
              }}
              onKeyDown={(event) => {
                if (canFold && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                  animateFold();
                }
              }}
            />
            <canvas ref={surfaceFadeRef} className="fold-sandbox-canvas is-fade-layer" aria-hidden="true" />
          </div>
        </figure>

        <figure className="fold-sandbox-panel">
          <div className={`fold-sandbox-canvas-shell${isLine ? " is-line" : ""}`}>
            <canvas
              ref={planeCanvasRef}
              className="fold-sandbox-canvas"
              role="img"
              aria-label={
                isLine
                  ? "Number line with the network's bends, where its answer switches, and the data points"
                  : "Input space with the network's creases, decision boundary, and data points"
              }
              data-tip="input-space"
            />
            <canvas ref={planeFadeRef} className="fold-sandbox-canvas is-fade-layer" aria-hidden="true" />
            {/* Axis labels, each with an arrow pointing the way it grows. */}
            <AccuracyReadout value={accuracy} />
            <span className="fold-sandbox-axis is-x1" aria-hidden="true" data-tip="input:0">
              <MathLabel base="x" sub="1" />
              <svg viewBox="0 0 28 10">
                <path d="M1 5 H26 M21.5 1.5 L26 5 L21.5 8.5" />
              </svg>
            </span>
            {isLine ? null : (
              <span className="fold-sandbox-axis is-x2" aria-hidden="true" data-tip="input:1">
                <svg viewBox="0 0 10 28">
                  <path d="M5 27 V2 M1.5 6.5 L5 2 L8.5 6.5" />
                </svg>
                <MathLabel base="x" sub="2" />
              </span>
            )}
          </div>
        </figure>
      </div>

      {/* Two groups: one row with dividers on wide cards, two centered rows
          (each keeping its dividers) on narrower ones. */}
      <div className="fold-sandbox-controls">
        <div className="fold-sandbox-control-group">
          <ChoiceGroup
            label="Data"
            tipPrefix="data"
            value={datasetId}
            onChange={setDatasetId}
            onReselect={rerun}
            options={datasetIds.map((id) => ({ id, label: datasets[id].label }))}
          />
          <span className="fold-sandbox-divider" aria-hidden="true" />
          <ChoiceGroup
            label="Activation"
            tipPrefix="activation"
            value={activationId}
            onChange={setActivationId}
            onReselect={rerun}
            options={ACTIVATION_IDS.map((id) => ({
              id,
              label: ACTIVATION_SHORT_LABELS[id] ?? ACTIVATIONS[id].label,
            }))}
          />
        </div>
        <span className="fold-sandbox-divider is-between-groups" aria-hidden="true" />
        <div className="fold-sandbox-control-group">
          <Stepper label="Layers" tip="layers" value={depth} min={1} max={4} onChange={setDepth} />
          <span className="fold-sandbox-divider" aria-hidden="true" />
          <Stepper label="Neurons" tip="neurons" value={width} min={2} max={8} onChange={setWidth} />
        </div>
      </div>

      <Tooltip tip={tip} content={tip ? getTipContent(tip.id) : null} />
    </div>
    </div>
  );
}

// Hands-On 1: the same sandbox with one input, so each neuron is a line
// that its activation bends, over a number line.
export function FoldingLineSandbox() {
  return <FoldingSandbox space="line" />;
}

export default FoldingSandbox;
