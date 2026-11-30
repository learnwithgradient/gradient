"use client";

// Dev page for choosing how the Activation Functions lesson teaches slopes
// and gradients: why sigmoid's flat ends make learning stall, why ReLU's
// slope is 0 or 1, and how the learning signal shrinks or grows through
// layers. Each option is an interactive prototype inside a copy of the
// sandbox card, with the real activations (and, in C, real training).

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ACTIVATIONS,
  ACTIVATION_IDS,
  DATASETS,
  DATASET_IDS,
  createModel,
  createRng,
  getAccuracy,
  trainSteps,
} from "../../../src/sandboxes/foldNet";
import { ChoiceGroup, Stepper } from "../../../src/sandboxes/sandboxUI";
import "../../../src/sandboxes/FoldingSandbox.css";

const SHORT = { leaky: "Leaky" };
const activationOptions = ACTIVATION_IDS.map((id) => ({ id, label: SHORT[id] ?? ACTIVATIONS[id].label }));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const fmt = (v) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 0.01 || v === 0 ? v.toFixed(2) : v.toExponential(0));

function Card({ children, bar }) {
  return (
    <div className="gf-card">
      <div className="gf-stage">{children}</div>
      <div className="fold-sandbox-controls gf-bar">{bar}</div>
    </div>
  );
}

