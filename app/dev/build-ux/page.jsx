"use client";

// Dev page for choosing how learners set a real network's weights and biases
// by hand in Hands-On 2. Each option is a working prototype, shown inside a
// replica of the sandbox it's for: the card, the network map in its corner,
// the picked neuron's graph, the number line with the accuracy, and the real
// control bar (Data, Activation, Layers and Neurons all work). Every neuron
// adds up its inputs, each times its weight, plus its bias, then passes the
// total through the activation. Everything starts at zero.

import React, { useMemo, useRef, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { ACTIVATIONS, ACTIVATION_IDS, LINE_DATASETS, LINE_DATASET_IDS, createRng } from "../../../src/sandboxes/foldNet";
import { ChoiceGroup, Stepper } from "../../../src/sandboxes/sandboxUI";

const EXTENT = 1.2;
const RANGE = 2;
const SAMPLES = 161;
const XS = Array.from({ length: SAMPLES }, (_, k) => -EXTENT + (k / (SAMPLES - 1)) * 2 * EXTENT);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const fmt = (v) => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(2)}`;
const signColor = (v) => (v < 0 ? "var(--negative)" : "var(--positive)");
const SHORT = { leaky: "Leaky" };
const HEIGHT_TEX = {
  relu: "\\mathrm{ReLU}(z)",
  leaky: "\\mathrm{LeakyReLU}(z)",
  tanh: "\\tanh(z)",
  sigmoid: "\\sigma(z)",
  gelu: "\\mathrm{GELU}(z)",
  silu: "\\mathrm{SiLU}(z)",
  none: "z",
};

// ── A real, fully connected network whose weights are set by hand ──

// One layer per hidden width, then the output. W[i][j]: neuron i's weight on
// input j. Untouched layers pass things through: Layer 1 starts at zero (you
// build it), every later hidden layer starts as identity (each neuron takes
// its matching input with weight 1, so with ReLU it passes it on unchanged),
// and the output starts by adding up the last layer (every weight 1).
function defaultWeight(l, i, j, layerCount) {
  if (l === 0) return 0;
  if (l === layerCount - 1) return 1;
  return i === j ? 1 : 0;
}

function emptyNet(widths) {
  const sizes = [1, ...widths, 1];
  const count = sizes.length - 1;
  return sizes.slice(1).map((fanOut, l) => ({
    W: Array.from({ length: fanOut }, (_, i) => Array.from({ length: sizes[l] }, (_, j) => defaultWeight(l, i, j, count))),
    b: Array(fanOut).fill(0),
  }));
}

// The same network with new widths or depth, keeping every weight that still
// has a place; anything new starts as a pass-through, so the network's
// answer doesn't change until you change it.
function resized(net, widths) {
  const next = emptyNet(widths);
  const oldHidden = net.length - 1;
  next.forEach((layer, l) => {
    const isOutput = l === next.length - 1;
    const old = isOutput ? net[oldHidden] : l < oldHidden ? net[l] : null;
    if (!old) return;
    layer.W.forEach((row, i) =>
      row.forEach((_, j) => {
        if (old.W[i] && old.W[i][j] !== undefined) row[j] = old.W[i][j];
      })
    );
    layer.b.forEach((_, i) => {
      if (old.b[i] !== undefined) layer.b[i] = old.b[i];
    });
  });
  return next;
}

// Every neuron's total (z) and output (a) at x.
function forward(net, act, x) {
  let input = [x];
  return net.map((layer, l) => {
    const isOutput = l === net.length - 1;
    const z = layer.W.map((row, i) => row.reduce((sum, w, j) => sum + w * input[j], layer.b[i]));
    const a = isOutput ? z : z.map(act);
    input = a;
    return { z, a };
  });
}

function useNet() {
  const [widths, setWidths] = useState([2]);
  const [net, setNet] = useState(() => emptyNet([2]));
  const [activationId, setActivationId] = useState("relu");
  const [datasetId, setDatasetId] = useState("middle");
  const [picked, setPicked] = useState({ l: 0, i: 0 });
  const [lit, setLit] = useState(null);
  const act = ACTIVATIONS[activationId].fn;
  const points = useMemo(
    () => LINE_DATASETS[datasetId].generate(createRng(7 + LINE_DATASET_IDS.indexOf(datasetId))),
    [datasetId]
  );
  const table = useMemo(() => XS.map((x) => forward(net, act, x)), [net, act]);
  const outputLayer = net.length - 1;
  const safe = picked.l <= outputLayer && picked.i < net[picked.l].b.length ? picked : { l: 0, i: 0 };
  const isOutput = safe.l === outputLayer;
  const layer = net[safe.l];

  // The picked neuron's inputs as sampled curves: x₁, or the layer before's outputs.
  const inputs = layer.W[safe.i].map((w, j) => ({
    j,
    key: `${safe.l}-${safe.i}-${j}`,
    weight: w,
    label: safe.l === 0 ? "x_1" : `h_{${j + 1}}`,
    values: XS.map((x, k) => (safe.l === 0 ? x : table[k][safe.l - 1].a[j])),
  }));
  const zValues = table.map((row) => row[safe.l].z[safe.i]);
  const outputAt = (x) => forward(net, act, x)[outputLayer].z[0];
  const accuracy = points.filter((p) => (outputAt(p.x) > 0 ? 1 : 0) === p.label).length / points.length;

  const edit = (l, i, change) =>
    setNet((current) =>
      current.map((target, ll) => {
        if (ll !== l) return target;
        const copy = { W: target.W.map((row) => row.slice()), b: target.b.slice() };
        change(copy);
        return copy;
      })
    );
  const setWeightAt = (l, i, j, value) => edit(l, i, (target) => (target.W[i][j] = clamp(value, -6, 6)));
  const setBiasAt = (l, i, value) => edit(l, i, (target) => (target.b[i] = clamp(value, -RANGE, RANGE)));

  return {
    net,
    widths,
    picked: safe,
    setPicked,
    lit,
    setLit,
    activationId,
    setActivationId,
    datasetId,
    setDatasetId,
    act,
    points,
    isOutput,
    name: isOutput ? "Output" : `Layer ${safe.l + 1}, Neuron ${safe.i + 1}`,
    inputs,
    bias: layer.b[safe.i],
    zValues,
    table,
    isLinear: ACTIVATIONS[activationId].isLinear,
    outputAt,
    accuracy,
    setWeight: (j, value) => setWeightAt(safe.l, safe.i, j, value),
    setBias: (value) => setBiasAt(safe.l, safe.i, value),
    setWeightAt,
    setBiasAt,
    setDepth: (depth) => {
      const next = Array.from({ length: depth }, (_, k) => widths[k] ?? widths[widths.length - 1]);
      setWidths(next);
      setNet((current) => resized(current, next));
    },
    setWidth: (width) => {
      const next = widths.map(() => width);
      setWidths(next);
      setNet((current) => resized(current, next));
    },
    reset: () => setNet(emptyNet(widths)),
  };
}

// ── Drawing ──

const toX = (x, size) => 2 + ((x + EXTENT) / (2 * EXTENT)) * (size - 4);
const toY = (v, size) => size / 2 - (v / RANGE) * (size / 2 - 12);
const fromY = (py, size) => ((size / 2 - py) / (size / 2 - 12)) * RANGE;
const sampleIndex = (x) => Math.round(((x + EXTENT) / (2 * EXTENT)) * (SAMPLES - 1));

function pathOf(values, size) {
  return values
    .map((v, k) => `${k === 0 ? "M" : "L"}${toX(XS[k], size).toFixed(1)},${toY(clamp(v, -3, 3), size).toFixed(1)}`)
    .join("");
}

// Starts a pointer drag: calls onMove(event, start) until release.
function startDrag(onMove, onEnd) {
  return (event) => {
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const start = { x: event.clientX, y: event.clientY };
    const move = (e) => onMove(e, start);
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
      onEnd?.();
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
  };
}

function math(tex) {
  return <span dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, { throwOnError: false }) }} />;
}

// Where each input's dot goes: where that input is big and the others are
// small, at least 26 pixels from every earlier dot, so dots never stack.
function dotSpots(inputs, size) {
  const taken = [];
  return inputs.map((input) => {
    const candidates = [];
    for (let k = 0; k < SAMPLES; k += 4) {
      if (Math.abs(XS[k]) > 1) continue;
      const v = input.values[k];
      const rest = inputs.reduce((sum, other) => (other === input ? sum : sum + Math.abs(other.values[k])), 0);
      candidates.push({ k, v, score: Math.abs(v) * (Math.abs(v) / (Math.abs(v) + rest + 1e-6)) });
    }
    candidates.sort((a, b) => b.score - a.score);
    const spot = candidates.find(
      (c) => Math.abs(c.v) > 1e-3 && taken.every((t) => Math.abs(toX(XS[c.k], size) - t) > 26)
    );
    if (spot) taken.push(toX(XS[spot.k], size));
    return spot ? { x: XS[spot.k], v: spot.v } : null;
  });
}

function Frame({ size, children, svgRef }) {
  return (
    <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: "visible", touchAction: "none", display: "block" }}>
      <defs>
        <clipPath id={`frame-${size}`}>
          <rect x={1} y={1} width={size - 2} height={size - 2} />
        </clipPath>
      </defs>
      <g clipPath={`url(#frame-${size})`}>
        {[-0.8, -0.4, 0, 0.4, 0.8].map((x) => (
          <line key={x} x1={toX(x, size)} x2={toX(x, size)} y1={0} y2={size} stroke="rgba(31,28,24,0.14)" />
        ))}
        <line x1={0} x2={size} y1={toY(0, size)} y2={toY(0, size)} stroke="rgba(31,28,24,0.55)" />
        {children}
      </g>
      <rect x={1} y={1} width={size - 2} height={size - 2} fill="none" stroke="var(--line)" strokeWidth={2} />
    </svg>
  );
}

