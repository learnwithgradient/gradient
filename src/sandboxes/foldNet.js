// A tiny fully connected network for the Folding Space sandboxes.
// Inputs are 2D points (the plane) or single numbers (the line), every hidden
// layer uses the same activation, and the output is one logit (> 0 means
// class A). Plain typed arrays keep it fast enough to train and to evaluate on
// a grid every animation frame.

export function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng) {
  const u = Math.max(rng(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

export const sigmoid = (z) => 1 / (1 + Math.exp(-z));

const GELU_K = Math.sqrt(2 / Math.PI);

const softplus = (z) => (z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z)));

// `creases`: the activation has a sharp corner, so it cuts input space into
// countable flat (linear) regions.
export const ACTIVATIONS = {
  none: {
    label: "None",
    fn: (z) => z,
    grad: () => 1,
    creases: false,
    isLinear: true,
  },
  relu: {
    label: "ReLU",
    fn: (z) => (z > 0 ? z : 0),
    grad: (z) => (z > 0 ? 1 : 0),
    creases: true,
  },
  leaky: {
    label: "Leaky ReLU",
    fn: (z) => (z > 0 ? z : 0.1 * z),
    grad: (z) => (z > 0 ? 1 : 0.1),
    creases: true,
  },
  tanh: {
    label: "Tanh",
    fn: Math.tanh,
    grad: (z) => {
      const t = Math.tanh(z);
      return 1 - t * t;
    },
    creases: false,
  },
  sigmoid: {
    label: "Sigmoid",
    fn: sigmoid,
    grad: (z) => {
      const s = sigmoid(z);
      return s * (1 - s);
    },
    creases: false,
  },
  // GELU, with the usual tanh approximation (JavaScript has no erf). Used by
  // most transformer language models.
  gelu: {
    label: "GELU",
    fn: (z) => 0.5 * z * (1 + Math.tanh(GELU_K * (z + 0.044715 * z ** 3))),
    grad: (z) => {
      const t = Math.tanh(GELU_K * (z + 0.044715 * z ** 3));
      return 0.5 * (1 + t) + 0.5 * z * (1 - t * t) * GELU_K * (1 + 3 * 0.044715 * z * z);
    },
    creases: false,
  },
  // SiLU, also called Swish: z times sigmoid(z). The activation inside SwiGLU.
  silu: {
    label: "SiLU",
    fn: (z) => z * sigmoid(z),
    grad: (z) => {
      const s = sigmoid(z);
      return s * (1 + z * (1 - s));
    },
    creases: false,
  },
};

export const ACTIVATION_IDS = ["none", "relu", "leaky", "tanh", "sigmoid", "gelu", "silu"];

// Labels: 1 = class A, 0 = class B. Coordinates stay inside roughly [-1, 1].
export const DATASETS = {
  split: {
    label: "Split",
    generate(rng) {
      const points = [];
      while (points.length < 160) {
        const x = rng() * 2 - 1;
        const y = rng() * 2 - 1;
        const side = 0.75 * x + 0.66 * y + 0.08;
        if (Math.abs(side) < 0.14) continue;
        points.push({ x, y, label: side > 0 ? 1 : 0 });
      }
      return points;
    },
  },
  xor: {
    label: "XOR",
    generate(rng) {
      const points = [];
      const centers = [
        [0.5, 0.5, 1],
        [-0.5, -0.5, 1],
        [-0.5, 0.5, 0],
        [0.5, -0.5, 0],
      ];
      centers.forEach(([cx, cy, label]) => {
        for (let i = 0; i < 50; i += 1) {
          points.push({ x: cx + gaussian(rng) * 0.16, y: cy + gaussian(rng) * 0.16, label });
        }
      });
      return points;
    },
  },
  circle: {
    label: "Circle",
    generate(rng) {
      const points = [];
      for (let i = 0; i < 200; i += 1) {
        const isInner = i % 2 === 0;
        const r = isInner ? Math.sqrt(rng()) * 0.42 : 0.66 + rng() * 0.3;
        const angle = rng() * Math.PI * 2;
        points.push({ x: r * Math.cos(angle), y: r * Math.sin(angle), label: isInner ? 1 : 0 });
      }
      return points;
    },
  },
  spiral: {
    label: "Spiral",
    generate(rng) {
      const points = [];
      const perArm = 120;
      for (let arm = 0; arm < 2; arm += 1) {
        for (let i = 0; i < perArm; i += 1) {
          const t = i / perArm;
          const r = 0.1 + 0.85 * t;
          // 1.75 turns: two hidden layers often get stuck, four reliably untangle it.
          const angle = t * Math.PI * 3.5 + arm * Math.PI;
          points.push({
            x: r * Math.cos(angle) + gaussian(rng) * 0.02,
            y: r * Math.sin(angle) + gaussian(rng) * 0.02,
            label: arm === 0 ? 1 : 0,
          });
        }
      }
      return points;
    },
  },
};

export const DATASET_IDS = ["split", "xor", "circle", "spiral"];

// Points on a number line, for the one-input sandbox: each point is a single
// number x (y stays 0). Points are spread evenly, one near the middle of each
// of `count` slots, so neighbouring dots never overlap, with a small gap kept
// clear on each side of every place the class changes.
function linePoints(rng, labelAt, count = 22) {
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const x = -1 + ((i + 0.42 + rng() * 0.16) * 2) / count;
    const label = labelAt(x);
    if (label === null) continue;
    points.push({ x, y: 0, label });
  }
  return points;
}

