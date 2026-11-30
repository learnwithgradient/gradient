"use client";

// Reading: SwiGLU, the activation inside today's language models. Written for
// this lesson, since what's out there assumes a lot more than a beginner has.
// It picks up from the hands-ons (SiLU, slopes, the folding sheets) and walks
// through what SwiGLU does, the math with two worked examples, why it helps,
// and where it's used.

import katex from "katex";
import React, { useEffect, useRef, useState } from "react";
import { Tooltip, renderTipText, toCanvasLayoutPoint, useSandboxTooltip } from "../sandboxes/sandboxUI";

const KATEX_OPTIONS = { throwOnError: false, trust: (context) => context.command === "\\htmlClass" };

function Tex({ tex }) {
  return <span dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, KATEX_OPTIONS) }} />;
}

// A paragraph in the tooltips' markup: $…$ and $$…$$ for math, and
// {weights} and {bias} in their colors.
function P({ children }) {
  return <p>{renderTipText(children)}</p>;
}

const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const silu = (z) => z * sigmoid(z);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// A number in TeX, green if positive and red if negative.
function signed(value) {
  const text = `${value < -0.005 ? "-" : ""}${Math.abs(value).toFixed(2)}`;
  if (value > 0.005) return `\\htmlClass{reading-positive}{${text}}`;
  if (value < -0.005) return `\\htmlClass{reading-negative}{${text}}`;
  return text;
}

// ── Text centered by its ink ──
// Each label in the figures is measured in its own font once the fonts have
// loaded and placed so its ink, not its text box, sits on its point. Math is
// set in KaTeX's fonts like the formulas (an italic x with a smaller upright
// subscript, upright digits); words are in the site's font. It fades in once
// placed.

const SUB_SCALE = 0.7; // LaTeX's script size
const SUB_DROP = 0.15; // how far a subscript sits below the baseline, in em
let measureContext = null;

function runFont(run, size, bodyFamily) {
  const px = size * (run.sub ? SUB_SCALE : 1);
  if (run.body) return `${run.weight ?? 400} ${px}px ${bodyFamily}`;
  return run.italic ? `italic ${px}px KaTeX_Math, serif` : `${px}px KaTeX_Main, serif`;
}

function InkText({ x, y, runs, size = 14, className }) {
  const [layout, setLayout] = useState(null);
  const key = `${size}:${JSON.stringify(runs)}`;
  useEffect(() => {
    let isLive = true;
    const bodyFamily = getComputedStyle(document.documentElement).getPropertyValue("--font-body").trim() || "sans-serif";
    const fonts = runs.map((run) => runFont(run, size, bodyFamily));
    Promise.all(fonts.map((font) => document.fonts.load(font).catch(() => null))).then(() => {
      if (!isLive) return;
      measureContext ??= document.createElement("canvas").getContext("2d");
      let advance = 0;
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      const placed = runs.map((run, k) => {
        measureContext.font = fonts[k];
        const m = measureContext.measureText(run.text);
        const dy = run.sub ? SUB_DROP * size : 0;
        left = Math.min(left, advance - m.actualBoundingBoxLeft);
        right = Math.max(right, advance + m.actualBoundingBoxRight);
        top = Math.min(top, dy - m.actualBoundingBoxAscent);
        bottom = Math.max(bottom, dy + m.actualBoundingBoxDescent);
        const at = advance;
        advance += m.width;
        return { at, dy, font: fonts[k] };
      });
      setLayout({ x: -(left + right) / 2, y: -(top + bottom) / 2, placed });
    });
    return () => {
      isLive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <g className={`reading-ink${layout ? " is-placed" : ""}${className ? ` ${className}` : ""}`}>
      {layout
        ? runs.map((run, k) => (
            <text key={k} x={x + layout.x + layout.placed[k].at} y={y + layout.y + layout.placed[k].dy} style={{ font: layout.placed[k].font }}>
              {run.text}
            </text>
          ))
        : null}
    </g>
  );
}

const number = (text) => [{ text }];
const word = (text) => [{ text, body: true }];

// A line from one shape's edge to another's: from a point (or a circle's
// edge, given its radius) toward the other, stopping at its edge.
function link(from, to, fromRadius = 0, toRadius = 0) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  return {
    x1: from.x + (dx / d) * fromRadius,
    y1: from.y + (dy / d) * fromRadius,
    x2: to.x - (dx / d) * toRadius,
    y2: to.y - (dy / d) * toRadius,
  };
}

// A multiplication: a × drawn at a node's center, so its ink sits exactly
// in the middle (a typeset × sits a little off its box).
function Times({ x, y, half = 4.5 }) {
  return (
    <path
      d={`M${x - half} ${y - half} L${x + half} ${y + half} M${x + half} ${y - half} L${x - half} ${y + half}`}
      className="reading-times"
    />
  );
}

// ── The worked examples, start to finish ──
// An example flowing through: the inputs in their squares, each neuron's sum
// in its circle, the gate's sum through SiLU, and the two multiplied into
// the output. The lines from the inputs are their weights, green adding and
// red subtracting, thicker the bigger. The numbers are worked out from the
// inputs with the examples' weights and biases, so they always match the
// math. When it comes into view it plays out in order, the way the numbers
// travel, and a click plays it again.

const WIRE = { width: 436, height: 180 };
const SQUARE_HALF = 15;
const NEURON_R = 19;
const INPUT_NODES = [
  { x: 44, y: 50, sub: "1" },
  { x: 44, y: 130, sub: "2" },
];
const GATE = { x: 150, y: 50, weights: [1, 1], bias: -1 };
const VALUE = { x: 150, y: 130, weights: [2, -1], bias: 0 };
const SILU_BOX = { x: 250, y: 50, width: 58, height: 30 };
const TIMES = { x: 330, y: 90, r: 14 };
const OUTPUT = { x: 403, y: 90, r: 23 };

// When each step shows, in ms after it starts playing.
const STEP_MS = { inputs: 0, weights: 250, sums: 700, toSilu: 950, silu: 1250, toTimes: 1450, toOutput: 1900, output: 2200 };
const REPLAY_GAP_MS = 320;

// A number the way the examples write it: whole numbers plain, small ones to
// three places, others to two, with a true minus sign.
function written(value) {
  const rounded = Math.round(value * 100) / 100;
  let text;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-9) text = String(Math.abs(Math.round(rounded)));
  else if (Math.abs(value) < 0.1) text = Math.abs(value).toFixed(3);
  else text = Math.abs(rounded).toFixed(2);
  return value < 0 && text !== "0" ? `−${text}` : text;
}

