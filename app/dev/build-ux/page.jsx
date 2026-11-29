"use client";

// Dev page for choosing how learners set a real network's weights and biases
// by hand in Hands-On 2: each option is a working prototype inside a replica
// of the sandbox (see prototypes.jsx).

import React from "react";
import { FORMULA_CSS, OptionDots, OptionFormula, OptionMap, OptionStack, styles } from "./prototypes";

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