// The class at x, for classes that take turns at each edge starting with
// `first` on the far left, or null inside the gap around a change of class.
function bandsLabel(x, edges, gap, first) {
  if (edges.some((edge) => Math.abs(x - edge) < gap)) return null;
  const crossed = edges.filter((edge) => x > edge).length;
  return crossed % 2 === 0 ? first : 1 - first;
}

export const LINE_DATASETS = {
  // Class A on the left, class B on the right: one cut does it.
  split: {
    label: "Split",
    generate: (rng) => linePoints(rng, (x) => bandsLabel(x, [0.1], 0.07, 1)),
  },
  // Class A in the middle, class B on both sides: it takes two cuts.
  middle: {
    label: "Middle",
    generate: (rng) => linePoints(rng, (x) => bandsLabel(x, [-0.42, 0.42], 0.06, 0)),
  },
  // The classes take turns along the line: four cuts.
  stripes: {
    label: "Stripes",
    generate: (rng) => linePoints(rng, (x) => bandsLabel(x, [-0.6, -0.2, 0.2, 0.6], 0.045, 1)),
  },
};

export const LINE_DATASET_IDS = ["split", "middle", "stripes"];

// ── A network whose weights are set by hand ──
//
// Hands-On 2 and 4: a real, fully connected network the learner sets weight
// by weight, with one input (x₁) or two (x₁ and x₂). net[l] is { W, b } for
// each hidden layer and then the output, with W[i][j] neuron i's weight on
// input j. Parts nobody has touched pass things
// through: Layer 1 starts at zero (the learner builds it), each later hidden
// layer starts as identity (each neuron takes its matching input with weight
// 1, which ReLU passes on unchanged, since what it gets is never below
// zero), and the output starts by adding up the last layer (every weight 1).

function startingWeight(l, i, j, layerCount) {
  if (l === 0) return 0;
  if (l === layerCount - 1) return 1;
  return i === j ? 1 : 0;
}

export function handNet(widths, inputs = 1) {
  const sizes = [inputs, ...widths, 1];
  const count = sizes.length - 1;
  return sizes.slice(1).map((fanOut, l) => ({
    W: Array.from({ length: fanOut }, (_, i) =>
      Array.from({ length: sizes[l] }, (_, j) => startingWeight(l, i, j, count))
    ),
    b: Array(fanOut).fill(0),
  }));
}

export function handWidths(net) {
  return net.slice(0, -1).map((layer) => layer.b.length);
}

// The hand-set network as a model the rest of the sandbox can evaluate, draw
// and show on the map.
export function handNetModel(net, activation) {
  const sizes = [net[0].W[0].length, ...net.map((layer) => layer.b.length)];
  const layers = net.map((layer, l) => {
    const fanIn = sizes[l];
    const fanOut = layer.b.length;
    const W = new Float64Array(fanOut * fanIn);
    layer.W.forEach((row, i) => row.forEach((w, j) => (W[i * fanIn + j] = w)));
    return { fanIn, fanOut, W, b: Float64Array.from(layer.b), z: new Float64Array(fanOut), a: new Float64Array(fanOut) };
  });
  return { sizes, layers, activation, step: 0 };
}