// The parts of a sampled curve where `keep(value)` holds, as one path.
function runsOf(values, size, keep) {
  let d = "";
  values.forEach((v, k) => {
    if (!keep(v) && !(k > 0 && keep(values[k - 1]))) return;
    const starts = k === 0 || (!keep(values[k - 1]) && keep(v));
    d += `${starts ? "M" : "L"}${toX(XS[k], size).toFixed(1)},${toY(clamp(v, -3, 3), size).toFixed(1)}`;
  });
  return d;
}

// The picked neuron's sum z (thin gray) and its output (thick cyan: it's the
// picked neuron's). The output's z is the network's answer, in each class's
// color on its side of zero.
function Result({ api, size }) {
  if (api.isOutput) {
    return (
      <>
        <path d={runsOf(api.zValues, size, (v) => v > 0)} stroke="var(--class-a)" strokeWidth={2.6} fill="none" />
        <path d={runsOf(api.zValues, size, (v) => v <= 0)} stroke="var(--class-b)" strokeWidth={2.6} fill="none" />
      </>
    );
  }
  return (
    <>
      <path d={pathOf(api.zValues, size)} stroke="rgba(31,28,24,0.4)" strokeWidth={1.2} fill="none" />
      <path d={pathOf(api.zValues.map(api.act), size)} stroke="var(--highlight)" strokeWidth={2.6} fill="none" />
    </>
  );
}