const sumOf = (neuron, inputs) => neuron.weights.reduce((total, w, i) => total + w * inputs[i], neuron.bias);

// The same numbers in TeX: a plain minus, and a negative factor in brackets.
const tex = (value) => written(value).replace("−", "-");
const factor = (value) => (value < 0 ? `(${tex(value)})` : tex(value));
const weightTex = (w) => `\\htmlClass{${w < 0 ? "tip-weight-negative" : "tip-weight-positive"}}{${Math.abs(w).toFixed(1)}}`;
const biasTex = (b) => `\\htmlClass{tip-bias}{${Math.abs(b).toFixed(1)}}`;
// A weight on its own, with its sign.
const signedWeightTex = (w) => (w < 0 ? `\\htmlClass{tip-weight-negative}{-${Math.abs(w).toFixed(1)}}` : weightTex(w));

// A neuron's sum written out with the example's inputs, like
// "1.0 × 2 + 1.0 × 1 − 1.0 = 2".
function sumTex(neuron, inputs) {
  const terms = neuron.weights.map((w, i) => `${i === 0 ? (w < 0 ? "-" : "") : w < 0 ? " - " : " + "}${weightTex(w)} \\times ${factor(inputs[i])}`);
  return `${terms.join("")} ${neuron.bias < 0 ? "-" : "+"} ${biasTex(neuron.bias)} = ${tex(sumOf(neuron, inputs))}`;
}

// What the gate does to the value, in words.
function gateMeaning(open) {
  if (open > 1) return "That's more than 1, so the gate turns the value up.";
  if (open > 0.5) return "That lets most of the value through.";
  if (open > 0.1) return "That lets only part of the value through.";
  if (open >= 0) return "That's close to 0, so the gate is nearly shut.";
  return "That's close to 0, so the gate is nearly shut, and since it's a little below 0, what gets through comes out flipped.";
}

