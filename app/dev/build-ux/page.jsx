"use client";

// Dev page for choosing how learners set a real network's weights and biases
// by hand in Hands-On 2. Every option shows the same moment: Layer 2,
// Neuron 1 is picked, and it adds up two Layer 1 neurons (h₁ and h₂), each
// times its weight, plus its bias, then passes the total through ReLU. The
// pictures are static mockups in the site's colors; each says how it works.

import React from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

// The neuron every mockup shows.
const W1 = 0.8;
const W2 = -0.7;
const BIAS = -0.25;
const h1 = (x) => Math.max(0, 1.2 * (x + 0.45));
const h2 = (x) => Math.max(0, -1.1 * (x - 0.35));
const z = (x) => W1 * h1(x) + W2 * h2(x) + BIAS;
const relu = (v) => Math.max(0, v);

const EXTENT = 1.2;
const RANGE = 1.8;

function math(tex) {
  return <span dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, { throwOnError: false }) }} />;
}

// A plot over the number line, like the sandbox's graph.
function Plot({ size = 230, children }) {
  const pad = 2;
  const toX = (x) => pad + ((x + EXTENT) / (2 * EXTENT)) * (size - 2 * pad);
  const toY = (v) => size / 2 - (v / RANGE) * (size / 2 - 12);
  const path = (fn) => {
    let d = "";
    for (let k = 0; k <= 120; k += 1) {
      const x = -EXTENT + (k / 120) * 2 * EXTENT;
      d += `${k === 0 ? "M" : "L"}${toX(x).toFixed(1)},${toY(fn(x)).toFixed(1)}`;
    }
    return d;
  };
  const grid = [-0.8, -0.4, 0, 0.4, 0.8];
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: "visible" }}>
      <defs>
        <clipPath id={`clip-${size}`}>
          <rect x={1} y={1} width={size - 2} height={size - 2} />
        </clipPath>
      </defs>
      <g clipPath={`url(#clip-${size})`}>
        {grid.map((x) => (
          <line key={x} x1={toX(x)} x2={toX(x)} y1={0} y2={size} stroke="rgba(31,28,24,0.16)" />
        ))}
        <line x1={0} x2={size} y1={toY(0)} y2={toY(0)} stroke="rgba(31,28,24,0.55)" />
        {children({ toX, toY, path })}
      </g>
      <rect x={1} y={1} width={size - 2} height={size - 2} fill="none" stroke="var(--line)" strokeWidth={2} />
    </svg>
  );
}

function Dot({ x, y, color, ring = false }) {
  return (
    <g>
      {ring ? <circle cx={x} cy={y} r={10} fill="none" stroke={color} strokeOpacity={0.35} strokeWidth={4} /> : null}
      <circle cx={x} cy={y} r={5.5} fill={color} stroke="var(--surface)" strokeWidth={1.6} />
    </g>
  );
}

function Bubble({ x, y, children, color = "var(--line)" }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x={-26} y={-30} width={52} height={20} rx={10} fill="var(--line)" />
      <text x={0} y={-16} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--surface)" style={{ fontFamily: "var(--font-body)" }}>
        {children}
      </text>
      <path d="M-4,-10 L0,-5 L4,-10" fill="var(--line)" />
      <path d={`M${-2},${8} l2,-4 l2,4 M${-2},${14} l2,4 l2,-4`} stroke={color} strokeWidth={1.4} fill="none" />
    </g>
  );
}