// Where a sampled value crosses zero, as x positions.
function crossingsOf(values) {
  const out = [];
  for (let k = 1; k < values.length; k += 1) {
    const a = values[k - 1];
    const b = values[k];
    if (a > 0 !== b > 0) out.push(XS[k - 1] + (a / (a - b)) * (XS[k] - XS[k - 1]));
  }
  return out;
}

function Handle({ x, y, color, active, onPointerDown, onEnter, onLeave, bubble }) {
  return (
    <g style={{ cursor: "ns-resize" }} onPointerDown={onPointerDown} onPointerEnter={onEnter} onPointerLeave={onLeave}>
      <circle cx={x} cy={y} r={14} fill="transparent" />
      <circle cx={x} cy={y} r={active ? 11 : 9} fill={color} fillOpacity={active ? 0.24 : 0.14} />
      <circle cx={x} cy={y} r={5.5} fill={color} stroke="var(--surface)" strokeWidth={1.6} />
      {bubble ? <Bubble x={x} y={y - 14}>{bubble}</Bubble> : null}
    </g>
  );
}

function Bubble({ x, y, children }) {
  return (
    <g transform={`translate(${x},${y})`} style={{ pointerEvents: "none" }}>
      <rect x={-27} y={-22} width={54} height={19} rx={9.5} fill="var(--line)" />
      <text x={0} y={-8.5} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--surface)" style={{ fontFamily: "var(--font-body)" }}>
        {children}
      </text>
    </g>
  );
}