const copyNet = (net) => net.map((layer) => ({ W: layer.W.map((row) => row.slice()), b: layer.b.slice() }));

export function withWeight(net, l, i, j, value) {
  const next = copyNet(net);
  next[l].W[i][j] = value;
  return next;
}

export function withBias(net, l, i, value) {
  const next = copyNet(net);
  next[l].b[i] = value;
  return next;
}

// One more neuron in hidden layer l. It starts with nothing coming in, so
// (with ReLU) it adds nothing until it's given weights; what it feeds starts
// the usual way (the output adds it in).
export function withNeuron(net, l) {
  const next = copyNet(net);
  const count = next.length;
  const n = next[l].b.length;
  next[l].W.push(Array(next[l].W[0]?.length ?? (l === 0 ? 1 : next[l - 1].b.length)).fill(0));
  next[l].b.push(0);
  next[l + 1].W.forEach((row, i) => row.push(startingWeight(l + 1, i, n, count)));
  return next;
}

// Hidden layer l without neuron i (a layer keeps at least one).
export function withoutNeuron(net, l, i) {
  if (net[l].b.length <= 1) return net;
  const next = copyNet(net);
  next[l].W.splice(i, 1);
  next[l].b.splice(i, 1);
  next[l + 1].W.forEach((row) => row.splice(i, 1));
  return next;
}

// A different number of hidden layers. A new layer goes in just before the
// output as identity, the same width as the layer before it, so nothing the
// network does changes; taking the last layer away has the output add up the
// layer before instead.
export function withDepth(net, depth) {
  let next = copyNet(net);
  while (next.length - 1 < depth) {
    const width = next[next.length - 2].b.length;
    const identity = {
      W: Array.from({ length: width }, (_, i) => Array.from({ length: width }, (_, j) => (i === j ? 1 : 0))),
      b: Array(width).fill(0),
    };
    next.splice(next.length - 1, 0, identity);
  }
  while (next.length - 1 > depth) {
    next.splice(next.length - 2, 1);
    const fanIn = next[next.length - 2].b.length;
    next[next.length - 1] = { W: [Array(fanIn).fill(1)], b: next[next.length - 1].b.slice() };
  }
  return next;
}

// A point's inputs: (x, y) on the plane, or just x on the line.
function inputsOf(model, x, y) {
  return model.sizes[0] === 1 ? [x] : [x, y];
}

export function createModel({ depth, width, activation, seed, inputs = 2 }) {
  const rng = createRng(seed);
  const sizes = [inputs, ...Array.from({ length: depth }, () => width), 1];
  // ReLU-like activations (zero-ish below zero) start from He initialization.
  const isRectifier = ["relu", "leaky", "gelu", "silu"].includes(activation);

  const layers = sizes.slice(1).map((fanOut, index) => {
    const fanIn = sizes[index];
    const limit = isRectifier ? Math.sqrt(6 / fanIn) : Math.sqrt(6 / (fanIn + fanOut));
    const W = new Float64Array(fanOut * fanIn).map(() => (rng() * 2 - 1) * limit);
    // Spread the first layer's creases across the plane instead of all through the origin.
    const biasRange = index === 0 ? 0.6 : 0.1;
    const b = new Float64Array(fanOut).map(() => (rng() * 2 - 1) * biasRange);

    return {
      fanIn,
      fanOut,
      W,
      b,
      gW: new Float64Array(W.length),
      gb: new Float64Array(fanOut),
      mW: new Float64Array(W.length),
      vW: new Float64Array(W.length),
      mb: new Float64Array(fanOut),
      vb: new Float64Array(fanOut),
      z: new Float64Array(fanOut),
      a: new Float64Array(fanOut),
      dz: new Float64Array(fanOut),
    };
  });

  return { sizes, layers, activation, step: 0 };
}

function forwardPoint(model, x, y) {
  const act = ACTIVATIONS[model.activation];
  const lastIndex = model.layers.length - 1;
  let input = inputsOf(model, x, y);

  model.layers.forEach((layer, l) => {
    for (let j = 0; j < layer.fanOut; j += 1) {
      let sum = layer.b[j];
      const row = j * layer.fanIn;
      for (let i = 0; i < layer.fanIn; i += 1) {
        sum += layer.W[row + i] * input[i];
      }
      layer.z[j] = sum;
      layer.a[j] = l === lastIndex ? sum : act.fn(sum);
    }
    input = layer.a;
  });

  return model.layers[lastIndex].z[0];
}