// A small network map: x₁ → two Layer 1 neurons → the picked Layer 2 neuron → ŷ.
function MiniMap({ width = 190, highlightEdge = "1", big = false, biasRing = false, bubbleOnEdge = false }) {
  const height = big ? 170 : 110;
  const col = [18, width * 0.36, width * 0.66, width - 16];
  const mid = height / 2;
  const l1 = [mid - (big ? 32 : 20), mid + (big ? 32 : 20)];
  const r = big ? 11 : 7;
  const edges = [
    { id: "in1", x1: col[0], y1: mid, x2: col[1], y2: l1[0], w: 1.2 },
    { id: "in2", x1: col[0], y1: mid, x2: col[1], y2: l1[1], w: -1.1 },
    { id: "1", x1: col[1], y1: l1[0], x2: col[2], y2: mid, w: W1 },
    { id: "2", x1: col[1], y1: l1[1], x2: col[2], y2: mid, w: W2 },
    { id: "out", x1: col[2], y1: mid, x2: col[3], y2: mid, w: 1 },
  ];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ overflow: "visible" }}>
      {edges.map((edge) => {
        const isLit = edge.id === highlightEdge;
        const color = edge.w < 0 ? "var(--negative)" : "var(--positive)";
        return (
          <g key={edge.id}>
            {isLit ? (
              <line x1={edge.x1} y1={edge.y1} x2={edge.x2} y2={edge.y2} stroke="var(--highlight)" strokeOpacity={0.35} strokeWidth={big ? 12 : 8} strokeLinecap="round" />
            ) : null}
            <line x1={edge.x1} y1={edge.y1} x2={edge.x2} y2={edge.y2} stroke={color} strokeWidth={(big ? 1.2 : 0.8) + Math.abs(edge.w) * (big ? 3.4 : 1.8)} strokeOpacity={0.85} />
          </g>
        );
      })}
      {bubbleOnEdge ? (
        <g>
          <circle cx={(col[1] + col[2]) / 2} cy={(l1[0] + mid) / 2} r={7} fill="var(--positive)" stroke="var(--surface)" strokeWidth={2} />
          <Bubble x={(col[1] + col[2]) / 2} y={(l1[0] + mid) / 2 - 8} color="var(--positive)">+0.8</Bubble>
        </g>
      ) : null}
      <rect x={col[0] - r} y={mid - r} width={2 * r} height={2 * r} rx={2} fill="var(--surface)" stroke="var(--line)" strokeWidth={1.5} />
      {l1.map((y) => (
        <circle key={y} cx={col[1]} cy={y} r={r} fill="var(--surface)" stroke="var(--line)" strokeWidth={1.6} />
      ))}
      {biasRing ? (
        <g>
          <circle cx={col[2]} cy={mid} r={r + 6} fill="none" stroke="var(--bias)" strokeWidth={3} strokeDasharray="14 60" transform={`rotate(-140 ${col[2]} ${mid})`} />
          <circle cx={col[2] - (r + 6) * 0.77} cy={mid - (r + 6) * 0.64} r={4.5} fill="var(--bias)" stroke="var(--surface)" strokeWidth={1.5} />
        </g>
      ) : null}
      <circle cx={col[2]} cy={mid} r={r} fill="var(--highlight)" stroke="var(--line)" strokeWidth={1.6} />
      <circle cx={col[3]} cy={mid} r={r} fill="var(--surface)" stroke="var(--line)" strokeWidth={1.6} />
    </svg>
  );
}

// ── The options ──

function OptionDots() {
  return (
    <div style={styles.mock}>
      <Plot>
        {({ toX, toY, path }) => (
          <>
            <path d={path((x) => W1 * h1(x))} stroke="var(--positive)" strokeWidth={1.5} fill="none" />
            <path d={path((x) => W2 * h2(x))} stroke="var(--negative)" strokeWidth={1.5} fill="none" />
            <path d={path(() => BIAS)} stroke="var(--bias)" strokeWidth={1.5} fill="none" />
            <path d={path(z)} stroke="rgba(31,28,24,0.4)" strokeWidth={1.2} fill="none" />
            <path d={path((x) => relu(z(x)))} stroke="var(--line)" strokeWidth={2.4} fill="none" />
            <Dot x={toX(1)} y={toY(W1 * h1(1))} color="var(--positive)" ring />
            <Bubble x={toX(1)} y={toY(W1 * h1(1)) - 8} color="var(--positive)">+0.8</Bubble>
            <Dot x={toX(-1)} y={toY(W2 * h2(-1))} color="var(--negative)" />
            <Dot x={toX(-1.12)} y={toY(BIAS)} color="var(--bias)" />
          </>
        )}
      </Plot>
      <MiniMap highlightEdge="1" />
    </div>
  );
}