// The network map: click a neuron to pick it. With `editable` (option C) it's
// the controller: drag a line for its weight, a neuron's orange dot for its bias.
function NetMap({ api, width = 200, height = 110, editable = false }) {
  const { net, picked, setPicked, lit, setLit } = api;
  const [dragging, setDragging] = useState(null);
  const columns = net.length + 1;
  const widest = Math.max(1, ...net.map((layer) => layer.b.length));
  const spacing = Math.min(editable ? 44 : 24, (height - 30) / Math.max(1, widest - 1));
  const r = editable ? 11 : 7.5;
  const colX = (c) => 18 + (c * (width - 36)) / (columns - 1);
  const rowY = (i, count) => height / 2 + (i - (count - 1) / 2) * spacing;
  const at = (l, i) => [colX(l + 1), rowY(i, net[l].b.length)];
  const inputAt = [colX(0), height / 2];
  const edges = [];
  net.forEach((layer, l) =>
    layer.W.forEach((row, i) =>
      row.forEach((w, j) => {
        edges.push({ id: `${l}-${i}-${j}`, l, i, j, w, a: l === 0 ? inputAt : at(l - 1, j), b: at(l, i) });
      })
    )
  );
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ overflow: "visible", touchAction: "none", display: "block" }}>
      {edges.map((edge) => {
        const strength = Math.min(1, Math.abs(edge.w) / 2);
        const isLit = lit === edge.id;
        return (
          <g key={edge.id}>
            {isLit ? (
              <line x1={edge.a[0]} y1={edge.a[1]} x2={edge.b[0]} y2={edge.b[1]} stroke="var(--highlight)" strokeOpacity={0.35} strokeWidth={editable ? 14 : 9} strokeLinecap="round" />
            ) : null}
            <line
              x1={edge.a[0]}
              y1={edge.a[1]}
              x2={edge.b[0]}
              y2={edge.b[1]}
              stroke={edge.w === 0 ? "rgba(31,28,24,0.28)" : signColor(edge.w)}
              strokeOpacity={0.3 + 0.6 * strength}
              strokeWidth={(editable ? 1.4 : 0.9) + strength * (editable ? 4 : 2.2)}
              strokeDasharray={edge.w === 0 ? "3 3" : undefined}
            />
            {editable ? (
              <>
                <line
                  x1={edge.a[0]}
                  y1={edge.a[1]}
                  x2={edge.b[0]}
                  y2={edge.b[1]}
                  stroke="transparent"
                  strokeWidth={14}
                  style={{ cursor: "ns-resize" }}
                  onPointerEnter={() => setLit(edge.id)}
                  onPointerLeave={() => dragging !== edge.id && setLit(null)}
                  onPointerDown={(e) => {
                    setDragging(edge.id);
                    setLit(edge.id);
                    setPicked({ l: edge.l, i: edge.i });
                    const w0 = edge.w;
                    startDrag(
                      (ev, start) => api.setWeightAt(edge.l, edge.i, edge.j, w0 - (ev.clientY - start.y) * 0.02),
                      () => {
                        setDragging(null);
                        setLit(null);
                      }
                    )(e);
                  }}
                />
                {dragging === edge.id ? (
                  <Bubble x={(edge.a[0] + edge.b[0]) / 2} y={(edge.a[1] + edge.b[1]) / 2 - 6}>
                    {fmt(edge.w)}
                  </Bubble>
                ) : null}
              </>
            ) : null}
          </g>
        );
      })}
      <rect x={inputAt[0] - r} y={inputAt[1] - r} width={2 * r} height={2 * r} rx={2} fill="var(--surface)" stroke="var(--line)" strokeWidth={1.5} />
      <text x={inputAt[0]} y={inputAt[1] + 3.5} textAnchor="middle" fontSize={editable ? 11 : 8.5} fontStyle="italic" style={{ fontFamily: "KaTeX_Math, serif", pointerEvents: "none" }}>
        x₁
      </text>
      {net.map((layer, l) =>
        layer.b.map((bias, i) => {
          const [cx, cy] = at(l, i);
          const isPicked = picked.l === l && picked.i === i;
          const biasId = `bias-${l}-${i}`;
          return (
            <g key={`${l}-${i}`}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={isPicked ? "var(--highlight)" : "var(--surface)"}
                stroke="var(--line)"
                strokeWidth={1.6}
                style={{ cursor: "pointer", transition: "fill 220ms ease" }}
                onClick={() => setPicked({ l, i })}
              />
              {editable ? (
                <Handle
                  x={cx + r + 8}
                  y={cy - r - 4}
                  color="var(--bias)"
                  active={lit === biasId}
                  bubble={dragging === biasId ? fmt(bias) : null}
                  onEnter={() => setLit(biasId)}
                  onLeave={() => dragging !== biasId && setLit(null)}
                  onPointerDown={(e) => {
                    setDragging(biasId);
                    setLit(biasId);
                    setPicked({ l, i });
                    const b0 = bias;
                    startDrag(
                      (ev, start) => api.setBiasAt(l, i, b0 - (ev.clientY - start.y) * 0.02),
                      () => {
                        setDragging(null);
                        setLit(null);
                      }
                    )(e);
                  }}
                />
              ) : null}
            </g>
          );
        })
      )}
    </svg>
  );
}

// Every hidden neuron's bend (dashed), the picked one's in cyan, and where
// the answer switches (ink): the same marks on the graph and the number line.
function BendMarks({ api, width, height }) {
  return (
    <>
      {api.isLinear
        ? null
        : api.net.slice(0, -1).flatMap((layer, l) =>
            layer.b.map((_, i) => {
              const isPicked = api.picked.l === l && api.picked.i === i;
              return crossingsOf(api.table.map((row) => row[l].z[i])).map((x, n) => (
                <line
                  key={`${l}-${i}-${n}`}
                  x1={toX(x, width)}
                  x2={toX(x, width)}
                  y1={0}
                  y2={height}
                  stroke={isPicked ? "var(--highlight)" : "rgba(31,28,24,0.4)"}
                  strokeWidth={isPicked ? 2 : 1}
                  strokeDasharray={isPicked ? undefined : "4 3"}
                />
              ));
            })
          )}
      {crossingsOf(api.table.map((row) => row[row.length - 1].z[0])).map((x, n) => (
        <line key={`out-${n}`} x1={toX(x, width)} x2={toX(x, width)} y1={0} y2={height} stroke="var(--line)" strokeWidth={2} />
      ))}
    </>
  );
}

// The number line: the points, shaded by the network's answer.
function NumberLine({ api, width }) {
  const height = 40;
  const cols = 120;
  return (
    <div style={{ position: "relative" }}>
      <span style={{ position: "absolute", right: 0, bottom: "calc(100% + 7px)", fontFamily: "var(--font-display)", fontSize: 15 }}>
        {Math.floor(api.accuracy * 100 + 1e-6)}%
      </span>
      <svg width={width} height={height} style={{ display: "block" }}>
        {Array.from({ length: cols }, (_, k) => {
          const x = -EXTENT + ((k + 0.5) / cols) * 2 * EXTENT;
          return <rect key={k} x={(k / cols) * width} y={0} width={width / cols + 0.5} height={height} fill={api.outputAt(x) > 0 ? "var(--class-a)" : "var(--class-b)"} fillOpacity={0.24} />;
        })}
        {[-0.8, -0.4, 0, 0.4, 0.8].map((x) => (
          <line key={x} x1={toX(x, width)} x2={toX(x, width)} y1={0} y2={height} stroke="rgba(31,28,24,0.14)" />
        ))}
        <BendMarks api={api} width={width} height={height} />
        {api.points.map((p) => (
          <circle key={p.x} cx={toX(p.x, width)} cy={height / 2} r={3.2} fill={p.label ? "var(--class-a)" : "var(--class-b)"} stroke="var(--line)" strokeOpacity={0.55} strokeWidth={1.1} />
        ))}
        <rect x={1} y={1} width={width - 2} height={height - 2} fill="none" stroke="var(--line)" strokeWidth={2} />
      </svg>
      <span style={styles.axis}>{math("x_1")} ⟶</span>
    </div>
  );
}