function ExampleFigure({ inputs, name, children }) {
  const gate = sumOf(GATE, inputs);
  const value = sumOf(VALUE, inputs);
  const open = silu(gate);
  const out = open * value;
  const [isPlayed, setIsPlayed] = useState(false);
  const svgRef = useRef(null);
  const replayRef = useRef(0);
  const { tip, tipHandlers } = useSandboxTooltip();

  // Plays the first time it's mostly in view.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsPlayed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(svg);
    return () => {
      observer.disconnect();
      window.clearTimeout(replayRef.current);
    };
  }, []);

  // Fades everything back out, then plays it again.
  const replay = () => {
    window.clearTimeout(replayRef.current);
    setIsPlayed(false);
    replayRef.current = window.setTimeout(() => setIsPlayed(true), REPLAY_GAP_MS);
  };

  // How each number came to be, shown on hover.
  const neuronName = { gate: "gate", value: "value" };
  const getTipContent = (id) => {
    const [kind, which, index] = id.split(":");
    switch (kind) {
      case "input": {
        const i = Number(which);
        return {
          title: `Input ${i + 1}`,
          body: `This is the ${i === 0 ? "first" : "second"} input, $x_${i + 1} = ${tex(inputs[i])}$. It goes into both neurons, each through its own {weight}.`,
        };
      }
      case "weight": {
        const neuron = which === "gate" ? GATE : VALUE;
        const i = Number(index);
        const w = neuron.weights[i];
        return {
          title: "Weight",
          body: `This line carries $x_${i + 1} = ${tex(inputs[i])}$ into the ${neuronName[which]}, times its {weight} of $${signedWeightTex(w)}$. Here that's$$${w < 0 ? `(${signedWeightTex(w)})` : signedWeightTex(w)} \\times ${factor(inputs[i])} = ${tex(w * inputs[i])},$$which goes into the ${neuronName[which]}'s sum.`,
        };
      }
      case "gate":
        return {
          title: "Gate",
          body: `The gate adds up the inputs, each times its {weight}, plus its {bias}. Here's what that looks like:$$z_{\\text{gate}} = ${sumTex(GATE, inputs)}.$$`,
        };
      case "value":
        return {
          title: "Value",
          body: `The value adds up the same inputs with its own {weights} and {bias}. Here's what that looks like:$$z_{\\text{value}} = ${sumTex(VALUE, inputs)}.$$`,
        };
      case "silu":
        return {
          title: "SiLU",
          body: `SiLU multiplies the gate's sum by sigmoid of it, so here it works out to$$\\text{SiLU}(${tex(gate)}) = ${tex(gate)} \\times \\sigma(${tex(gate)}) = ${tex(gate)} \\times ${tex(sigmoid(gate))} = ${tex(open)}.$$${gateMeaning(open)}`,
        };
      case "times":
        return {
          title: "Multiply",
          body: "Here the two meet. What comes out of SiLU, from above, is multiplied by the value, from below.",
        };
      case "output":
        return {
          title: "Output",
          body: `This is what SwiGLU passes on, SiLU of the gate times the value:$$${tex(open)} \\times ${factor(value)} = ${tex(out)}.$$`,
        };
      default:
        return null;
    }
  };

  const played = isPlayed ? " is-played" : "";
  const step = (ms) => ({ "--step-delay": `${ms}ms` });
  const drawn = (key, ms, props, className = "reading-edge", style = {}) => (
    <line key={key} {...props} pathLength={1} className={`${className} reading-draw${played}`} style={{ ...style, ...step(ms) }} />
  );
  const shown = (ms, node) => (
    <g className={`reading-step${played}`} style={step(ms)}>
      {node}
    </g>
  );
  const boxLeft = { x: SILU_BOX.x - SILU_BOX.width / 2, y: SILU_BOX.y };
  const boxRight = { x: SILU_BOX.x + SILU_BOX.width / 2, y: SILU_BOX.y };
  const weightLinks = [GATE, VALUE].flatMap((neuron) =>
    INPUT_NODES.map((input, i) => ({
      key: `${neuron === GATE ? "gate" : "value"}:${i}`,
      weight: neuron.weights[i],
      line: link({ x: input.x + SQUARE_HALF, y: input.y }, neuron, 0, NEURON_R),
    })),
  );

  return (
    <figure className="reading-figure">
      <svg
        ref={svgRef}
        className="reading-wiring"
        width={WIRE.width}
        height={WIRE.height}
        viewBox={`0 0 ${WIRE.width} ${WIRE.height}`}
        role="img"
        aria-label={`${name} flowing through SwiGLU: inputs ${written(inputs[0])} and ${written(inputs[1])}, the gate's sum ${written(gate)} and the value's sum ${written(value)}, SiLU of the gate ${written(open)}, and the output ${written(out)}`}
        data-fullscreen-ignore=""
        onClick={replay}
        {...tipHandlers}
      >
        {weightLinks.map(({ key, weight, line }) =>
          drawn(key, STEP_MS.weights, line, `reading-weight ${weight < 0 ? "is-negative" : "is-positive"}`, {
            strokeWidth: 1.2 + 0.8 * Math.abs(weight),
          }),
        )}
        {drawn("to-silu", STEP_MS.toSilu, link(GATE, boxLeft, NEURON_R, 0))}
        {drawn("silu-times", STEP_MS.toTimes, link(boxRight, TIMES, 0, TIMES.r))}
        {drawn("value-times", STEP_MS.toTimes, link(VALUE, TIMES, NEURON_R, TIMES.r))}
        {drawn("to-output", STEP_MS.toOutput, link(TIMES, OUTPUT, TIMES.r, OUTPUT.r))}
        {/* Wider, unseen lines over the weights, so they're easy to hover. */}
        {weightLinks.map(({ key, line }) => (
          <line key={`hit-${key}`} {...line} className="reading-hit" data-tip={`weight:${key}`} />
        ))}

        {INPUT_NODES.map((input, i) => (
          <g key={input.sub} data-tip={`input:${i}`}>
            <rect
              x={input.x - SQUARE_HALF}
              y={input.y - SQUARE_HALF}
              width={SQUARE_HALF * 2}
              height={SQUARE_HALF * 2}
              className="reading-node"
            />
            {shown(
              STEP_MS.inputs,
              <InkText x={input.x} y={input.y} runs={number(written(inputs[i]))} className="reading-ink-number" />,
            )}
            <InkText
              x={input.x - SQUARE_HALF - 14}
              y={input.y}
              runs={[{ text: "x", italic: true }, { text: input.sub, sub: true }]}
              size={15}
              className="reading-ink-label"
            />
          </g>
        ))}

        <g data-tip="gate">
          <circle cx={GATE.x} cy={GATE.y} r={NEURON_R} className="reading-node" />
          {shown(STEP_MS.sums, <InkText x={GATE.x} y={GATE.y} runs={number(written(gate))} className="reading-ink-number" />)}
          <InkText x={GATE.x} y={GATE.y - NEURON_R - 10} runs={word("gate")} size={12} className="reading-ink-label" />
        </g>

        <g data-tip="value">
          <circle cx={VALUE.x} cy={VALUE.y} r={NEURON_R} className="reading-node" />
          {shown(STEP_MS.sums, <InkText x={VALUE.x} y={VALUE.y} runs={number(written(value))} className="reading-ink-number" />)}
          <InkText x={VALUE.x} y={VALUE.y + NEURON_R + 10} runs={word("value")} size={12} className="reading-ink-label" />
        </g>

        <g data-tip="silu">
          <rect
            x={SILU_BOX.x - SILU_BOX.width / 2}
            y={SILU_BOX.y - SILU_BOX.height / 2}
            width={SILU_BOX.width}
            height={SILU_BOX.height}
            rx={6}
            className="reading-node"
          />
          {shown(STEP_MS.silu, <InkText x={SILU_BOX.x} y={SILU_BOX.y} runs={number(written(open))} className="reading-ink-number" />)}
          <InkText
            x={SILU_BOX.x}
            y={SILU_BOX.y - SILU_BOX.height / 2 - 10}
            runs={word("SiLU")}
            size={12}
            className="reading-ink-label"
          />
        </g>

        <g data-tip="times">
          <circle cx={TIMES.x} cy={TIMES.y} r={TIMES.r} className="reading-node" />
          <Times x={TIMES.x} y={TIMES.y} />
        </g>

        <g data-tip="output">
          <circle cx={OUTPUT.x} cy={OUTPUT.y} r={OUTPUT.r} className="reading-node" />
          {shown(STEP_MS.output, <InkText x={OUTPUT.x} y={OUTPUT.y} runs={number(written(out))} className="reading-ink-number" />)}
          <InkText x={OUTPUT.x} y={OUTPUT.y + OUTPUT.r + 10} runs={word("output")} size={12} className="reading-ink-label" />
        </g>
      </svg>
      <figcaption>{children}</figcaption>
      <Tooltip tip={tip} content={tip ? getTipContent(tip.id) : null} />
    </figure>
  );
}

