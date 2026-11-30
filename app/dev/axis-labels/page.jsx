"use client";

// Dev page for comparing how the 3D view's axis labels avoid running into each
// other. It draws the sandbox's 3D view with its own code, once per label
// style and camera angle, from the same trained network.

import React, { useEffect, useMemo, useRef } from "react";
import "katex/dist/katex.min.css";
import { DATASETS, DATASET_IDS, createModel, createRng, trainSteps } from "../../../src/sandboxes/foldNet";
import { drawNeuronSurface } from "../../../src/sandboxes/foldRender";

const STYLES = [
  {
    id: "edges",
    name: "Current",
    note: "x₁ and x₂ beside their edges. Labels can land on the height axis or each other at some angles.",
  },
  {
    id: "edges-halo",
    name: "Halo",
    note: "Same places, but every label gets a paper-colored outline, so lines behind it break around the text.",
  },
  {
    id: "corner",
    name: "Corner axes",
    note: "Like a classic 3D plot: x₁, x₂ and the height all start at the 0 corner, each labelled at its own far tip.",
  },
  {
    id: "corner-halo",
    name: "Corner axes + halo",
    note: "Corner axes, plus the halo for the rare angles where a label still meets a line.",
  },
];

// The default view, the angle from the screenshot (x₂ on the height axis),
// and two more turns.
const ANGLES = [
  { yaw: -0.22, elevation: 0.62, name: "Default" },
  { yaw: 0.45, elevation: 0.32, name: "Low, turned right" },
  { yaw: -0.9, elevation: 0.45, name: "Turned left" },
  { yaw: 0.8, elevation: 1.05, name: "From above" },
];

// Sized like the sandbox's 3D view: the sheet's square is SQUARE px wide.
const SQUARE = 180;
const MARGIN = 26;
const VIEW_WIDTH = SQUARE * 1.4143 + 2 * MARGIN;
const VIEW_HEIGHT = SQUARE * 1.5788 + 2 * MARGIN;
const EXTENT = 1.2;

function View({ model, points, axisStyle, angle }) {
  const ref = useRef(null);
  useEffect(() => {
    let isCurrent = true;
    const draw = () => {
      if (!isCurrent || !ref.current) return;
      drawNeuronSurface(ref.current, {
        model,
        points,
        extent: EXTENT,
        selected: { layer: 0, index: 0 },
        foldT: 1,
        yaw: angle.yaw,
        elevation: angle.elevation,
        unitScale: SQUARE / 2,
        axisStyle,
      });
    };
    draw();
    Promise.all([
      document.fonts.load("italic 15px KaTeX_Math"),
      document.fonts.load("15px KaTeX_Main"),
    ]).then(draw);
    return () => {
      isCurrent = false;
    };
  }, [model, points, axisStyle, angle]);
  return <canvas ref={ref} style={{ width: VIEW_WIDTH, height: VIEW_HEIGHT, display: "block" }} />;
}

export default function AxisLabelsPage() {
  const points = useMemo(
    () => DATASETS.xor.generate(createRng(7 + DATASET_IDS.indexOf("xor"))),
    []
  );
  const model = useMemo(() => {
    const trained = createModel({ depth: 2, width: 4, activation: "relu", seed: 1 });
    for (let step = 0; step < 1200; step += 10) {
      if (trainSteps(trained, points, 10, 0.03) < 0.01) break;
    }
    return trained;
  }, [points]);

  return (
    <main style={styles.page}>
      <h1 style={styles.title}>Axis label options</h1>
      <p style={styles.intro}>
        The 3D view drawn with its own code, same trained network (Layer 1, Neuron 1, folded), at
        four angles. Only the way the axis labels are placed changes from row to row.
      </p>
      <div style={styles.headerRow}>
        <span />
        {ANGLES.map((angle) => (
          <span key={angle.name} style={styles.angleName}>
            {angle.name}
          </span>
        ))}
      </div>
      {STYLES.map((style) => (
        <section key={style.id} style={styles.row}>
          <header style={styles.rowHeader}>
            <h2 style={styles.name}>{style.name}</h2>
            <p style={styles.note}>{style.note}</p>
          </header>
          {ANGLES.map((angle) => (
            <View key={angle.name} model={model} points={points} axisStyle={style.id} angle={angle} />
          ))}
        </section>
      ))}
    </main>
  );
}

const styles = {
  page: {
    // Above the site's fixed background layer (body::before in Navbar.css).
    position: "relative",
    zIndex: 1,
    minHeight: "100vh",
    padding: "2.5rem clamp(1rem, 3vw, 2.5rem) 4rem",
    background: "#f7f3ea",
    color: "#1c1a17",
    fontFamily: "var(--font-body)",
  },
  title: { margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "2.6rem" },
  intro: { margin: "0.4rem 0 1.5rem", maxWidth: "46rem", color: "#4d473f" },
  headerRow: {
    display: "grid",
    gridTemplateColumns: `12rem repeat(${ANGLES.length}, ${VIEW_WIDTH}px)`,
    gap: "0.5rem",
    fontSize: "0.75rem",
    fontWeight: 700,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    color: "#7d7466",
  },
  angleName: { textAlign: "center" },
  row: {
    display: "grid",
    gridTemplateColumns: `12rem repeat(${ANGLES.length}, ${VIEW_WIDTH}px)`,
    gap: "0.5rem",
    alignItems: "center",
    padding: "0.5rem 0",
    borderTop: "1.5px solid rgba(31, 28, 24, 0.18)",
  },
  rowHeader: { display: "grid", gap: "0.4rem" },
  name: { margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "1.5rem" },
  note: { margin: 0, fontSize: "0.78rem", lineHeight: 1.4, color: "#4d473f" },
};