// The graph with the sandbox's labels around it.
function Graph({ api, size, children, svgRef }) {
  return (
    <div style={{ position: "relative" }}>
      <span style={{ ...styles.axisLabel, left: 0, bottom: "calc(100% + 6px)", transform: "translateX(-50%)" }}>
        {math(api.isOutput ? "z" : HEIGHT_TEX[api.activationId])}
      </span>
      <span style={{ ...styles.axisLabel, right: "calc(100% + 10px)", top: toY(0, size) - 9 }}>{math("0")}</span>
      <Frame size={size} svgRef={svgRef}>
        <BendMarks api={api} width={size} height={size} />
        {children}
      </Frame>
      <span style={styles.axis}>{math("x_1")} ⟶</span>
    </div>
  );
}

// ── The replica of the sandbox: card, corner map, two views, control bar ──

function SandboxReplica({ api, map, left, right }) {
  return (
    <div style={{ display: "grid", gap: 8 }}>
    <div style={styles.card}>
      {/* Above the views, like the real sandbox's map, so all of it takes clicks. */}
      <div style={{ position: "absolute", left: 22, top: 22, zIndex: 2 }}>{map === undefined ? <NetMap api={api} /> : map}</div>
      <div style={styles.stage}>
        <div style={styles.half}>{left}</div>
        <div style={styles.half}>{right}</div>
      </div>
      <div className="fold-sandbox-controls" style={styles.bar}>
        <div className="fold-sandbox-control-group">
          <ChoiceGroup
            label="Data"
            tipPrefix="data"
            value={api.datasetId}
            onChange={api.setDatasetId}
            onReselect={api.reset}
            options={LINE_DATASET_IDS.map((id) => ({ id, label: LINE_DATASETS[id].label }))}
          />
          <span className="fold-sandbox-divider" aria-hidden="true" />
          <ChoiceGroup
            label="Activation"
            tipPrefix="activation"
            value={api.activationId}
            onChange={api.setActivationId}
            options={ACTIVATION_IDS.map((id) => ({ id, label: SHORT[id] ?? ACTIVATIONS[id].label }))}
          />
        </div>
        <span className="fold-sandbox-divider is-between-groups" aria-hidden="true" />
        <div className="fold-sandbox-control-group">
          <Stepper label="Layers" tip="layers" value={api.widths.length} min={1} max={3} onChange={api.setDepth} />
          <span className="fold-sandbox-divider" aria-hidden="true" />
          <Stepper label="Neurons" tip="neurons" value={api.widths[0]} min={1} max={4} onChange={api.setWidth} />
        </div>
      </div>
    </div>
    <span style={styles.picked}>Picked: {api.name}</span>
    </div>
  );
}

// ── A. Drag dots on the neuron's graph ──

function OptionDots({ withFormula = false }) {
  const api = useNet();
  const size = withFormula ? 200 : 224;
  const svgRef = useRef(null);
  const [dragging, setDragging] = useState(null);
  const valueAt = (e) => fromY(e.clientY - svgRef.current.getBoundingClientRect().top, size);
  const spots = dotSpots(api.inputs, size);
  const graph = (
        <Graph api={api} size={size} svgRef={svgRef}>
          {api.inputs.map((input) => (
            <path key={input.key} d={pathOf(input.values.map((v) => v * input.weight), size)} stroke={signColor(input.weight)} strokeWidth={api.lit === input.key ? 2.4 : 1.4} fill="none" />
          ))}
          <path d={pathOf(XS.map(() => api.bias), size)} stroke="var(--bias)" strokeWidth={api.lit === "bias" ? 2.4 : 1.4} fill="none" />
          <Result api={api} size={size} />
          {api.inputs.map((input, n) => {
            const spot = spots[n];
            if (!spot) return null;
            return (
              <Handle
                key={input.key}
                x={toX(spot.x, size)}
                y={toY(input.weight * spot.v, size)}
                color={input.weight === 0 ? "var(--line)" : signColor(input.weight)}
                active={api.lit === input.key}
                bubble={dragging === input.key ? fmt(input.weight) : null}
                onEnter={() => api.setLit(input.key)}
                onLeave={() => dragging !== input.key && api.setLit(null)}
                onPointerDown={(e) => {
                  setDragging(input.key);
                  api.setLit(input.key);
                  startDrag(
                    (ev) => api.setWeight(input.j, valueAt(ev) / spot.v),
                    () => {
                      setDragging(null);
                      api.setLit(null);
                    }
                  )(e);
                }}
              />
            );
          })}
          <Handle
            x={toX(-1.13, size)}
            y={toY(api.bias, size)}
            color="var(--bias)"
            active={api.lit === "bias"}
            bubble={dragging === "bias" ? fmt(api.bias) : null}
            onEnter={() => api.setLit("bias")}
            onLeave={() => dragging !== "bias" && api.setLit(null)}
            onPointerDown={(e) => {
              setDragging("bias");
              api.setLit("bias");
              startDrag(
                (ev) => api.setBias(valueAt(ev)),
                () => {
                  setDragging(null);
                  api.setLit(null);
                }
              )(e);
            }}
          />
        </Graph>
  );
  return (
    <SandboxReplica
      api={api}
      left={
        withFormula ? (
          <div style={{ display: "grid", justifyItems: "center" }}>
            {graph}
            <div style={{ marginTop: 34 }}>
              <Formula api={api} />
            </div>
          </div>
        ) : (
          graph
        )
      }
      right={<NumberLine api={api} width={size} />}
    />
  );
}