// ── Figure 2: every gate and value at once ──
// Across is the gate's z and up is the value's z; each spot's color is the
// output (green positive, red negative, deeper the bigger). The strip above,
// sharing the same across, is SiLU of the gate: how far the knob is open.
// Drag the dot anywhere.

const MAP = 240;
const STRIP = 90;
const GATE_RANGE = [-5, 5];
const VALUE_RANGE = [-4, 4];
const STRIP_RANGE = [-0.6, 5.2];
const MAP_RESOLUTION = 4;

const gateToX = (g) => ((g - GATE_RANGE[0]) / (GATE_RANGE[1] - GATE_RANGE[0])) * MAP;
const xToGate = (x) => GATE_RANGE[0] + (x / MAP) * (GATE_RANGE[1] - GATE_RANGE[0]);
const valueToY = (v) => MAP - ((v - VALUE_RANGE[0]) / (VALUE_RANGE[1] - VALUE_RANGE[0])) * MAP;
const yToValue = (y) => VALUE_RANGE[0] + ((MAP - y) / MAP) * (VALUE_RANGE[1] - VALUE_RANGE[0]);
const stripY = (s) => STRIP - ((s - STRIP_RANGE[0]) / (STRIP_RANGE[1] - STRIP_RANGE[0])) * STRIP;

const SILU_PATH = (() => {
  const points = [];
  for (let k = 0; k <= 120; k += 1) {
    const g = GATE_RANGE[0] + ((GATE_RANGE[1] - GATE_RANGE[0]) * k) / 120;
    points.push(`${gateToX(g).toFixed(2)},${stripY(silu(g)).toFixed(2)}`);
  }
  return `M${points.join(" L")}`;
})();

// A color token as [r, g, b].
function tokenRgb(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  const hex = match ? match[1] : fallback.slice(1);
  return [0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16));
}

