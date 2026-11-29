"use client";

// Dev page for choosing how the word "weight" is colored in tooltips, where a
// weight can be either sign (green adds, red subtracts). Each option is shown
// in a tooltip at its real size and enlarged.

import React from "react";

const OPTIONS = [
  { id: "diag-red-green", name: "Diagonal, red top-left", note: "Current. Red in the top-left half, green in the bottom-right." },
  { id: "diag-green-red", name: "Diagonal, green top-left", note: "The same split, flipped: green top-left, red bottom-right." },
  { id: "horiz-red-green", name: "Horizontal, red on top", note: "Split across the middle: red top half, green bottom half." },
  { id: "horiz-green-red", name: "Horizontal, green on top", note: "Green top half, red bottom half." },
  { id: "vert-red-green", name: "Vertical, red then green", note: "Left half red, right half green." },
  { id: "pulse", name: "Fading back and forth", note: "The whole word eases from red to green and back, every few seconds." },
  { id: "sweep", name: "Sweeping", note: "A soft red-to-green band slides across the word, over and over." },
];

const CSS = `
.ww-tip {
  --tip-positive: color-mix(in srgb, var(--positive) 70%, var(--surface));
  --tip-negative: color-mix(in srgb, var(--negative) 72%, var(--surface));
  display: inline-block;
  max-width: 17rem;
  padding: 0.5rem 0.65rem;
  border-radius: 0.4rem;
  background: var(--text);
  color: var(--surface);
  font-family: var(--font-body);
  font-size: 0.72rem;
  line-height: 1.38;
}
.ww-tip.is-large { font-size: 2.6rem; max-width: none; padding: 0.5rem 1.1rem; justify-self: start; }
.ww-word { font-weight: 700; }
.ww-word.diag-red-green, .ww-word.diag-green-red, .ww-word.horiz-red-green,
.ww-word.horiz-green-red, .ww-word.vert-red-green, .ww-word.sweep {
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.ww-word.diag-red-green { background-image: linear-gradient(to bottom right, var(--tip-negative) 50%, var(--tip-positive) 50%); }
.ww-word.diag-green-red { background-image: linear-gradient(to bottom right, var(--tip-positive) 50%, var(--tip-negative) 50%); }
.ww-word.horiz-red-green { background-image: linear-gradient(to bottom, var(--tip-negative) 50%, var(--tip-positive) 50%); }
.ww-word.horiz-green-red { background-image: linear-gradient(to bottom, var(--tip-positive) 50%, var(--tip-negative) 50%); }
.ww-word.vert-red-green { background-image: linear-gradient(to right, var(--tip-negative) 50%, var(--tip-positive) 50%); }
.ww-word.pulse { animation: ww-pulse 3.2s ease-in-out infinite; }
@keyframes ww-pulse {
  0%, 100% { color: var(--tip-negative); }
  50% { color: var(--tip-positive); }
}
.ww-word.sweep {
  background-image: linear-gradient(to right, var(--tip-negative) 0%, var(--tip-positive) 33%, var(--tip-negative) 66%, var(--tip-positive) 100%);
  background-size: 300% 100%;
  animation: ww-sweep 4s linear infinite;
}
@keyframes ww-sweep {
  from { background-position: 0% 0; }
  to { background-position: 100% 0; }
}
`;

function Sentence({ option, large = false }) {
  return (
    <span className={`ww-tip${large ? " is-large" : ""}`}>
      {large ? null : "This neuron adds up everything feeding into it, each times its "}
      <span className={`ww-word ${option}`}>weight</span>
      {large ? null : ", plus a bias."}
    </span>
  );
}

export default function WeightWordPage() {
  return (
    <main style={styles.page}>
      <style>{CSS}</style>
      <h1 style={styles.title}>Coloring the word “weight”</h1>
      <p style={styles.intro}>
        A weight can add (green) or subtract (red), so the word carries both colors. Each option is
        shown in a tooltip at its real size, then enlarged. The animated ones need to be seen live.
      </p>
      {OPTIONS.map((option) => (
        <section key={option.id} style={styles.row}>
          <header style={styles.rowHeader}>
            <h2 style={styles.name}>{option.name}</h2>
            <p style={styles.note}>{option.note}</p>
          </header>
          <Sentence option={option.id} />
          <Sentence option={option.id} large />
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
    padding: "2.5rem clamp(1rem, 4vw, 3rem) 4rem",
    background: "#f7f3ea",
    color: "#1c1a17",
    fontFamily: "var(--font-body)",
  },
  title: { margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "2.6rem" },
  intro: { margin: "0.4rem 0 1.5rem", maxWidth: "44rem", color: "#4d473f" },
  row: {
    display: "grid",
    gridTemplateColumns: "15rem 19rem auto",
    gap: "1.5rem",
    alignItems: "center",
    padding: "0.9rem 0",
    borderTop: "1.5px solid rgba(31, 28, 24, 0.18)",
  },
  rowHeader: { display: "grid", gap: "0.3rem" },
  name: { margin: 0, fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "1.4rem" },
  note: { margin: 0, fontSize: "0.8rem", lineHeight: 1.4, color: "#4d473f" },
};