// ── B. Drag the numbers in the neuron's formula ──

// The picked neuron's formula in plain LaTeX: each weight colored by its sign,
// the bias orange. Drag sideways on a number to change it; hovering one lights
// up its part of the graph and its line on the map.
function Formula({ api }) {
  const term = (value, kind, key) => {
    const color = kind === "bias" ? "scrub-bias" : value < 0 ? "scrub-neg" : "scrub-pos";
    return `\\htmlData{scrub=${key}}{\\htmlClass{scrub ${color}${api.lit === key ? " is-lit" : ""}}{${Math.abs(value).toFixed(2)}}}`;
  };
  let tex = "z =";
  api.inputs.forEach((input, n) => {
    const sign = input.weight < 0 ? "-" : n === 0 ? "" : "+";
    tex += ` ${sign} ${term(input.weight, "weight", input.key)}\\,${input.label}`;
  });
  tex += ` ${api.bias < 0 ? "-" : "+"} ${term(api.bias, "bias", "bias")}`;
  const html = katex.renderToString(tex, {
    throwOnError: false,
    trust: (context) => context.command === "\\htmlClass" || context.command === "\\htmlData",
  });
  const keyAt = (target) => (target instanceof Element ? target.closest("[data-scrub]")?.getAttribute("data-scrub") : null);
  return (
    <div
      style={{ fontSize: 17, touchAction: "none" }}
      onPointerOver={(e) => api.setLit(keyAt(e.target))}
      onPointerLeave={() => api.setLit(null)}
      onPointerDown={(e) => {
        const key = keyAt(e.target);
        if (!key) return;
        const input = api.inputs.find((candidate) => candidate.key === key);
        const v0 = input ? input.weight : api.bias;
        api.setLit(key);
        startDrag(
          (ev, start) => {
            const value = v0 + (ev.clientX - start.x) * 0.02;
            if (input) api.setWeight(input.j, value);
            else api.setBias(value);
          },
          () => api.setLit(null)
        )(e);
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function Scrub({ value, color, isLit, onEnter, onLeave, onChange }) {
  return (
    <span
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      onPointerDown={(e) => {
        const v0 = value;
        startDrag((ev, start) => onChange(v0 + (ev.clientX - start.x) * 0.02), onLeave)(e);
      }}
      style={{
        display: "inline-flex",
        padding: "0 0.4rem",
        margin: "0 0.12rem",
        borderRadius: 999,
        border: `1.5px solid ${color}`,
        background: isLit ? color : "transparent",
        color: isLit ? "var(--surface)" : color,
        fontWeight: 700,
        fontSize: 12,
        cursor: "ew-resize",
        userSelect: "none",
        touchAction: "none",
        transition: "background-color 160ms ease, color 160ms ease",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {fmt(value)}
    </span>
  );
}

function OptionFormula() {
  const api = useNet();
  const size = 200;
  return (
    <SandboxReplica
      api={api}
      left={
        <div style={{ display: "grid", gap: 14, justifyItems: "center" }}>
          <Graph api={api} size={size}>
            {api.inputs.map((input) =>
              api.lit === input.key ? <path key={input.key} d={pathOf(input.values.map((v) => v * input.weight), size)} stroke={signColor(input.weight)} strokeWidth={2} fill="none" /> : null
            )}
            {api.lit === "bias" ? <path d={pathOf(XS.map(() => api.bias), size)} stroke="var(--bias)" strokeWidth={2} fill="none" /> : null}
            <Result api={api} size={size} />
          </Graph>
          <div style={{ marginTop: 30 }}>
            <Formula api={api} />
          </div>
        </div>
      }
      right={<NumberLine api={api} width={size} />}
    />
  );
}

// ── C. Drag the lines on the network map ──

function OptionMap() {
  const api = useNet();
  const size = 190;
  return (
    <SandboxReplica
      api={api}
      map={null}
      left={<NetMap api={api} width={300} height={260} editable />}
      right={
        <div style={{ display: "grid", gap: 58, justifyItems: "center" }}>
          <Graph api={api} size={size}>
            <Result api={api} size={size} />
          </Graph>
          <NumberLine api={api} width={size} />
        </div>
      }
    />
  );
}

// ── D. Stack the layer before it ──

function OptionStack() {
  const api = useNet();
  const size = 210;
  const svgRef = useRef(null);
  const [dragging, setDragging] = useState(null);
  const [carried, setCarried] = useState(null);
  const carriedRef = useRef(null);
  const valueAt = (e) => fromY(e.clientY - svgRef.current.getBoundingClientRect().top, size);
  const added = api.inputs.filter((input) => input.weight !== 0);
  // Each band sits on the bias plus every band before it.
  const baseOf = (index) => XS.map((_, k) => added.slice(0, index).reduce((sum, input) => sum + input.weight * input.values[k], api.bias));
  const band = (input, base) => {
    const upper = input.values
      .map((v, k) => `${k === 0 ? "M" : "L"}${toX(XS[k], size).toFixed(1)},${toY(clamp(base[k] + v * input.weight, -3, 3), size).toFixed(1)}`)
      .join("");
    let lower = "";
    for (let k = SAMPLES - 1; k >= 0; k -= 1) lower += `L${toX(XS[k], size).toFixed(1)},${toY(clamp(base[k], -3, 3), size).toFixed(1)}`;
    return `${upper}${lower}Z`;
  };
  const carry = (input) => (e) => {
    api.setLit(input.key);
    carriedRef.current = { input, x: e.clientX, y: e.clientY };
    setCarried(carriedRef.current);
    startDrag(
      (ev) => {
        carriedRef.current = { ...carriedRef.current, x: ev.clientX, y: ev.clientY };
        setCarried(carriedRef.current);
      },
      () => {
        const current = carriedRef.current;
        const rect = svgRef.current?.getBoundingClientRect();
        if (current && rect && current.input.weight === 0) {
          const inside = current.x >= rect.left && current.x <= rect.right && current.y >= rect.top && current.y <= rect.bottom;
          if (inside) api.setWeight(current.input.j, 1);
        }
        carriedRef.current = null;
        setCarried(null);
        api.setLit(null);
      }
    )(e);
  };
  const spots = dotSpots(added, size);
  return (
    <SandboxReplica
      api={api}
      left={
        <div style={{ display: "flex", alignItems: "center", gap: 34 }}>
          <div style={{ display: "grid", gap: 8 }}>
            {api.inputs.map((input) => (
              <div
                key={input.key}
                onPointerDown={carry(input)}
                onPointerEnter={() => api.setLit(input.key)}
                onPointerLeave={() => !carried && api.setLit(null)}
                style={{ display: "grid", justifyItems: "center", gap: 1, padding: 3, border: "1.5px solid rgba(31,28,24,0.3)", borderRadius: 7, background: "var(--surface)", cursor: "grab", touchAction: "none", opacity: input.weight === 0 ? 1 : 0.4, transition: "opacity 200ms ease" }}
              >
                <Frame size={50}>
                  <path d={pathOf(input.values, 50)} stroke="var(--line)" strokeWidth={1.6} fill="none" />
                </Frame>
                <span style={{ fontSize: 10 }}>{math(input.label)}</span>
              </div>
            ))}
          </div>
          <Graph api={api} size={size} svgRef={svgRef}>
            {added.map((input, index) => (
              <path key={input.key} d={band(input, baseOf(index))} fill={signColor(input.weight)} fillOpacity={api.lit === input.key ? 0.38 : 0.22} />
            ))}
            <path d={pathOf(XS.map(() => api.bias), size)} stroke="var(--bias)" strokeWidth={2} fill="none" />
            <Result api={api} size={size} />
            {added.map((input, index) => {
              const spot = spots[index];
              if (!spot) return null;
              const base = baseOf(index)[sampleIndex(spot.x)];
              return (
                <Handle
                  key={input.key}
                  x={toX(spot.x, size)}
                  y={toY(base + input.weight * spot.v, size)}
                  color={signColor(input.weight)}
                  active={api.lit === input.key}
                  bubble={dragging === input.key ? fmt(input.weight) : null}
                  onEnter={() => api.setLit(input.key)}
                  onLeave={() => dragging !== input.key && api.setLit(null)}
                  onPointerDown={(e) => {
                    setDragging(input.key);
                    startDrag(
                      (ev) => api.setWeight(input.j, (valueAt(ev) - base) / spot.v),
                      () => setDragging(null)
                    )(e);
                  }}
                />
              );
            })}
            <Handle
              x={toX(-1.13, size)}
              y={toY(api.bias, size)}
              color="var(--bias)"
              active={api.lit === "bias"}
              bubble={dragging === "bias" ? fmt(api.bias) : null}
              onEnter={() => api.setLit("bias")}
              onLeave={() => dragging !== "bias" && api.setLit(null)}
              onPointerDown={(e) => {
                setDragging("bias");
                startDrag((ev) => api.setBias(valueAt(ev)), () => setDragging(null))(e);
              }}
            />
          </Graph>
          {carried ? (
            <div style={{ position: "fixed", left: carried.x - 28, top: carried.y - 28, pointerEvents: "none", opacity: 0.85, zIndex: 10 }}>
              <Frame size={50}>
                <path d={pathOf(carried.input.values, 50)} stroke="var(--line)" strokeWidth={1.6} fill="none" />
              </Frame>
            </div>
          ) : null}
        </div>
      }
      right={<NumberLine api={api} width={224} />}
    />
  );
}

const OPTIONS = [
  {
    name: "A + B. Dots on the graph and the formula",
    Proto: () => <OptionDots withFormula />,
    how: "Click a neuron on the map. Drag a dot on its graph up or down, or drag a number in its formula sideways: both change the same weight or bias, and hovering either lights up the other, its line on the graph, and its line on the map.",
  },
  {
    name: "A. Drag dots on the neuron's graph",
    Proto: OptionDots,
    how: "Click a neuron on the map. Its graph shows each input times its weight as a thin line (green or red) and its bias as an orange line, each with a dot. Drag a dot up or down. The thin black line is their sum; the thick one is what the activation makes of it.",
  },
  {
    name: "B. Drag the numbers in its formula",
    Proto: OptionFormula,
    how: "Click a neuron on the map. Drag a number in its formula (under the graph) sideways. Hovering a number shows its part on the graph.",
  },
  {
    name: "C. Drag the lines on the network map",
    Proto: OptionMap,
    how: "The map is the big view on the left. Drag a line up or down to change that weight, or a neuron's orange dot for its bias. The graph shows whichever neuron you last touched.",
  },
  {
    name: "D. Stack the layer before it",
    Proto: OptionStack,
    how: "Click a neuron on the map. Drag one of its inputs' cards onto the graph to stack it in (it comes in with weight +1), then drag its band's dot to scale it. The orange line is the bias; the bands pile up to the black line.",
  },
];

const FORMULA_CSS = `
.scrub { cursor: ew-resize; font-weight: 700; transition: color 160ms ease; }
.scrub-pos { color: var(--positive); }
.scrub-neg { color: var(--negative); }
.scrub-bias { color: var(--bias); }
.scrub.is-lit { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 3px; }
`;

export default function BuildUxPage() {
  return (
    <main style={styles.page}>
      <style>{FORMULA_CSS}</style>
      <h1 style={styles.title}>Setting weights by hand: try them</h1>
      <p style={styles.intro}>
        Each one is the Hands-On 2 layout with a real network. Every neuron adds up its inputs, each times its weight, plus
        its bias, then passes the total through the activation. Layer 1 starts at zero; every later layer starts as a
        pass-through (identity), and the output starts by adding up the last layer, so what you build in Layer 1 shows up in
        the answer right away. Click neurons on the map to pick them, use the control bar (it all works, including Layers and
        Neurons), and try to get Middle to 100%. Clicking the selected dataset again starts over.
      </p>
      {OPTIONS.map(({ name, Proto, how }) => (
        <section key={name} style={styles.row}>
          <header style={styles.rowHeader}>
            <h2 style={styles.name}>{name}</h2>
            <p style={styles.note}>{how}</p>
          </header>
          <Proto />
        </section>
      ))}
    </main>
  );
}

const styles = {
  page: {
    position: "relative",
    zIndex: 1,
    minHeight: "100vh",
    padding: "2.5rem clamp(1rem, 4vw, 3rem) 4rem",
    background: "#e9e2d3",
    color: "#1c1a17",
    fontFamily: "var(--font-body)",
    userSelect: "none",
  },
  title: { margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "2.6rem" },
  intro: { margin: "0.4rem 0 1.5rem", maxWidth: "56rem", color: "#4d473f", lineHeight: 1.45 },
  row: {
    display: "grid",
    gridTemplateColumns: "16rem 740px",
    gap: "2rem",
    alignItems: "start",
    padding: "1.6rem 0",
    borderTop: "1.5px solid rgba(31, 28, 24, 0.18)",
  },
  rowHeader: { display: "grid", gap: "0.45rem" },
  name: { margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "1.45rem" },
  note: { margin: 0, fontSize: "0.86rem", lineHeight: 1.45, color: "#4d473f" },
  card: {
    position: "relative",
    width: 740,
    height: 540,
    boxSizing: "border-box",
    border: "3px solid var(--line)",
    borderRadius: 18,
    background: "var(--surface)",
    boxShadow: "6px 6px 0 rgba(31,28,24,0.18)",
    overflow: "hidden",
    "--fold-bar-height": "38px",
  },
  stage: {
    position: "absolute",
    left: 16,
    right: 16,
    top: 60,
    bottom: 60,
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
  },
  half: { display: "grid", placeItems: "center" },
  bar: { position: "absolute", left: 16, right: 16, bottom: 12 },
  picked: { fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "#6d665c" },
  axis: { position: "absolute", left: "50%", top: "calc(100% + 6px)", transform: "translateX(-50%)", fontSize: 15, color: "rgba(31,28,24,0.7)", whiteSpace: "nowrap" },
  axisLabel: { position: "absolute", fontSize: 15, color: "rgba(31,28,24,0.7)", whiteSpace: "nowrap" },
};
