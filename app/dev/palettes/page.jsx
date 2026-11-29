"use client";

// Dev page for comparing class color pairs in the Folding Space sandbox. It
// renders the sandbox's two views with its own drawing code, once per pair,
// from the same trained network, so only the colors differ.

import React, { useEffect, useMemo, useRef } from "react";
import { DATASETS, DATASET_IDS, createModel, createRng, trainSteps } from "../../../src/sandboxes/foldNet";
import { drawInputSpace, drawNeuronSurface } from "../../../src/sandboxes/foldRender";

const PALETTES = [
  {
    name: "Gold / Teal",
    note: "Current. Gold is faint on cream (1.9:1) and the teal is close to gray.",
    classA: "#e3a72f",
    classB: "#2f8c99",
  },
  {
    name: "Amber / Indigo",
    note: "Passes every check; amber is still lightish on cream (2.2:1).",
    classA: "#d99a1e",
    classB: "#4058a8",
  },
  {
    name: "Ochre / Blue",
    note: "Passes every check; the darker ochre holds up better (2.8:1).",
    classA: "#c08a1a",
    classB: "#2f6db5",
  },
  {
    name: "Mustard / Plum",
    note: "Passes every check; warm and earthy, close to the site's palette.",
    classA: "#c9971a",
    classB: "#7a4f9a",
  },
  {
    name: "Plum / Sky Blue",
    note: "No yellow at all; both are 3:1 or better on cream. Colorblind separation is borderline but fine with outlined dots.",
    classA: "#7a4f9a",
    classB: "#2f86b5",
  },
];

const EXTENT = 1.2;
const VIEW = { yaw: -0.22, elevation: 0.62 };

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
          selected: { layer: 0, index: 0 },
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
          selected: { layer: 0, index: 0 },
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
          {[palette.classA, palette.classB].map((hex) => (
            <span key={hex} style={styles.swatch}>
              <i style={{ ...styles.chip, background: hex }} />
              {hex}
            </span>
          ))}
        </div>
        <p style={styles.note}>{palette.note}</p>
      </header>
      <div style={styles.views}>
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
      <h1 style={styles.title}>Class color pairs</h1>
      <p style={styles.intro}>
        Folding Space drawn with its own renderer, same trained network, only the two class colors
        change. Coral stays the selected-neuron color in every option.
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
  canvas: { width: "min(28vw, 300px)", aspectRatio: "1", display: "block" },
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