function OptionFormula() {
  const pill = (text, color, hovered = false) => (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "0.05rem 0.45rem",
        margin: "0 0.15rem",
        borderRadius: 999,
        border: `1.5px solid ${color}`,
        background: hovered ? color : "transparent",
        color: hovered ? "var(--surface)" : color,
        fontWeight: 700,
        cursor: "ew-resize",
        boxShadow: hovered ? `0 0 0 4px color-mix(in srgb, ${color} 25%, transparent)` : "none",
      }}
    >
      {text}
    </span>
  );
  return (
    <div style={{ display: "grid", gap: "0.8rem", justifyItems: "start" }}>
      <div style={{ fontSize: "1.05rem", display: "flex", alignItems: "center", flexWrap: "wrap" }}>
        {math("z =")}
        {pill("+0.8", "var(--positive)", true)}
        {math("h_1")}
        {pill("−0.7", "var(--negative)")}
        {math("h_2")}
        {pill("−0.25", "var(--bias)")}
        <span style={{ marginLeft: "0.8rem", color: "#4d473f" }}>⟵ drag a number sideways</span>
      </div>
      <div style={styles.mock}>
        <Plot>
          {({ path }) => (
            <>
              <path d={path((x) => W1 * h1(x))} stroke="var(--positive)" strokeWidth={1.8} fill="none" />
              <path d={path(z)} stroke="rgba(31,28,24,0.4)" strokeWidth={1.2} fill="none" />
              <path d={path((x) => relu(z(x)))} stroke="var(--line)" strokeWidth={2.4} fill="none" />
            </>
          )}
        </Plot>
        <MiniMap highlightEdge="1" />
      </div>
    </div>
  );
}

function OptionMap() {
  return (
    <div style={styles.mock}>
      <MiniMap width={330} big highlightEdge="1" biasRing bubbleOnEdge />
      <Plot size={170}>
        {({ path }) => (
          <>
            <path d={path(z)} stroke="rgba(31,28,24,0.4)" strokeWidth={1.2} fill="none" />
            <path d={path((x) => relu(z(x)))} stroke="var(--line)" strokeWidth={2.4} fill="none" />
          </>
        )}
      </Plot>
    </div>
  );
}

function Thumb({ fn, label }) {
  return (
    <div style={{ display: "grid", gap: "0.25rem", justifyItems: "center" }}>
      <div style={{ padding: 4, border: "1.5px solid rgba(31,28,24,0.3)", borderRadius: 8, background: "var(--surface)", cursor: "grab" }}>
        <Plot size={84}>
          {({ path }) => <path d={path(fn)} stroke="var(--line)" strokeWidth={1.8} fill="none" />}
        </Plot>
      </div>
      <span style={{ fontSize: "0.7rem", color: "#4d473f" }}>{label}</span>
    </div>
  );
}

function OptionStack() {
  return (
    <div style={styles.mock}>
      <div style={{ display: "grid", gap: "0.6rem" }}>
        <Thumb fn={h1} label="Layer 1, Neuron 1" />
        <Thumb fn={h2} label="Layer 1, Neuron 2" />
      </div>
      <svg width={40} height={60} style={{ alignSelf: "center" }}>
        <path d="M4 30 H32 M26 24 L32 30 L26 36" stroke="var(--line)" strokeWidth={1.4} fill="none" />
      </svg>
      <Plot>
        {({ toX, toY, path }) => {
          const band = (fn, base) => {
            let top = "";
            let bottom = "";
            for (let k = 0; k <= 80; k += 1) {
              const x = -EXTENT + (k / 80) * 2 * EXTENT;
              top += `${k === 0 ? "M" : "L"}${toX(x).toFixed(1)},${toY(base(x) + fn(x)).toFixed(1)}`;
            }
            for (let k = 80; k >= 0; k -= 1) {
              const x = -EXTENT + (k / 80) * 2 * EXTENT;
              bottom += `L${toX(x).toFixed(1)},${toY(base(x)).toFixed(1)}`;
            }
            return `${top}${bottom}Z`;
          };
          return (
            <>
              <path d={band((x) => W1 * h1(x), () => BIAS)} fill="var(--positive)" fillOpacity={0.22} />
              <path d={band((x) => W2 * h2(x), (x) => BIAS + W1 * h1(x))} fill="var(--negative)" fillOpacity={0.22} />
              <path d={path(() => BIAS)} stroke="var(--bias)" strokeWidth={2} fill="none" />
              <Dot x={toX(-1.12)} y={toY(BIAS)} color="var(--bias)" />
              <path d={path(z)} stroke="var(--line)" strokeWidth={2.2} fill="none" />
            </>
          );
        }}
      </Plot>
    </div>
  );
}

