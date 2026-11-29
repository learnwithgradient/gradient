// The checklist for each Folding Space hands-on. Learners don't tick these:
// each task has a test, and it's done once its test has passed for
// TASK_HOLD_MS straight (see src/engine/lessonTasks.js). Every task here has
// been checked to be possible within the sandbox's limits.
//
// A test gets the sandbox's report:
//   datasetId, activationId  what's chosen in the control bar
//   accuracy                 0 to 1 (null before training has a result)
//   widths                   neurons in each hidden layer
//   offNeurons               hidden neurons that are off everywhere, "l:i"
//   picked                   { layer, index } of the neuron being looked at
//   net                      the hand-set weights ([{ W, b }]), when built by hand
//
// Easy ones come first (a dataset to 99% with a given activation), then the
// ones that take some thought.

const SOLVED = 0.99;

const solves = (datasetId, activationId = null) => (report) =>
  report.datasetId === datasetId &&
  (activationId === null || report.activationId === activationId) &&
  report.accuracy !== null &&
  report.accuracy >= SOLVED;

const isPickedOff = (report) => report.offNeurons.includes(`${report.picked.layer}:${report.picked.index}`);

// A neuron that's off everywhere even though something comes into it.
const hasOffNeuronWithWeights = (report) =>
  report.offNeurons.some((key) => {
    const [layer, index] = key.split(":").map(Number);
    return report.net[layer].W[index].some((weight) => Math.abs(weight) >= 0.005);
  });

const totalNeurons = (report) => report.widths.reduce((sum, width) => sum + width, 0);

// A Layer 1 neuron whose crease runs straight up and down inside the grid:
// x₁ alone sets where it is (x₂'s weight is 0).
const hasUprightCrease = (report) =>
  report.activationId !== "none" &&
  report.net[0].W.some(
    ([w1, w2], i) => Math.abs(w1) >= 0.1 && Math.abs(w2) < 0.005 && Math.abs(report.net[0].b[i] / w1) < 1.2
  );

export const FOLD_TASKS = {
  // Hands-On 1: an activation and its slope (SlopeSandbox reports the
  // activation, the dot's z, and the slope there).
  slope: [
    {
      id: "sigmoid-steepest",
      text: "Find the steepest spot on Sigmoid",
      test: (report) => report.activationId === "sigmoid" && report.slope >= 0.245,
    },
    {
      id: "sigmoid-flat",
      text: "Find a spot where Sigmoid is almost flat",
      test: (report) => report.activationId === "sigmoid" && report.slope < 0.02,
    },
    {
      id: "tanh-one",
      text: "Find where Tanh's slope is 1",
      test: (report) => report.activationId === "tanh" && report.slope >= 0.99,
    },
    {
      id: "relu-zero",
      text: "Find a spot where ReLU's slope is 0",
      test: (report) => report.activationId === "relu" && report.slope === 0,
    },
    {
      id: "negative-slope",
      text: "Find an activation with a negative slope",
      test: (report) => report.slope < -0.01,
    },
  ],

  // Hands-On 2: one input, trains itself.
  line: [
    { id: "split-none", text: "Get Split to 99% with no activation function", test: solves("split", "none") },
    { id: "middle-relu", text: "Get Middle to 99% with ReLU", test: solves("middle", "relu") },
    { id: "middle-tanh", text: "Get Middle to 99% with Tanh", test: solves("middle", "tanh") },
    { id: "stripes-relu", text: "Get Stripes to 99% with ReLU", test: solves("stripes", "relu") },
    {
      id: "pick-off",
      text: "Find and click a neuron that's off everywhere",
      test: isPickedOff,
    },
  ],

  // Hands-On 3: one input, built by hand.
  "build-line": [
    { id: "split-none", text: "Get Split to 99% with no activation function", test: solves("split", "none") },
    { id: "middle-relu", text: "Get Middle to 99% with ReLU", test: solves("middle", "relu") },
    { id: "middle-tanh", text: "Get Middle to 99% with Tanh", test: solves("middle", "tanh") },
    {
      id: "off-with-weights",
      text: "Turn a ReLU neuron off everywhere without zeroing its weights",
      test: hasOffNeuronWithWeights,
    },
    { id: "stripes", text: "Get Stripes to 99%", test: solves("stripes") },
    {
      id: "stripes-two-wide",
      text: "Get Stripes to 99% with at most two neurons per layer",
      test: (report) => solves("stripes")(report) && report.widths.every((width) => width <= 2),
    },
    {
      id: "middle-one-neuron",
      text: "Get Middle to 99% with a single neuron",
      test: (report) => solves("middle")(report) && totalNeurons(report) === 1,
    },
  ],

  // Hands-On 4: two inputs, trains itself.
  plane: [
    { id: "split-none", text: "Get Split to 99% with no activation function", test: solves("split", "none") },
    { id: "xor-relu", text: "Get XOR to 99% with ReLU", test: solves("xor", "relu") },
    { id: "circle-tanh", text: "Get Circle to 99% with Tanh", test: solves("circle", "tanh") },
    { id: "spiral", text: "Get Spiral to 99%", test: solves("spiral") },
    {
      id: "circle-three",
      text: "Get Circle to 99% with one layer of three neurons",
      test: (report) => solves("circle")(report) && report.widths.length === 1 && report.widths[0] <= 3,
    },
  ],

  // Hands-On 5: two inputs, built by hand.
  "build-plane": [
    { id: "split-none", text: "Get Split to 99% with no activation function", test: solves("split", "none") },
    { id: "split-relu", text: "Get Split to 99% with ReLU", test: solves("split", "relu") },
    {
      id: "upright-crease",
      text: "Make a neuron's crease run straight up and down",
      test: hasUprightCrease,
    },
    { id: "xor-relu", text: "Get XOR to 99% with ReLU", test: solves("xor", "relu") },
    { id: "circle-relu", text: "Get Circle to 99% with ReLU", test: solves("circle", "relu") },
    {
      id: "off-with-weights",
      text: "Turn a ReLU neuron off across the whole grid without zeroing its weights",
      test: hasOffNeuronWithWeights,
    },
    { id: "xor-tanh", text: "Get XOR to 99% with Tanh", test: solves("xor", "tanh") },
    {
      id: "circle-three",
      text: "Get Circle to 99% with only three neurons",
      test: (report) => solves("circle")(report) && totalNeurons(report) <= 3,
    },
  ],
};