// Runs `steps` full-batch Adam steps on binary cross-entropy. Returns the loss
// of the last step.
export function trainSteps(model, points, steps, learningRate = 0.03) {
  const act = ACTIVATIONS[model.activation];
  const { layers } = model;
  const lastIndex = layers.length - 1;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const epsilon = 1e-8;
  let loss = 0;

  for (let s = 0; s < steps; s += 1) {
    layers.forEach((layer) => {
      layer.gW.fill(0);
      layer.gb.fill(0);
    });
    loss = 0;

    for (const point of points) {
      const logit = forwardPoint(model, point.x, point.y);
      loss += softplus(logit) - point.label * logit;
      layers[lastIndex].dz[0] = sigmoid(logit) - point.label;

      for (let l = lastIndex; l >= 0; l -= 1) {
        const layer = layers[l];
        const input = l === 0 ? inputsOf(model, point.x, point.y) : layers[l - 1].a;

        for (let j = 0; j < layer.fanOut; j += 1) {
          const dz = layer.dz[j];
          layer.gb[j] += dz;
          const row = j * layer.fanIn;
          for (let i = 0; i < layer.fanIn; i += 1) {
            layer.gW[row + i] += dz * input[i];
          }
        }

        if (l > 0) {
          const previous = layers[l - 1];
          for (let i = 0; i < previous.fanOut; i += 1) {
            let upstream = 0;
            for (let j = 0; j < layer.fanOut; j += 1) {
              upstream += layer.W[j * layer.fanIn + i] * layer.dz[j];
            }
            previous.dz[i] = upstream * act.grad(previous.z[i]);
          }
        }
      }
    }

    model.step += 1;
    const correction1 = 1 - beta1 ** model.step;
    const correction2 = 1 - beta2 ** model.step;
    const scale = 1 / points.length;

    const adam = (params, grads, m, v) => {
      for (let k = 0; k < params.length; k += 1) {
        const g = grads[k] * scale;
        m[k] = beta1 * m[k] + (1 - beta1) * g;
        v[k] = beta2 * v[k] + (1 - beta2) * g * g;
        params[k] -= (learningRate * (m[k] / correction1)) / (Math.sqrt(v[k] / correction2) + epsilon);
      }
    };

    layers.forEach((layer) => {
      adam(layer.W, layer.gW, layer.mW, layer.vW);
      adam(layer.b, layer.gb, layer.mb, layer.vb);
    });

    loss /= points.length;
  }

  return loss;
}

export function getAccuracy(model, points) {
  let correct = 0;
  points.forEach((point) => {
    const logit = forwardPoint(model, point.x, point.y);
    if ((logit > 0 ? 1 : 0) === point.label) correct += 1;
  });
  return points.length ? correct / points.length : 0;
}

export function getLogit(model, x, y) {
  return forwardPoint(model, x, y);
}

// Pre-activation of one neuron at an input point (the output layer's single
// neuron is the logit).
export function getNeuronInput(model, x, y, layer, index) {
  forwardPoint(model, x, y);
  return model.layers[layer].z[index];
}

// Evaluates the network on a res x res grid over [-extent, extent]^2.
// pre[l][cell * fanOut + j] is neuron j's pre-activation in layer l; the last
// layer's single value is the output logit. Cell index = row * res + col, with
// col running along x and row running along y (row 0 is y = -extent).
export function evaluateGrid(model, extent, res) {
  const cells = res * res;
  const pre = model.layers.map((layer) => new Float32Array(cells * layer.fanOut));

  for (let row = 0; row < res; row += 1) {
    const y = -extent + (2 * extent * row) / (res - 1);
    for (let col = 0; col < res; col += 1) {
      const x = -extent + (2 * extent * col) / (res - 1);
      const cell = row * res + col;
      forwardPoint(model, x, y);
      model.layers.forEach((layer, l) => {
        pre[l].set(layer.z, cell * layer.fanOut);
      });
    }
  }

  return { res, extent, pre };
}