const OPTIONS = [
  {
    name: "A. Drag dots on the neuron's graph",
    Mock: OptionDots,
    how: "Pick a neuron on the map. Its graph shows each input's share as a thin line (green or red, by its weight's sign) and its bias as an orange line, each with one dot. Drag a dot up or down to change that one number; the black line is their sum, and the thick line is what ReLU makes of it.",
    good: "You see the weighted sum being built on the graph itself, and the dot you drag lights up its line on the map.",
    watch: "With many inputs, the graph gets busy with lines and dots.",
  },
  {
    name: "B. Drag the numbers in the neuron's formula",
    Mock: OptionFormula,
    how: "Pick a neuron. Its formula sits above its graph, with every weight and the bias as a colored number you drag sideways. Hovering a number shows its share on the graph and lights up its line on the map.",
    good: "The clearest link to the math: what you drag is literally a number in z = w₁h₁ + w₂h₂ + b. No guessing which thing on the graph moves.",
    watch: "Puts a formula on screen (more text than the other sandboxes), and the shape changes indirectly.",
  },
  {
    name: "C. Drag the lines on the network map",
    Mock: OptionMap,
    how: "The map gets big and becomes the controller: drag a line (a weight) to change it, and drag the orange handle on a neuron's ring to change its bias. The picked neuron's graph beside it updates as you go.",
    good: "Matches the textbook picture of a network: weights live on the connections, biases on the neurons.",
    watch: "Dragging a line doesn't show the shape it makes, so the link to the graph is one step removed.",
  },
  {
    name: "D. Stack the layer before it",
    Mock: OptionStack,
    how: "The previous layer's neurons sit beside the graph as small cards. Drag a card onto the graph to add it, then drag its stripe up or down to scale it (its weight). The orange baseline is the bias. The graph is the stack.",
    good: "Closest to “stack shapes on top of each other”: you literally pile up the layer before.",
    watch: "Most new UI to build and learn, and stacked bands get hard to read past three inputs.",
  },
];

const FIXES = [
  "One look for everything draggable: a round dot with a soft ring. Nothing else on screen moves when dragged; neurons and lines are only ever clicked (to pick).",
  "A small bubble with the value (+0.8) while dragging, and the cursor turns into an up-down arrow over any dot.",
  "Linked highlights: hovering a dot, a number, or a map line lights up the same weight in all three places.",
  "The picked neuron stays cyan on the map and its name sits on the graph's tooltip, so it's always clear whose weights you're changing.",
];

export default function BuildUxPage() {
  return (
    <main style={styles.page}>
      <h1 style={styles.title}>Setting weights by hand: four ways</h1>
      <p style={styles.intro}>
        Every option is a real network: each neuron adds up its inputs, each times its weight, plus its bias, then passes the
        total through the activation, and you pick a neuron on the map to work on it. They differ only in what you drag. Each
        mockup shows the same moment: Layer 2, Neuron 1 is picked and is being given the weight +0.8 on Layer 1, Neuron 1.
      </p>
      {OPTIONS.map(({ name, Mock, how, good, watch }) => (
        <section key={name} style={styles.row}>
          <header style={styles.rowHeader}>
            <h2 style={styles.name}>{name}</h2>
            <p style={styles.note}>{how}</p>
            <p style={styles.note}>
              <strong style={{ color: "var(--positive)" }}>Good:</strong> {good}
            </p>
            <p style={styles.note}>
              <strong style={{ color: "var(--negative)" }}>Watch out:</strong> {watch}
            </p>
          </header>
          <Mock />
        </section>
      ))}
      <section style={{ ...styles.row, gridTemplateColumns: "1fr" }}>
        <h2 style={styles.name}>Fixes that help whichever we pick</h2>
        <ul style={{ margin: 0, paddingLeft: "1.2rem", display: "grid", gap: "0.35rem", maxWidth: "52rem" }}>
          {FIXES.map((fix) => (
            <li key={fix} style={styles.note}>
              {fix}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

const styles = {
  page: {
    position: "relative",
    zIndex: 1,
    minHeight: "100vh",
    padding: "2.5rem clamp(1rem, 4vw, 3rem) 4rem",
    background: "#f7f3ea",
    color: "#1c1a17",
    fontFamily: "var(--font-body)",
  },
  title: { margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "2.6rem" },
  intro: { margin: "0.4rem 0 1.5rem", maxWidth: "52rem", color: "#4d473f", lineHeight: 1.45 },
  row: {
    display: "grid",
    gridTemplateColumns: "22rem 1fr",
    gap: "2rem",
    alignItems: "center",
    padding: "1.4rem 0",
    borderTop: "1.5px solid rgba(31, 28, 24, 0.18)",
  },
  rowHeader: { display: "grid", gap: "0.45rem" },
  name: { margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "1.45rem" },
  note: { margin: 0, fontSize: "0.86rem", lineHeight: 1.45, color: "#4d473f" },
  mock: { display: "flex", alignItems: "center", gap: "1.6rem" },
};
