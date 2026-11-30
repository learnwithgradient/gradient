"use client";

// Hands-On 1: an activation and its slope. The activation on the left, and
// on the right how steep it is at each z (its slope, which decides how much
// of the learning signal gets back through a neuron). Drag along either
// graph to move a point: the left shows the tangent line there, the right
// the slope's value. Where the slope is nearly zero, both are shaded.
// Switching activations morphs one curve into the next. Rules follow
// README.md.

import React, { useEffect, useRef, useState } from "react";
import katex from "katex";
import { ACTIVATIONS, ACTIVATION_IDS } from "./foldNet";
import { ChoiceGroup, Tooltip, toCanvasLayoutPoint, useSandboxScale, useSandboxTooltip } from "./sandboxUI";
import { ACTIVATION_SHORT_LABELS, HEIGHT_LABEL_NAMES, LINE_ACTIVATION_TIPS } from "./foldCopy";

const SANDBOX_WIDTH = 740;
const SANDBOX_HEIGHT = 540;
const GRAPH = 220;
// z runs from −Z to Z. The dot stops short of the edges by its radius and a
// little more, so it always sits fully inside the frame.
const Z = 5;
const Z_DOT = Z - (10 * 2 * Z) / GRAPH;
const SAMPLES = 241;
const ZS = Array.from({ length: SAMPLES }, (_, k) => -Z + (k / (SAMPLES - 1)) * 2 * Z);
const GRID = [-4, -2, 0, 2, 4];
const MORPH_MS = 700;
// The slope counts as flat below this.
const FLAT = 0.05;
// What each graph shows, top and bottom, for each activation. The slope's
// range is the same for all.
const VALUE_RANGES = {
  none: [-5.4, 5.4],
  relu: [-1.4, 5.4],
  leaky: [-1.4, 5.4],
  gelu: [-1.4, 5.4],
  silu: [-1.4, 5.4],
  tanh: [-1.3, 1.3],
  sigmoid: [-1.3, 1.3],
};
const SLOPE_RANGE = [-0.3, 1.3];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const toX = (z) => ((z + Z) / (2 * Z)) * GRAPH;
const fromX = (x) => (x / GRAPH) * 2 * Z - Z;
const toY = (v, [lo, hi]) => GRAPH - ((v - lo) / (hi - lo)) * GRAPH;
const signColor = (v) => (v > 0.001 ? "var(--positive)" : v < -0.001 ? "var(--negative)" : "var(--line)");
const fmt = (v) => (Math.abs(v) < 0.005 ? "0.00" : `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`);

const KATEX_OPTIONS = { throwOnError: false };
function Tex({ tex }) {
  return <span dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, KATEX_OPTIONS) }} />;
}

// An activation's curve and slope, plus the graphs' ranges, as one "shape"
// that can be blended into another.
function shapeOf(id) {
  const act = ACTIVATIONS[id];
  return { f: act.fn, g: act.grad, range: VALUE_RANGES[id] };
}
function blend(from, to, t) {
  if (t >= 1) return to;
  const mix = (a, b) => a + (b - a) * t;
  return {
    f: (z) => mix(from.f(z), to.f(z)),
    g: (z) => mix(from.g(z), to.g(z)),
    range: [mix(from.range[0], to.range[0]), mix(from.range[1], to.range[1])],
  };
}

function pathOf(fn, range) {
  return ZS.map((z, k) => `${k ? "L" : "M"}${toX(z).toFixed(1)},${toY(clamp(fn(z), range[0] - 2, range[1] + 2), range).toFixed(1)}`).join("");
}

// The stretches of z where the slope is nearly zero.
function flatZones(g) {
  const zones = [];
  ZS.forEach((z) => {
    const isFlat = Math.abs(g(z)) < FLAT;
    const last = zones[zones.length - 1];
    if (isFlat && last && last.open) last.to = z;
    else if (isFlat) zones.push({ from: z, to: z, open: true });
    else if (last) last.open = false;
  });
  return zones;
}

const GRAPH_TIP =
  "This is the activation function. Each spot along it is what a neuron passes on when everything coming into it adds up to $z$.";

