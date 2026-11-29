"use client";

// Dev page for choosing Hands-On 2's layout. Every option is the A + B way of
// setting weights (dots on the graph and a formula you drag numbers in),
// working on a real network inside a replica of the sandbox; they differ only
// in where the map, the graph, the formula and the number line sit.

import React from "react";
import {
  DotsGraph,
  FORMULA_CSS,
  Formula,
  NetMap,
  NumberLine,
  OptionDots,
  SandboxReplica,
  styles,
  useNet,
} from "../build-ux/prototypes";

// 1. The map stays in its corner, the graph has the left half to itself, and
// the formula moves right, above the number line.
function FormulaBesideAnswer() {
  const api = useNet();
  return (
    <SandboxReplica
      api={api}
      left={<DotsGraph api={api} size={224} />}
      right={
        <div style={{ display: "grid", gap: 64, justifyItems: "center" }}>
          <Formula api={api} />
          <NumberLine api={api} width={224} />
        </div>
      }
    />
  );
}

// 2. Three columns, cause to effect: the network (pick a neuron), the picked
// neuron (its graph and formula), and the network's answer.
function ThreeColumns() {
  const api = useNet();
  return (
    <SandboxReplica
      api={api}
      map={null}
      columns={[
        <NetMap key="map" api={api} width={210} height={200} big />,
        <div key="neuron" style={{ display: "grid", justifyItems: "center" }}>
          <DotsGraph api={api} size={176} />
          <div style={{ marginTop: 36 }}>
            <Formula api={api} />
          </div>
        </div>,
        <NumberLine key="answer" api={api} width={176} />,
      ]}
    />
  );
}

// 3. What you set on the left (the network and the picked neuron's formula),
// what it makes on the right (the graph, with the number line right under it
// sharing its x₁ axis).
function SetLeftSeeRight() {
  const api = useNet();
  return (
    <SandboxReplica
      api={api}
      map={null}
      left={
        <div style={{ display: "grid", gap: 44, justifyItems: "center" }}>
          <NetMap api={api} width={260} height={170} big />
          <Formula api={api} />
        </div>
      }
      right={
        <div style={{ display: "grid", gap: 42, justifyItems: "center" }}>
          <DotsGraph api={api} size={204} hideAxis />
          <NumberLine api={api} width={204} />
        </div>
      }
    />
  );
}

const LAYOUTS = [
  {
    name: "Now",
    Proto: () => <OptionDots withFormula />,
    how: "For reference: the map in the corner, the graph and formula stacked on the left, the number line alone on the right.",
  },
  {
    name: "1. Formula beside the answer",
    Proto: FormulaBesideAnswer,
    how: "The graph gets the left half to itself, with room around its labels. The formula moves right, above the number line, so both halves carry weight.",
  },
  {
    name: "2. Three columns: network, neuron, answer",
    Proto: ThreeColumns,
    how: "The map leaves the corner and becomes the first column, bigger and easier to click. Left to right: pick a neuron, shape it, see the answer.",
  },
  {
    name: "3. Set on the left, see on the right",
    Proto: SetLeftSeeRight,
    how: "Everything you set sits left (the map and the formula), everything it makes sits right (the graph with the number line under it, lined up on the same x₁).",
  },
];

export default function BuildLayoutPage() {
  return (
    <main style={styles.page}>
      <style>{FORMULA_CSS}</style>
      <h1 style={styles.title}>Hands-On 2 layouts</h1>
      <p style={styles.intro}>
        Each is the A + B way of setting weights (drag the dots on the graph, or drag a number in the formula) on a real
        network, inside the sandbox. Only the arrangement differs. Everything works: pick neurons on the map, use the control
        bar, and try to get Middle to 100%.
      </p>
      {LAYOUTS.map(({ name, Proto, how }) => (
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