// Evaluates a one-input network at `res` evenly spaced spots across
// [-extent, extent]. pre[l][col * fanOut + j] is neuron j's pre-activation in
// layer l at spot col; the last layer's single value is the output logit.
export function evaluateLine(model, extent, res) {
  const pre = model.layers.map((layer) => new Float32Array(res * layer.fanOut));
  for (let col = 0; col < res; col += 1) {
    const x = -extent + (2 * extent * col) / (res - 1);
    forwardPoint(model, x, 0);
    model.layers.forEach((layer, l) => {
      pre[l].set(layer.z, col * layer.fanOut);
    });
  }
  return { res, extent, pre };
}

// Where one channel of a line of values crosses zero, as x positions.
export function zeroCrossings(values, res, extent, stride = 1, channel = 0) {
  const crossings = [];
  const step = (2 * extent) / (res - 1);
  for (let col = 0; col < res - 1; col += 1) {
    const a = values[col * stride + channel];
    const b = values[(col + 1) * stride + channel];
    if (a > 0 !== b > 0) crossings.push(-extent + (col + a / (a - b)) * step);
  }
  return crossings;
}

// Hidden neurons whose input is below zero all over the grid, as "layer:index"
// keys. With ReLU such a neuron outputs 0 everywhere (Leaky ReLU: a tenth of
// its input), so it has no crease and passes (almost) nothing on.
export function findOffNeurons(model, grid) {
  const off = [];
  if (!ACTIVATIONS[model.activation].creases) return off;
  grid.pre.slice(0, -1).forEach((values, l) => {
    const width = model.layers[l].fanOut;
    const cells = values.length / width;
    for (let j = 0; j < width; j += 1) {
      let isOff = true;
      for (let cell = 0; cell < cells && isOff; cell += 1) {
        if (values[cell * width + j] > 0) isOff = false;
      }
      if (isOff) off.push(`${l}:${j}`);
    }
  });
  return off;
}

// Counts distinct on/off patterns of every hidden neuron across the grid,
// which approximates how many flat pieces the network cut the plane into.
export function countLinearRegions(model, grid) {
  if (!ACTIVATIONS[model.activation].creases) {
    return ACTIVATIONS[model.activation].isLinear ? 1 : null;
  }

  const hidden = grid.pre.slice(0, -1);
  const patterns = new Set();
  const cells = grid.res * grid.res;

  for (let cell = 0; cell < cells; cell += 1) {
    let pattern = "";
    hidden.forEach((values, l) => {
      const width = model.layers[l].fanOut;
      for (let j = 0; j < width; j += 1) {
        pattern += values[cell * width + j] > 0 ? "1" : "0";
      }
    });
    patterns.add(pattern);
  }

  return patterns.size;
}

// Marching squares for the zero contour of channel `channel` of a grid field.
// Returns segments as a flat array [x1, y1, x2, y2, ...] in input coordinates.
export function zeroContour(values, res, extent, stride = 1, channel = 0) {
  const segments = [];
  const step = (2 * extent) / (res - 1);
  const at = (row, col) => values[(row * res + col) * stride + channel];
  const lerp = (a, b) => a / (a - b);

  for (let row = 0; row < res - 1; row += 1) {
    const y0 = -extent + row * step;
    for (let col = 0; col < res - 1; col += 1) {
      const x0 = -extent + col * step;
      const v00 = at(row, col);
      const v10 = at(row, col + 1);
      const v01 = at(row + 1, col);
      const v11 = at(row + 1, col + 1);
      const crossings = [];

      if (v00 > 0 !== v10 > 0) crossings.push([x0 + lerp(v00, v10) * step, y0]);
      if (v10 > 0 !== v11 > 0) crossings.push([x0 + step, y0 + lerp(v10, v11) * step]);
      if (v01 > 0 !== v11 > 0) crossings.push([x0 + lerp(v01, v11) * step, y0 + step]);
      if (v00 > 0 !== v01 > 0) crossings.push([x0, y0 + lerp(v00, v01) * step]);

      if (crossings.length === 2) {
        segments.push(crossings[0][0], crossings[0][1], crossings[1][0], crossings[1][1]);
      } else if (crossings.length === 4) {
        const center = (v00 + v10 + v01 + v11) / 4;
        const [bottom, right, top, left] = crossings;
        if (center > 0 === v00 > 0) {
          segments.push(...bottom, ...right, ...top, ...left);
        } else {
          segments.push(...bottom, ...left, ...top, ...right);
        }
      }
    }
  }

  return segments;
}