// Starts a horizontal drag on an SVG, reporting the pointer's x in its own
// units.
function useDragX(svgRef, width, onX) {
  return (event) => {
    const svg = svgRef.current;
    const toX = (e) => {
      const rect = svg.getBoundingClientRect();
      return ((e.clientX - rect.left) / rect.width) * width;
    };
    svg.setPointerCapture(event.pointerId);
    onX(toX(event));
    const move = (e) => onX(toX(e));
    const up = () => {
      svg.removeEventListener("pointermove", move);
      svg.removeEventListener("pointerup", up);
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerup", up);
  };
}

// ── A. Shape and slope ──
// The activation on the left and its slope on the right, sharing z. Drag
// along either: the left shows the tangent line at that z, the right the
// slope's value. Where the slope is nearly zero (flat), both are shaded.

const A_W = 250;
const A_H = 200;
const Z = 5;

function ShapeAndSlope() {
  const [activationId, setActivationId] = useState("sigmoid");
  const [z, setZ] = useState(1.2);
  const act = ACTIVATIONS[activationId];
  const bounded = activationId === "sigmoid" || activationId === "tanh";
  const fRange = bounded ? [-1.25, 1.25] : [-1.5, 4.5];
  const gRange = [-0.15, 1.15];
  const toX = (v) => ((v + Z) / (2 * Z)) * A_W;
  const fromX = (x) => (x / A_W) * 2 * Z - Z;
  const toY = (v, [lo, hi]) => A_H - ((v - lo) / (hi - lo)) * A_H;
  const zs = Array.from({ length: 201 }, (_, k) => -Z + (k / 200) * 2 * Z);
  const path = (fn, range) =>
    zs.map((v, k) => `${k ? "L" : "M"}${toX(v).toFixed(1)},${toY(clamp(fn(v), range[0] - 1, range[1] + 1), range).toFixed(1)}`).join("");
  // Flat zones: where the slope is under 0.05.
  const flat = [];
  zs.forEach((v, k) => {
    const isFlat = Math.abs(act.grad(v)) < 0.05;
    const last = flat[flat.length - 1];
    if (isFlat && last && last.open) last.to = v;
    else if (isFlat) flat.push({ from: v, to: v, open: true });
    else if (last) last.open = false;
  });
  const slope = act.grad(z);
  const fz = act.fn(z);
  const leftRef = useRef(null);
  const rightRef = useRef(null);
  const dragLeft = useDragX(leftRef, A_W, (x) => setZ(clamp(fromX(x), -Z, Z)));
  const dragRight = useDragX(rightRef, A_W, (x) => setZ(clamp(fromX(x), -Z, Z)));
  const tangent = (v) => fz + slope * (v - z);

  // A plain function, not a component, so the panels aren't rebuilt (and a
  // drag on them dropped) every time z changes.
  const panel = ({ svgRef, onDown, range, children, label }) => (
    <div className="gf-panel">
      <span className="gf-panel-label">{label}</span>
      <svg ref={svgRef} viewBox={`0 0 ${A_W} ${A_H}`} width={A_W} height={A_H} className="gf-plot" onPointerDown={onDown}>
        {flat.map((zone, k) => (
          <rect key={k} x={toX(zone.from)} y={0} width={Math.max(1, toX(zone.to) - toX(zone.from))} height={A_H} className="gf-flat" />
        ))}
        {[-4, -2, 0, 2, 4].map((v) => (
          <line key={v} x1={toX(v)} x2={toX(v)} y1={0} y2={A_H} className="gf-grid" />
        ))}
        <line x1={0} x2={A_W} y1={toY(0, range)} y2={toY(0, range)} className="gf-zero" />
        {children}
        <rect x={1} y={1} width={A_W - 2} height={A_H - 2} className="gf-frame" />
      </svg>
      <span className="gf-axis">z</span>
    </div>
  );

  return (
    <Card
      bar={
        <div className="fold-sandbox-control-group">
          <ChoiceGroup label="Activation functions" tipPrefix="activation" value={activationId} onChange={setActivationId} options={activationOptions} />
        </div>
      }
    >
      <div className="gf-two">
        {panel({
          svgRef: leftRef,
          onDown: dragLeft,
          range: fRange,
          label: `${act.label}(z)`,
          children: (
            <>
          <path d={path(act.fn, fRange)} className="gf-curve" />
          <line
            x1={toX(z - 1.6)}
            y1={toY(tangent(z - 1.6), fRange)}
            x2={toX(z + 1.6)}
            y2={toY(tangent(z + 1.6), fRange)}
            className="gf-tangent"
          />
          <circle cx={toX(z)} cy={toY(fz, fRange)} r={5} className="gf-dot" />
            </>
          ),
        })}
        {panel({
          svgRef: rightRef,
          onDown: dragRight,
          range: gRange,
          label: "its slope",
          children: (
            <>
          <line x1={0} x2={A_W} y1={toY(1, gRange)} y2={toY(1, gRange)} className="gf-grid" />
          <path d={path(act.grad, gRange)} className="gf-curve is-slope" />
          <line x1={toX(z)} x2={toX(z)} y1={toY(0, gRange)} y2={toY(slope, gRange)} className="gf-stem" />
          <circle cx={toX(z)} cy={toY(slope, gRange)} r={5} className="gf-dot" />
          <text x={clamp(toX(z) + 8, 4, A_W - 70)} y={clamp(toY(slope, gRange) - 9, 14, A_H - 6)} className="gf-value">
            slope {fmt(slope)}
          </text>
            </>
          ),
        })}
      </div>
    </Card>
  );
}

// ── B. The signal through layers ──
// A chain of neurons, one per layer, each taking the last one's output times
// a weight. Drag the input; the numbers above are what each neuron passes
// on, and the bars below are how much a nudge to that neuron's input moves
// the network's output (the gradient that reaches it), on a log scale.

const B_W = 560;
const B_H = 260;

function SignalThroughLayers() {
  const [activationId, setActivationId] = useState("sigmoid");
  const [depth, setDepth] = useState(6);
  const [weight, setWeight] = useState("1");
  const [x, setX] = useState(0.8);
  const act = ACTIVATIONS[activationId];
  const w = Number(weight);

  // Forward: z_l = w·a_{l−1}, a_l = f(z_l). Backward: the gradient at layer
  // l's input is the product of w·f′(z) from there to the output.
  const zs = [];
  const as = [x];
  for (let l = 0; l < depth; l += 1) {
    const z = w * as[l];
    zs.push(z);
    as.push(act.fn(z));
  }
  const grads = Array(depth).fill(0);
  let g = 1;
  for (let l = depth - 1; l >= 0; l -= 1) {
    g *= act.grad(zs[l]);
    grads[l] = g;
    g *= w;
  }
  const toInput = g;

  const left = 56;
  const right = B_W - 40;
  const step = (right - left) / (depth + 1);
  const xOf = (k) => left + k * step;
  const nodeY = 92;
  const barTop = 132;
  const barH = 96;
  // Log scale, 1e-4 at the bottom to 10 at the top; 1 is marked.
  const toBar = (v) => clamp((Math.log10(Math.max(v, 1e-6)) + 4) / 5, 0, 1) * barH;
  const sliderRef = useRef(null);
  const dragX = useDragX(sliderRef, B_W, (px) => setX(clamp(((px - left) / (right - left)) * 6 - 3, -3, 3)));

  return (
    <Card
      bar={
        <>
          <div className="fold-sandbox-control-group">
            <ChoiceGroup label="Activation functions" tipPrefix="activation" value={activationId} onChange={setActivationId} options={activationOptions} />
          </div>
          <span className="fold-sandbox-divider is-between-groups" aria-hidden="true" />
          <div className="fold-sandbox-control-group">
            <Stepper label="Layers" tip="layers" value={depth} min={1} max={10} onChange={setDepth} />
            <span className="fold-sandbox-divider" aria-hidden="true" />
            <ChoiceGroup
              label="Weights"
              tipPrefix="weight"
              value={weight}
              onChange={setWeight}
              options={["0.5", "1", "2", "4"].map((id) => ({ id, label: id }))}
            />
          </div>
        </>
      }
    >
      <svg ref={sliderRef} viewBox={`0 0 ${B_W} ${B_H + 40}`} width={B_W} height={B_H + 40} className="gf-chain">
        {/* The input, on a number line to drag along. */}
        <g onPointerDown={dragX} className="gf-input-line">
          <rect x={left - 10} y={0} width={right - left + 20} height={34} fill="transparent" />
          <line x1={left} x2={right} y1={18} y2={18} className="gf-zero" />
          {[-3, -2, -1, 0, 1, 2, 3].map((v) => (
            <line key={v} x1={left + ((v + 3) / 6) * (right - left)} x2={left + ((v + 3) / 6) * (right - left)} y1={14} y2={22} className="gf-zero" />
          ))}
          <circle cx={left + ((x + 3) / 6) * (right - left)} cy={18} r={6} className="gf-dot" />
          <text x={left + ((x + 3) / 6) * (right - left)} y={6} textAnchor="middle" className="gf-value">
            x = {x.toFixed(2)}
          </text>
        </g>
        {/* The chain. */}
        {Array.from({ length: depth + 1 }, (_, k) => (
          <line key={`e${k}`} x1={xOf(k)} x2={xOf(k + 1)} y1={nodeY} y2={nodeY} className="gf-edge" />
        ))}
        <rect x={xOf(0) - 10} y={nodeY - 10} width={20} height={20} rx={2} className="gf-node" />
        <text x={xOf(0)} y={nodeY + 4} textAnchor="middle" className="gf-node-text">x</text>
        {Array.from({ length: depth }, (_, l) => (
          <g key={l}>
            <circle cx={xOf(l + 1)} cy={nodeY} r={10} className={`gf-node${Math.abs(grads[l]) < 1e-3 ? " is-faint" : ""}`} />
            <text x={xOf(l + 1)} y={nodeY - 18} textAnchor="middle" className="gf-small">
              {fmt(as[l + 1])}
            </text>
            {/* How much reaches this neuron. */}
            <line x1={xOf(l + 1) - 9} x2={xOf(l + 1) + 9} y1={barTop + barH - toBar(1)} y2={barTop + barH - toBar(1)} className="gf-one" />
            <rect
              x={xOf(l + 1) - 7}
              y={barTop + barH - toBar(Math.abs(grads[l]))}
              width={14}
              height={toBar(Math.abs(grads[l]))}
              className="gf-bar"
            />
            <text x={xOf(l + 1)} y={barTop + barH + 16} textAnchor="middle" className="gf-small">
              {fmt(Math.abs(grads[l]))}
            </text>
          </g>
        ))}
        <circle cx={xOf(depth + 1)} cy={nodeY} r={10} className="gf-node" />
        <text x={xOf(depth + 1)} y={nodeY + 4} textAnchor="middle" className="gf-node-text">ŷ</text>
        <text x={xOf(0)} y={barTop + barH + 16} textAnchor="middle" className="gf-small">
          {fmt(Math.abs(toInput))}
        </text>
        <line x1={left - 30} x2={right + 20} y1={barTop + barH} y2={barTop + barH} className="gf-zero" />
        <text x={left - 34} y={barTop + barH - toBar(1) + 4} textAnchor="end" className="gf-small">1</text>
      </svg>
    </Card>
  );
}

// ── C. Gradients while it trains ──
// The real network training on the grid, like Hands-On 3. Each neuron on
// the map is shaded by how big a nudge its weights get each step (the
// gradient), and the bars on the right show each layer's average, on a log
// scale. Deep sigmoid networks barely move their first layers; dead ReLU
// neurons get nothing.

const C_DATASETS = ["xor", "circle", "spiral"];

function GradientsWhileTraining() {
  const [datasetId, setDatasetId] = useState("circle");
  const [activationId, setActivationId] = useState("sigmoid");
  const [depth, setDepth] = useState(5);
  const [width, setWidth] = useState(4);
  const [seed, setSeed] = useState(1);
  const [snapshot, setSnapshot] = useState(null);
  const points = useMemo(() => DATASETS[datasetId].generate(createRng(7 + DATASET_IDS.indexOf(datasetId))), [datasetId]);

  useEffect(() => {
    const model = createModel({ depth, width, activation: activationId, seed });
    let frame = 0;
    let id = 0;
    const tick = () => {
      trainSteps(model, points, 2, 0.03);
      frame += 1;
      if (frame % 3 === 0) {
        const n = points.length;
        const neurons = model.layers.map((layer) =>
          Array.from({ length: layer.fanOut }, (_, j) => {
            let sum = 0;
            for (let i = 0; i < layer.fanIn; i += 1) sum += Math.abs(layer.gW[j * layer.fanIn + i]);
            return sum / layer.fanIn / n;
          })
        );
        const layers = neurons.map((list) => list.reduce((a, b) => a + b, 0) / list.length);
        setSnapshot({ neurons, layers, step: model.step, accuracy: getAccuracy(model, points), sizes: model.sizes });
      }
      if (model.step < 4000) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [datasetId, activationId, depth, width, seed, points]);

  const W = 330;
  const H = 260;
  // Log scales from 1e-10 up to 1.
  const shade = (v) => clamp((Math.log10(Math.max(v, 1e-12)) + 10) / 10, 0, 1);
  const barW = 190;
  const barH = 200;
  const toBar = (v) => clamp((Math.log10(Math.max(v, 1e-12)) + 10) / 10, 0, 1);

  return (
    <Card
      bar={
        <>
          <div className="fold-sandbox-control-group">
            <ChoiceGroup
              label="Distribution types"
              tipPrefix="data"
              value={datasetId}
              onChange={setDatasetId}
              onReselect={() => setSeed((s) => s + 1)}
              options={C_DATASETS.map((id) => ({ id, label: DATASETS[id].label }))}
            />
            <span className="fold-sandbox-divider" aria-hidden="true" />
            <ChoiceGroup
              label="Activation functions"
              tipPrefix="activation"
              value={activationId}
              onChange={setActivationId}
              onReselect={() => setSeed((s) => s + 1)}
              options={activationOptions}
            />
          </div>
          <span className="fold-sandbox-divider is-between-groups" aria-hidden="true" />
          <div className="fold-sandbox-control-group">
            <Stepper label="Layers" tip="layers" value={depth} min={1} max={6} onChange={setDepth} />
            <span className="fold-sandbox-divider" aria-hidden="true" />
            <Stepper label="Neurons" tip="neurons" value={width} min={2} max={8} onChange={setWidth} />
          </div>
        </>
      }
    >
      <div className="gf-two">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
          {snapshot
            ? (() => {
                const columns = snapshot.sizes.length;
                const xOf = (c) => 24 + (c * (W - 48)) / (columns - 1);
                const yOf = (i, count) => H / 2 + (i - (count - 1) / 2) * Math.min(30, (H - 40) / Math.max(1, count - 1));
                const edges = [];
                for (let c = 0; c < columns - 1; c += 1) {
                  for (let i = 0; i < snapshot.sizes[c]; i += 1) {
                    for (let j = 0; j < snapshot.sizes[c + 1]; j += 1) {
                      edges.push(<line key={`${c}-${i}-${j}`} x1={xOf(c)} y1={yOf(i, snapshot.sizes[c])} x2={xOf(c + 1)} y2={yOf(j, snapshot.sizes[c + 1])} className="gf-edge is-thin" />);
                    }
                  }
                }
                return (
                  <>
                    {edges}
                    {Array.from({ length: snapshot.sizes[0] }, (_, i) => (
                      <rect key={`in${i}`} x={xOf(0) - 9} y={yOf(i, snapshot.sizes[0]) - 9} width={18} height={18} rx={2} className="gf-node" />
                    ))}
                    {snapshot.neurons.map((list, l) =>
                      list.map((v, j) => (
                        <circle
                          key={`${l}-${j}`}
                          cx={xOf(l + 1)}
                          cy={yOf(j, list.length)}
                          r={9}
                          className="gf-node"
                          style={{ fill: `color-mix(in srgb, var(--line) ${Math.round(shade(v) * 100)}%, var(--surface))` }}
                        />
                      ))
                    )}
                  </>
                );
              })()
            : null}
        </svg>
        <div className="gf-panel">
          <span className="gf-panel-label">gradient size, by layer</span>
          <svg viewBox={`0 0 ${barW} ${barH + 24}`} width={barW} height={barH + 24}>
            {snapshot
              ? snapshot.layers.map((v, l) => {
                  const count = snapshot.layers.length;
                  const bw = Math.min(26, (barW - 20) / count - 6);
                  const x = 10 + l * ((barW - 20) / count) + ((barW - 20) / count - bw) / 2;
                  return (
                    <g key={l}>
                      <rect x={x} y={barH - toBar(v) * barH} width={bw} height={toBar(v) * barH} className="gf-bar" />
                      <text x={x + bw / 2} y={barH + 16} textAnchor="middle" className="gf-small">
                        {l === count - 1 ? "out" : `L${l + 1}`}
                      </text>
                      <text x={x + bw / 2} y={barH - toBar(v) * barH - 5} textAnchor="middle" className="gf-small">
                        {v.toExponential(0)}
                      </text>
                    </g>
                  );
                })
              : null}
            <line x1={0} x2={barW} y1={barH} y2={barH} className="gf-zero" />
          </svg>
          <span className="gf-small-label">
            {snapshot ? `step ${snapshot.step}, accuracy ${Math.floor(snapshot.accuracy * 100)}%` : ""}
          </span>
        </div>
      </div>
    </Card>
  );
}

const OPTIONS = [
  {
    name: "A. Shape and slope",
    how: "The activation and its slope side by side, sharing z. Drag along either to see the tangent and the slope's value; the flat zones (slope near 0) are shaded. Sigmoid's slope never tops 0.25; ReLU's is exactly 0 or 1.",
    Proto: ShapeAndSlope,
  },
  {
    name: "B. The signal through layers",
    how: "A chain of neurons, one per layer. The bars show how much a nudge to each neuron reaches the output (the gradient), on a log scale. Sigmoid shrinks it about 4× per layer; ReLU passes it whole or kills it; bigger weights make tanh saturate or ReLU blow up.",
    Proto: SignalThroughLayers,
  },
  {
    name: "C. Gradients while it trains",
    how: "The real network training on the grid. Each neuron is shaded by the size of its gradient, and the bars show each layer's average on a log scale. In a deep sigmoid network the first layers' gradients are thousands of times smaller than the last's; with ReLU they stay close. (The sandbox trains with Adam, which rescales each step, so it still learns; the gradient sizes are the point.)",
    Proto: GradientsWhileTraining,
  },
];

export default function GradientFlowPage() {
  return (
    <main className="gf-page">
      <style>{CSS}</style>
      <h1 className="gf-title">Teaching slopes and gradients</h1>
      <p className="gf-intro">
        Three ways to show why an activation's slope decides whether a network can learn. Each one works: drag, switch
        activations and layers, and watch.
      </p>
      {OPTIONS.map(({ name, how, Proto }) => (
        <section key={name} className="gf-row">
          <header className="gf-row-header">
            <h2 className="gf-name">{name}</h2>
            <p className="gf-note">{how}</p>
          </header>
          <Proto />
        </section>
      ))}
    </main>
  );
}

const CSS = `
.gf-page { position: relative; z-index: 1; min-height: 100vh; padding: 2.5rem clamp(1rem, 4vw, 3rem) 4rem; background: #e9e2d3; color: #1c1a17; font-family: var(--font-body); }
.gf-title { margin: 0; font-family: var(--font-display); font-weight: 400; font-size: 2.6rem; }
.gf-intro { margin: 0.4rem 0 1.5rem; max-width: 56rem; color: #4d473f; line-height: 1.45; }
.gf-row { display: grid; grid-template-columns: 16rem 740px; gap: 2rem; align-items: start; padding: 1.6rem 0; border-top: 1.5px solid rgba(31, 28, 24, 0.18); }
.gf-row-header { display: grid; gap: 0.45rem; }
.gf-name { margin: 0; font-family: var(--font-display); font-weight: 400; font-size: 1.45rem; }
.gf-note { margin: 0; font-size: 0.86rem; line-height: 1.45; color: #4d473f; }
.gf-card { position: relative; width: 740px; height: 540px; box-sizing: border-box; border: 3px solid var(--line); border-radius: 18px; background: var(--surface); box-shadow: 6px 6px 0 rgba(31, 28, 24, 0.18); overflow: hidden; --fold-bar-height: 44px; }
.gf-stage { position: absolute; left: 16px; right: 16px; top: 30px; bottom: 84px; display: grid; place-items: center; }
.gf-bar { position: absolute; left: 16px; right: 16px; bottom: 14px; }
.gf-two { display: flex; gap: 40px; align-items: center; }
.gf-panel { position: relative; display: grid; justify-items: center; gap: 6px; }
.gf-panel-label { font-family: KaTeX_Main, serif; font-size: 15px; color: rgba(31, 28, 24, 0.7); }
.gf-axis { font-family: KaTeX_Math, serif; font-style: italic; font-size: 15px; color: rgba(31, 28, 24, 0.7); }
.gf-plot { cursor: ew-resize; touch-action: none; overflow: visible; }
.gf-grid { stroke: rgba(31, 28, 24, 0.12); }
.gf-zero { stroke: rgba(31, 28, 24, 0.55); }
.gf-one { stroke: rgba(31, 28, 24, 0.35); stroke-dasharray: 3 2; }
.gf-frame { fill: none; stroke: var(--line); stroke-width: 2; pointer-events: none; }
.gf-flat { fill: rgba(31, 28, 24, 0.07); }
.gf-curve { fill: none; stroke: var(--highlight); stroke-width: 2.6; }
.gf-curve.is-slope { stroke: var(--line); stroke-width: 2.2; }
.gf-tangent { stroke: var(--line); stroke-width: 1.4; stroke-dasharray: 5 3; }
.gf-stem { stroke: var(--line); stroke-width: 1.2; stroke-dasharray: 3 2; }
.gf-dot { fill: var(--line); stroke: var(--surface); stroke-width: 1.6; }
.gf-value { font-family: var(--font-body); font-size: 12px; font-weight: 700; fill: var(--line); }
.gf-small { font-family: var(--font-body); font-size: 10.5px; fill: rgba(31, 28, 24, 0.75); font-variant-numeric: tabular-nums; }
.gf-small-label { font-size: 11px; color: rgba(31, 28, 24, 0.7); font-variant-numeric: tabular-nums; }
.gf-chain { touch-action: none; overflow: visible; }
.gf-input-line { cursor: ew-resize; }
.gf-edge { stroke: rgba(31, 28, 24, 0.45); stroke-width: 1.4; }
.gf-edge.is-thin { stroke: rgba(31, 28, 24, 0.14); stroke-width: 1; }
.gf-node { fill: var(--surface); stroke: var(--line); stroke-width: 1.6; transition: fill 200ms ease; }
.gf-node.is-faint { stroke: rgba(31, 28, 24, 0.3); }
.gf-node-text { font-family: KaTeX_Math, serif; font-style: italic; font-size: 13px; fill: var(--line); }
.gf-bar { fill: var(--line); transition: y 200ms ease, height 200ms ease; }
`;