function drawOutputMap(canvas) {
  const size = MAP * MAP_RESOLUTION;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);
  const paper = tokenRgb("--surface", "#f7f3ea");
  const positive = tokenRgb("--positive", "#3b8a4a");
  const negative = tokenRgb("--negative", "#c4382f");
  for (let row = 0; row < size; row += 1) {
    const value = yToValue((row + 0.5) / MAP_RESOLUTION);
    for (let col = 0; col < size; col += 1) {
      const out = silu(xToGate((col + 0.5) / MAP_RESOLUTION)) * value;
      const strength = 0.85 * (1 - Math.exp(-((Math.abs(out) / 3) ** 1.5)));
      const ink = out >= 0 ? positive : negative;
      const at = (row * size + col) * 4;
      for (let c = 0; c < 3; c += 1) image.data[at + c] = Math.round(paper[c] + (ink[c] - paper[c]) * strength);
      image.data[at + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function GateMap() {
  const [point, setPoint] = useState({ gate: 2, value: 3 });
  const canvasRef = useRef(null);
  const mapRef = useRef(null);
  const stripRef = useRef(null);

  useEffect(() => {
    if (canvasRef.current) drawOutputMap(canvasRef.current);
  }, []);

  // Pressing on the map moves the dot there; on the strip, only across. The
  // dot stays under the pointer every frame while held, even as the figure
  // moves (pressing in the card closes the plan, which slides it over).
  const startDrag = (event, onMap) => {
    const target = onMap ? mapRef.current : stripRef.current;
    if (!target) return;
    event.preventDefault();
    let pointer = [event.clientX, event.clientY];
    const move = () => {
      const [x, y] = toCanvasLayoutPoint(target, pointer[0], pointer[1]);
      const gate = clamp(xToGate(x), GATE_RANGE[0], GATE_RANGE[1]);
      const value = clamp(yToValue(y), VALUE_RANGE[0], VALUE_RANGE[1]);
      setPoint((current) =>
        current.gate === gate && (!onMap || current.value === value)
          ? current
          : { gate, value: onMap ? value : current.value },
      );
    };
    move();
    let frameId = 0;
    const follow = () => {
      move();
      frameId = requestAnimationFrame(follow);
    };
    frameId = requestAnimationFrame(follow);
    const element = event.currentTarget;
    element.setPointerCapture?.(event.pointerId);
    const onMove = (e) => {
      pointer = [e.clientX, e.clientY];
    };
    const onUp = () => {
      cancelAnimationFrame(frameId);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
    };
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onUp);
  };

  const open = silu(point.gate);
  const out = open * point.value;
  const dotX = gateToX(point.gate);

  return (
    <figure className="reading-figure">
      <div className="reading-gate" data-fullscreen-ignore="">
        <div
          ref={stripRef}
          className="reading-gate-strip"
          style={{ width: MAP, height: STRIP }}
          onPointerDown={(event) => startDrag(event, false)}
        >
          <span className="fold-build-label is-height" aria-hidden="true">
            <Tex tex="\text{SiLU}(z_{\text{gate}})" />
          </span>
          <span className="fold-build-label fold-slope-level" style={{ "--level-y": `${stripY(0)}px` }} aria-hidden="true">
            <Tex tex="0" />
          </span>
          <svg width={MAP} height={STRIP} viewBox={`0 0 ${MAP} ${STRIP}`} role="img" aria-label="SiLU of the gate">
            <line x1={0} x2={MAP} y1={stripY(0)} y2={stripY(0)} className="fold-build-zero" />
            <path d={SILU_PATH} className="reading-curve" />
            <line x1={dotX} x2={dotX} y1={stripY(0)} y2={stripY(open)} className="fold-slope-stem" />
            <circle cx={dotX} cy={stripY(open)} r={5.5} className="reading-dot" />
            <rect x={1} y={1} width={MAP - 2} height={STRIP - 2} className="fold-build-frame" />
          </svg>
        </div>
        <div
          ref={mapRef}
          className="reading-gate-map"
          style={{ width: MAP, height: MAP }}
          onPointerDown={(event) => startDrag(event, true)}
        >
          <canvas ref={canvasRef} className="reading-gate-canvas" style={{ width: MAP, height: MAP }} />
          <svg width={MAP} height={MAP} viewBox={`0 0 ${MAP} ${MAP}`} role="img" aria-label="The output for every gate and value">
            <line x1={gateToX(0)} x2={gateToX(0)} y1={0} y2={MAP} className="fold-build-zero" />
            <line x1={0} x2={MAP} y1={valueToY(0)} y2={valueToY(0)} className="fold-build-zero" />
            <circle cx={dotX} cy={valueToY(point.value)} r={5.5} className="reading-dot" />
            <rect x={1} y={1} width={MAP - 2} height={MAP - 2} className="fold-build-frame" />
          </svg>
          <span className="fold-sandbox-axis is-x1" aria-hidden="true">
            <Tex tex="z_{\text{gate}}" />
            <svg viewBox="0 0 28 10">
              <path d="M1 5 H26 M21.5 1.5 L26 5 L21.5 8.5" />
            </svg>
          </span>
          <span className="fold-sandbox-axis is-x2" aria-hidden="true">
            <svg viewBox="0 0 10 28">
              <path d="M5 27 V2 M1.5 6.5 L5 2 L8.5 6.5" />
            </svg>
            <Tex tex="z_{\text{value}}" />
          </span>
        </div>
        <div className="reading-gate-readout">
          <Tex
            tex={`\\text{SiLU}(${signed(point.gate)}) \\times ${signed(point.value)} = ${signed(open)} \\times ${signed(point.value)} = ${signed(out)}`}
          />
        </div>
      </div>
      <figcaption>
        On the left the gate is shut, so only a faint, flipped trace of the value gets through. On the right, the
        output grows as the gate opens and as the value grows.
      </figcaption>
    </figure>
  );
}

// ── Figure 3: where it goes ──
// A transformer's feed-forward part, the usual way and with SwiGLU, left to
// right.

const FLOW = { width: 480, height: 200 };

function Box({ x, y, width, label }) {
  return (
    <g>
      <rect x={x} y={y - 13} width={width} height={26} rx={5} className="reading-node" />
      <InkText x={x + width / 2} y={y} runs={word(label)} size={11.5} className="reading-ink-number" />
    </g>
  );
}

function FeedForwardFigure() {
  const usual = 50;
  const swiglu = 148;
  const gateY = swiglu - 24;
  const valueY = swiglu + 24;
  const line = (points, key) => <polyline key={key} points={points.map((p) => p.join(",")).join(" ")} className="reading-edge" />;
  const square = (y) => <rect x={16} y={y - 8} width={16} height={16} className="reading-node" />;
  const end = (y) => <circle cx={456} cy={y} r={8} className="reading-node" />;
  return (
    <figure className="reading-figure">
      <svg
        className="reading-flow"
        width={FLOW.width}
        height={FLOW.height}
        viewBox={`0 0 ${FLOW.width} ${FLOW.height}`}
        role="img"
        aria-label="A usual feed-forward part next to a SwiGLU one"
      >
        <text x={16} y={usual - 26} className="reading-flow-row">
          Usual
        </text>
        {line([[32, usual], [448, usual]], "usual")}
        {square(usual)}
        <Box x={70} y={usual} width={90} label="layer" />
        <Box x={185} y={usual} width={60} label="ReLU" />
        <Box x={325} y={usual} width={90} label="layer" />
        {end(usual)}

        <text x={16} y={gateY - 26} className="reading-flow-row">
          SwiGLU
        </text>
        {line([[32, swiglu], [70, gateY]], "to-gate")}
        {line([[32, swiglu], [70, valueY]], "to-value")}
        {line([[160, gateY], [185, gateY]], "gate-silu")}
        {line([[245, gateY], [282, swiglu]], "silu-times")}
        {line([[160, valueY], [245, valueY], [282, swiglu]], "value-times")}
        {line([[282, swiglu], [448, swiglu]], "times-out")}
        {square(swiglu)}
        <Box x={70} y={gateY} width={90} label="gate layer" />
        <Box x={70} y={valueY} width={90} label="value layer" />
        <Box x={185} y={gateY} width={60} label="SiLU" />
        <circle cx={282} cy={swiglu} r={12} className="reading-node" />
        <Times x={282} y={swiglu} half={4} />
        <Box x={325} y={swiglu} width={90} label="layer" />
        {end(swiglu)}
      </svg>
      <figcaption>A transformer&apos;s feed-forward part, the usual way and with SwiGLU.</figcaption>
    </figure>
  );
}

// ── The reading ──

const GATE_FORMULA = String.raw`$$z_{\text{gate}} = \htmlClass{tip-weight-positive}{1.0}x_1 + \htmlClass{tip-weight-positive}{1.0}x_2 - \htmlClass{tip-bias}{1.0},$$`;
const VALUE_FORMULA = String.raw`$$z_{\text{value}} = \htmlClass{tip-weight-positive}{2.0}x_1 - \htmlClass{tip-weight-negative}{1.0}x_2 + \htmlClass{tip-bias}{0.0}.$$`;

export default function SwigluReading() {
  return (
    <article className="reading-article">
      <header className="reading-header">
        <h1>SwiGLU</h1>
        <p className="reading-subtitle">The activation inside today&apos;s language models</p>
      </header>

      <P>
        {
          "Every activation function you've met so far works on a single number. A neuron adds up its inputs, each times a {weight}, plus a {bias}, into one number $z$, and the activation bends it. ReLU flattens everything below zero, sigmoid squeezes everything between 0 and 1, and SiLU is a smooth version of ReLU that dips a little below zero."
        }
      </P>
      <P>
        {
          "SwiGLU works differently. It takes two neurons that look at the same inputs and lets one of them decide how much of the other gets through. That small change made language models a little better at the same size, which at their scale is a big deal, and today it's inside most of them, including Meta's Llama, Mistral, Qwen and Google's PaLM."
        }
      </P>

      <h2>A volume knob for a neuron</h2>
      <P>
        {
          "Think of a radio. One knob picks the station, which decides what you hear. Another sets the volume, which decides how much of it you hear. You need both, since a great station at zero volume is silence, and static turned all the way up is just noise."
        }
      </P>
      <P>
        {String.raw`SwiGLU gives a neuron the same two knobs. One neuron, called the value, works out what to say. A second neuron, called the gate, works out how loudly to say it. The gate's $z$ goes through SiLU, and whatever comes out multiplies the value's $z$. Here's what that looks like:$$\text{output} = \text{SiLU}(z_{\text{gate}}) \times z_{\text{value}}.$$`}
      </P>
      <ExampleFigure inputs={[2, 1]} name="Example 1">
        Example 1 from below, start to finish. The inputs 2 and 1 add up to 2 in the gate and 3 in the value, using
        each one&apos;s own weights (green adds, red subtracts) and bias. SiLU turns the gate&apos;s 2 into 1.76, and
        1.76 times 3 is 5.28. You can click it to play it again.
      </ExampleFigure>
      <P>
        {
          "Because the gate goes through SiLU, it behaves like a volume knob. When the gate's $z$ is large, SiLU barely changes it, so the knob is turned up, and it can even make the value bigger than it was. When the gate's $z$ is zero or below, SiLU gives zero or a little less, so the knob is turned down and almost nothing gets through, whatever the value says. What does slip through is faint and flipped, since SiLU dips just below zero there."
        }
      </P>

      <h2>Where the name comes from</h2>
      <P>
        {
          "The idea of a gate is older than SwiGLU. In 2017, researchers at Facebook built the gated linear unit, or GLU, which used sigmoid as the knob. Sigmoid only goes from 0 to 1, so it's more like a dimmer switch. It can let the value through fully, partly or not at all, but it can never turn it up."
        }
      </P>
      <P>
        {
          "In 2020, Noam Shazeer at Google tried other activations as the knob. One was Swish, which is the same function as SiLU under another name. Since SiLU keeps growing as $z$ grows, the gate could now turn the value up as well as down. Swish plus GLU made SwiGLU, and it came out among the best of everything he tried."
        }
      </P>

      <h2>The math, one step at a time</h2>
      <P>
        {`Let's work through a small SwiGLU with two inputs, $x_1$ and $x_2$. Each of its two neurons adds them up its own way, with its own {weights} and {bias}. Here's the gate:${GATE_FORMULA}and here's the value:${VALUE_FORMULA}`}
      </P>
      <P>
        {String.raw`Next comes SiLU, which multiplies $z$ by sigmoid of $z$. Sigmoid is close to 1 for big positive numbers and close to 0 for negative ones, so big positive numbers pass through almost unchanged and negative ones shrink toward zero. The formula for SiLU is$$\text{SiLU}(z) = z\,\sigma(z) = \frac{z}{1 + e^{-z}}.$$Last, the two are multiplied:$$\text{output} = \text{SiLU}(z_{\text{gate}}) \times z_{\text{value}}.$$`}
      </P>

      <h3>Example 1, the gate is open</h3>
      <P>
        {String.raw`Say $x_1 = 2$ and $x_2 = 1$. The gate adds up to$$z_{\text{gate}} = 1 \times 2 + 1 \times 1 - 1 = 2.$$Sigmoid of 2 is $1/(1 + e^{-2}) = 1/1.135 \approx 0.88$, so$$\text{SiLU}(2) = 2 \times 0.88 = 1.76.$$The value adds up to$$z_{\text{value}} = 2 \times 2 - 1 \times 1 + 0 = 3,$$so the output is$$1.76 \times 3 = 5.28.$$The gate came out bigger than 1, so it didn't just let the value through. It turned it up, from 3 to 5.28.`}
      </P>

      <h3>Example 2, the gate is nearly shut</h3>
      <P>
        {String.raw`Now say $x_1 = 0$ and $x_2 = -3$. The value adds up to$$z_{\text{value}} = 2 \times 0 - 1 \times (-3) + 0 = 3,$$the same 3 as before. But the gate adds up to$$z_{\text{gate}} = 1 \times 0 + 1 \times (-3) - 1 = -4.$$Sigmoid of $-4$ is $1/(1 + e^{4}) = 1/55.6 \approx 0.018$, so$$\text{SiLU}(-4) = -4 \times 0.018 = -0.072,$$and the output is$$-0.072 \times 3 \approx -0.22.$$The value said the same thing both times. This time the gate was nearly shut, so only a faint, flipped trace of it got through.`}
      </P>
      <ExampleFigure inputs={[0, -3]} name="Example 2">
        Example 2, start to finish. The value still adds up to 3, but the gate adds up to −4, which SiLU turns into
        −0.072, so only −0.22 comes out.
      </ExampleFigure>
      <P>
        {
          "Notice what happens if the value is always 1. Then the output is just SiLU of the gate, the activation you already know. So you can think of SwiGLU as SiLU turned into a knob, with a second neuron supplying what it turns up or down."
        }
      </P>
      <P>
        {
          "Here's every combination of the two at once. Across is the gate's $z$ and up is the value's $z$, and each spot's color is the output, green where it's positive and red where it's negative, deeper the bigger it is. The curve above shows how far SiLU opens the gate at each spot across. The dot starts at Example 1, and you can drag it anywhere."
        }
      </P>
      <GateMap />
      <P>
        {
          "No ordinary activation can make a picture like this. An ordinary activation sees one number, so its picture is a curve. SwiGLU sees two, so its picture is a whole surface, and multiplying bends it in both directions at once."
        }
      </P>

      <h2>Why it works</h2>
      <P>{"Nobody has a complete answer, but three ideas help."}</P>
      <h3>It can multiply</h3>
      <P>
        {
          "An ordinary neuron can only add things up and then bend the total. But sometimes one thing should only count when something else is true. A word like “bank” should push toward money only when the sentence is about finance, not rivers. Adding can't say “only when”, so an ordinary network has to fake it with many folds. A gate does it in one step, since the value only gets through when the gate is open."
        }
      </P>
      <P>
        {
          "You can see this in the folding picture from the hands-ons. Each neuron's $z$ is a flat, tilted sheet over the grid, and ReLU can only fold a sheet along a straight crease. Multiplying two tilted sheets bends them into a curved one, which no single fold can make."
        }
      </P>
      <h3>Its slope never goes completely flat</h3>
      <P>
        {
          "In Hands-On 1 you saw that ReLU's slope is exactly 0 for every negative $z$, so a neuron stuck there gets no signal about how to change. SiLU's slope is small for negative $z$ but not zero. And since the two neurons are multiplied, each one's learning signal is scaled by the other, so as long as neither is exactly zero, both keep learning."
        }
      </P>
      <h3>It simply tested better</h3>
      <P>
        {
          "When Shazeer compared these gated layers against ordinary ones of the same size on the same task, the gated ones made better predictions, with SwiGLU among the best. He was refreshingly honest that he couldn't say why, and credited their success, in his words, “as all else, to divine benevolence.”"
        }
      </P>
      <P>
        {
          "That's common in deep learning. People try ideas, measure them carefully and keep what works, and sometimes the explanation comes later."
        }
      </P>

      <h2>When people use it</h2>
      <P>
        {
          "SwiGLU lives inside transformers, the kind of network behind chatbots and other language models. Each transformer layer has two parts. The attention part lets the words in a sentence share information, and then the feed-forward part works on each word on its own. SwiGLU goes in the feed-forward part."
        }
      </P>
      <P>
        {
          "A usual feed-forward part widens each word's list of numbers with one layer, applies an activation like ReLU or GELU, and narrows it back with a second layer. The SwiGLU version widens with two layers side by side, a gate layer and a value layer, multiplies them neuron by neuron, and narrows back with a final layer."
        }
      </P>
      <FeedForwardFigure />
      <P>
        {
          "That's three sets of {weights} instead of two. To keep the model the same size, designers make the wide middle a third narrower. In Llama, for example, the middle is about 2⅔ times as wide as the input, instead of the usual 4."
        }
      </P>
      <P>
        {
          "For small networks like the ones in this lesson, ReLU or GELU is usually enough, and simpler. SwiGLU pays off at large scale, where a small gain in quality is worth an extra set of {weights}. It also isn't a drop-in swap for the activation in any one neuron, since it needs its neurons in pairs."
        }
      </P>
      <P>
        {
          "Change the knob and you get its cousins. GeGLU uses GELU as the gate, and it's what Google's Gemma models use. ReGLU uses ReLU. They all work the same way, a gate times a value."
        }
      </P>

      <h2>In short</h2>
      <ul>
        <li>{renderTipText("Most activations bend one number. SwiGLU takes two neurons' numbers and multiplies them.")}</li>
        <li>
          {renderTipText(
            "The gate goes through SiLU and works like a volume knob for the value, nearly off when its $z$ is zero or below and turned up when it's large.",
          )}
        </li>
        <li>
          {renderTipText(
            "Multiplying lets a network make one thing depend on another in a single step, the gate keeps learning signals flowing, and in practice it simply made language models better.",
          )}
        </li>
        <li>{renderTipText("You'll find it in the feed-forward part of most of today's large language models.")}</li>
      </ul>
    </article>
  );
}