function SlopeSandbox({ onTaskState }) {
  const [activationId, setActivationId] = useState("sigmoid");
  const [z, setZ] = useState(1.2);
  // Switching activations blends from the shape shown at that moment into
  // the new one.
  const [morph, setMorph] = useState({ from: shapeOf("sigmoid"), start: 0 });
  const [now, setNow] = useState(0);
  const [dragging, setDragging] = useState(false);
  const viewportRef = useRef(null);
  const frameRef = useRef(0);

  const target = shapeOf(activationId);
  const progress = morph.start ? clamp((now - morph.start) / MORPH_MS, 0, 1) : 1;
  const shape = blend(morph.from, target, ease(progress));

  useEffect(() => {
    if (progress >= 1) return undefined;
    frameRef.current = requestAnimationFrame((time) => setNow(time));
    return () => cancelAnimationFrame(frameRef.current);
  }, [progress, now]);

  const pickActivation = (id) => {
    if (id === activationId) return;
    const start = performance.now();
    setMorph({ from: shape, start });
    setNow(start);
    setActivationId(id);
  };

  useSandboxScale(viewportRef, SANDBOX_WIDTH, SANDBOX_HEIGHT, () => {});

  const value = shape.f(z);
  const slope = shape.g(z);
  const settledSlope = target.g(z);

  // What the lesson's checklist checks.
  useEffect(() => {
    onTaskState?.({ activationId, z, slope: settledSlope });
  }, [onTaskState, activationId, z, settledSlope]);

  // ── Dragging along a graph moves the point ──
  const startDrag = (event) => {
    const svg = event.currentTarget;
    event.preventDefault();
    svg.setPointerCapture(event.pointerId);
    setDragging(true);
    hideTip();
    const place = (e) => {
      const [x] = toCanvasLayoutPoint(svg.parentElement, e.clientX, e.clientY);
      setZ(clamp(fromX(x), -Z_DOT, Z_DOT));
    };
    place(event);
    const up = () => {
      svg.removeEventListener("pointermove", place);
      svg.removeEventListener("pointerup", up);
      svg.removeEventListener("pointercancel", up);
      setDragging(false);
    };
    svg.addEventListener("pointermove", place);
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", up);
  };

  const { tip, hideTip, tipHandlers } = useSandboxTooltip({ isBusy: () => dragging });
  const name = HEIGHT_LABEL_NAMES[activationId];
  const activation = ACTIVATIONS[activationId];
  const zones = flatZones(shape.g);

  const getTipContent = (id) => {
    const [kind, first] = id.split(":");
    switch (kind) {
      case "graph":
        return {
          title: activation.label,
          body: `${GRAPH_TIP} The straight line touches the curve at the dot, and how steeply it climbs is the slope there. It's green going up and red going down.\n\nYou can drag along the graph to move the dot.`,
        };
      case "slope":
        return {
          title: "Slope",
          body: `This shows how steep the activation is at each $z$. When a network learns, it sends a signal back through each neuron, and the slope is how much of that signal gets through. Where it's near zero (the shaded parts), almost nothing gets back, so the neuron barely learns.\n\nYou can drag along the graph to move the dot.`,
        };
      case "height":
        return {
          title: "Height",
          body: activation.isLinear
            ? "The height is $z$ itself, since there's no activation function to change it."
            : `The height is $${name}(z)$, what a neuron passes on when everything coming into it adds up to $z$.`,
        };
      case "slope-height":
        return {
          title: "Slope",
          body: "The height is the slope: how much the activation goes up for each step to the right. A slope of 1 passes the learning signal through whole, and a slope of 0 blocks it.",
        };
      case "level":
        return {
          title: first === "1" ? "One" : "Zero",
          body:
            first === "1"
              ? "A slope of 1 means the activation goes up exactly as fast as $z$ does, so the learning signal gets through whole."
              : "This is the zero level. Above it the value is positive, and below it it's negative.",
        };
      case "input":
        return {
          title: "z",
          body: "$z$ is what comes into the neuron: its inputs times their {weights}, plus its {bias}, all added up.",
        };
      case "activation":
        return { title: ACTIVATIONS[first].label, body: LINE_ACTIVATION_TIPS[first] };
      default:
        return null;
    }
  };

  const valueRange = shape.range;
  const tangentReach = 1.1;
  const dotRadius = 5.5;
  const dotY = (v, range) => clamp(toY(v, range), dotRadius + 4, GRAPH - dotRadius - 4);
  const level = (v, range, tex, tipId) => (
    <span
      key={tex}
      className="fold-build-label fold-slope-level"
      style={{ "--level-y": `${toY(v, range)}px` }}
      data-tip={tipId}
      aria-hidden="true"
    >
      <Tex tex={tex} />
    </span>
  );

  // One graph: its frame, grid, flat zones and zero line, the curve and
  // whatever sits on it (all clipped to the frame), with its height label,
  // its levels and its z label around it.
  const graph = ({ kind, range, heightTex, heightTip, levels, children, onTop }) => (
    <div className={`fold-slope-graph is-${kind}`}>
      <span className="fold-build-label is-height" data-tip={heightTip} aria-hidden="true">
        <Tex tex={heightTex} />
      </span>
      {levels}
      <svg
        width={GRAPH}
        height={GRAPH}
        viewBox={`0 0 ${GRAPH} ${GRAPH}`}
        role="img"
        aria-label={kind === "value" ? `Graph of ${activation.label}` : `Slope of ${activation.label}`}
        onPointerDown={startDrag}
      >
        <defs>
          <clipPath id={`fold-slope-clip-${kind}`}>
            <rect x={1} y={1} width={GRAPH - 2} height={GRAPH - 2} />
          </clipPath>
        </defs>
        <rect x={0} y={0} width={GRAPH} height={GRAPH} fill="transparent" data-tip={kind === "value" ? "graph" : "slope"} />
        <g clipPath={`url(#fold-slope-clip-${kind})`} style={{ pointerEvents: "none" }}>
          {zones.map((zone, k) => (
            <rect
              key={k}
              x={toX(zone.from)}
              y={0}
              width={Math.max(1, toX(zone.to) - toX(zone.from))}
              height={GRAPH}
              className="fold-slope-flat"
            />
          ))}
          {GRID.map((g) => (
            <line key={g} x1={toX(g)} x2={toX(g)} y1={0} y2={GRAPH} className="fold-build-grid" />
          ))}
          <line x1={0} x2={GRAPH} y1={toY(0, range)} y2={toY(0, range)} className="fold-build-zero" />
          {children}
        </g>
        <rect x={1} y={1} width={GRAPH - 2} height={GRAPH - 2} className="fold-build-frame" />
        {onTop}
      </svg>
      <span className="fold-sandbox-axis is-x1" aria-hidden="true" data-tip="input">
        <span className="fold-math">
          <span className="fold-math-base">z</span>
        </span>
        <svg viewBox="0 0 28 10">
          <path d="M1 5 H26 M21.5 1.5 L26 5 L21.5 8.5" />
        </svg>
      </span>
    </div>
  );

  // The slope's value, beside its dot, kept inside the frame.
  const readoutX = clamp(toX(z) + 10, 6, GRAPH - 46);
  const readoutY = clamp(dotY(slope, SLOPE_RANGE) - 10, 16, GRAPH - 8);

  return (
    <div className="fold-sandbox-viewport" ref={viewportRef} role="group" aria-label="Activation slope sandbox" {...tipHandlers}>
      <div className="fold-sandbox is-build">
        <div className="fold-sandbox-stage is-build is-slope">
          {/* The cause: the activation, with its tangent at the dot. */}
          {graph({
            kind: "value",
            range: valueRange,
            heightTex: activation.isLinear ? "z" : `${name}(z)`,
            heightTip: "height",
            levels: [level(0, valueRange, "0", "level:0")],
            children: (
              <>
                <path d={pathOf(shape.f, valueRange)} className="fold-slope-curve" />
                <line
                  x1={toX(z - tangentReach)}
                  y1={toY(value - slope * tangentReach, valueRange)}
                  x2={toX(z + tangentReach)}
                  y2={toY(value + slope * tangentReach, valueRange)}
                  className="fold-slope-tangent"
                  style={{ stroke: signColor(slope) }}
                />
              </>
            ),
            onTop: <circle cx={toX(z)} cy={dotY(value, valueRange)} r={dotRadius} className="fold-slope-dot" />,
          })}

          {/* The effect: how steep it is at each z. */}
          {graph({
            kind: "slope",
            range: SLOPE_RANGE,
            heightTex: "\\text{slope}",
            heightTip: "slope-height",
            levels: [level(0, SLOPE_RANGE, "0", "level:0"), level(1, SLOPE_RANGE, "1", "level:1")],
            children: (
              <>
                <line x1={0} x2={GRAPH} y1={toY(1, SLOPE_RANGE)} y2={toY(1, SLOPE_RANGE)} className="fold-slope-one" />
                <path d={pathOf(shape.g, SLOPE_RANGE)} className="fold-slope-curve is-slope" />
                <line x1={toX(z)} x2={toX(z)} y1={toY(0, SLOPE_RANGE)} y2={dotY(slope, SLOPE_RANGE)} className="fold-slope-stem" />
                <text x={readoutX} y={readoutY} className="fold-slope-readout" style={{ fill: signColor(slope) }}>
                  {fmt(slope)}
                </text>
              </>
            ),
            onTop: <circle cx={toX(z)} cy={dotY(slope, SLOPE_RANGE)} r={dotRadius} className="fold-slope-dot" />,
          })}
        </div>

        <div className="fold-sandbox-controls">
          <div className="fold-sandbox-control-group">
            <ChoiceGroup
              label="Activation functions"
              tipPrefix="activation"
              value={activationId}
              onChange={pickActivation}
              options={ACTIVATION_IDS.map((id) => ({ id, label: ACTIVATION_SHORT_LABELS[id] ?? ACTIVATIONS[id].label }))}
            />
          </div>
        </div>

        <Tooltip tip={tip} content={tip ? getTipContent(tip.id) : null} />
      </div>
    </div>
  );
}

export default SlopeSandbox;
