"use client";

// Dev page for comparing selected-neuron (highlight) colors in the Folding
// Space sandbox. It renders the network map and the sandbox's two views with
// the sandbox's own code, once per color, from the same trained network, so
// only the highlight differs. The weight lines use the site's green and red.

import React, { useEffect, useMemo, useRef } from "react";
import { DATASETS, DATASET_IDS, createModel, createRng, trainSteps } from "../../../src/sandboxes/foldNet";
import { drawInputSpace, drawNeuronSurface } from "../../../src/sandboxes/foldRender";
import { NetworkDiagram } from "../../../src/sandboxes/FoldingSandbox";

const PALETTES = [
  {
    name: "Coral",
    note: "Current. Too close to the new red of negative weights.",
    highlight: "#d1495b",
  },
  {
    name: "Sky blue",
    note: "Recommended. Clear of amber, plum, green and red, for colorblind readers too, and 3:1 or better on paper.",
    highlight: "#3a8fd6",
  },
  {
    name: "Cyan",
    note: "Passes every check, slightly lighter on paper (2.95:1). Furthest from plum.",
    highlight: "#1a9bb8",
  },
  {
    name: "Cobalt",
    note: "Passes every check; the deepest blue, so it sits closest to plum.",
    highlight: "#2a7de1",
  },
];

const EXTENT = 1.2;
const VIEW = { yaw: -0.22, elevation: 0.62 };
const SELECTED = { layer: 0, index: 0 };
const NO_OFF_NEURONS = new Set();

function PalettePreview({ palette, model, points }) {
  const surfaceRef = useRef(null);
  const planeRef = useRef(null);

  useEffect(() => {
    const draw = () => {
      if (surfaceRef.current) {
        drawNeuronSurface(surfaceRef.current, {
          model,
          points,
          extent: EXTENT,
          selected: SELECTED,
          foldT: 1,
          ...VIEW,
          palette,
        });
      }
      if (planeRef.current) {
        drawInputSpace(planeRef.current, {
          model,
          points,
          extent: EXTENT,
          selected: SELECTED,
          fieldCanvas: document.createElement("canvas"),
          palette,
        });
      }
    };
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [model, points, palette]);

  return (
    <section style={styles.row}>
      <header style={styles.rowHeader}>
        <h2 style={styles.name}>{palette.name}</h2>
        <div style={styles.swatches}>
          <span style={styles.swatch}>
            <i style={{ ...styles.chip, background: palette.highlight }} />
            {palette.highlight}
          </span>
        </div>
        <p style={styles.note}>{palette.note}</p>
      </header>
      <div style={styles.views}>
        <div style={{ ...styles.map, "--highlight": palette.highlight }}>
          <NetworkDiagram
            model={model}
            selected={SELECTED}
            offNeurons={NO_OFF_NEURONS}
            onSelect={() => {}}
          />
        </div>
        <canvas ref={surfaceRef} style={styles.canvas} />
        <svg viewBox="0 0 40 14" style={styles.arrow} aria-hidden="true">
          <path d="M2 7 H36 M29 1.5 L37 7 L29 12.5" />
        </svg>
        <canvas ref={planeRef} style={styles.canvas} />
      </div>
    </section>
  );
}

export default function PalettesPage() {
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
      <h1 style={styles.title}>Highlight colors</h1>
      <p style={styles.intro}>
        Folding Space drawn with its own code, same trained network, only the selected neuron's
        color changes: its fill in the map and its crease in both views. Weight lines are the new
        green (adds) and red (subtracts), all solid.
      </p>
      {PALETTES.map((palette) => (
        <PalettePreview key={palette.name} palette={palette} model={model} points={points} />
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
    padding: "2.5rem clamp(1rem, 4vw, 3rem) 4rem",
    background: "#f7f3ea",
    color: "#1c1a17",
    fontFamily: "var(--font-body)",
  },
  title: { margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "2.6rem" },
  intro: { margin: "0.4rem 0 2rem", maxWidth: "44rem", color: "#4d473f" },
  row: {
    display: "grid",
    gridTemplateColumns: "minmax(12rem, 16rem) 1fr",
    gap: "1.5rem",
    alignItems: "center",
    padding: "1.25rem 0",
    borderTop: "1.5px solid rgba(31, 28, 24, 0.18)",
  },
  rowHeader: { display: "grid", gap: "0.45rem" },
  name: { margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "1.6rem" },
  swatches: { display: "flex", gap: "0.9rem", fontSize: "0.8rem", fontWeight: 600 },
  swatch: { display: "inline-flex", alignItems: "center", gap: "0.35rem" },
  chip: {
    display: "inline-block",
    width: "0.95rem",
    height: "0.95rem",
    borderRadius: "999px",
    border: "1.5px solid #1f1c18",
  },
  note: { margin: 0, fontSize: "0.8rem", lineHeight: 1.4, color: "#4d473f" },
  views: { display: "flex", alignItems: "center", gap: "1.5rem" },
  map: { width: "min(16vw, 200px)", flex: "none" },
  canvas: { width: "min(24vw, 280px)", aspectRatio: "1", display: "block" },
  arrow: {
    width: "2.4rem",
    flex: "none",
    fill: "none",
    stroke: "#1f1c18",
    strokeWidth: 1.6,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    opacity: 0.55,
  },
};
