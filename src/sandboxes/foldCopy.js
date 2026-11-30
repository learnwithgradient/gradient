// The words Folding Space's tooltips use. Explanations live in hover
// tooltips so the sandboxes stay nearly text-free (see README.md). They're
// written for beginners: plain words that walk through the reasoning one step
// at a time ("this, so that, which means").

export const ACTIVATION_SHORT_LABELS = { leaky: "Leaky" };

// Explanations live in hover tooltips so the sandbox itself stays nearly
// text-free (see README.md). They're written for beginners: plain words that
// walk through the reasoning one step at a time ("this, so that, which means").
export const DATASET_TIPS = {
  split:
    "{Class 1} and {Class 2} sit on opposite sides, so one straight line can separate them. That means even a network without an activation function can get this one right.",
  xor: "{Class 1} and {Class 2} each sit in opposite corners, so no single straight line can separate them. The network has to fold space to get this one right.",
  circle:
    "{Class 1} is surrounded by {Class 2}, so a straight line won't work. The network has to fold space enough to draw a loop around the middle.",
  spiral:
    "{Class 1} and {Class 2} wind around each other, so the network has to fold space many times to pull them apart. Small networks get stuck here.",
};

// The same, for the one-input sandbox, where the points sit on a number line.
export const LINE_DATASET_TIPS = {
  split:
    "{Class 1} is on the left and {Class 2} is on the right, so the network only has to split the line in one place. That means even a network without an activation function can get this one right.",
  middle:
    "{Class 1} sits in the middle with {Class 2} on both sides, so the network has to split the line in two places. A straight line can only cross zero once, so the network has to bend it to get this one right.",
  stripes:
    "{Class 1} and {Class 2} take turns along the line, so the network has to split it in many places. That takes a lot of bends, so small networks get stuck here.",
};

export const RERUN_TIP = "\n\nYou can click it again to start over with new random {weights}.";

// Each one says what the activation does, then its formula on its own
// centered line ("The formula for sigmoid is $$…$$"), like a displayed
// equation in LaTeX.
export const ACTIVATION_TIPS = {
  none: "Without an activation function, each neuron passes on $z$, the sum of everything feeding into it, unchanged. The formula is just $$f(z) = z.$$ So each neuron is just a flat, tilted sheet. Adding flat sheets together is like stacking ramps. You only ever get another flat ramp, just tilted a new way. So however many layers you add, the network can only draw one straight line.",
  relu: "ReLU flattens everything below zero. The formula for ReLU is $$\\mathrm{ReLU}(z) = \\max(0, z).$$ It's like pressing a tilted sheet of paper onto a table. The part that would go under the table lies flat on it, and the sheet creases where it meets the table. Later layers fold the already-folded sheet again, so their creases can bend.",
  leaky:
    "Leaky ReLU is like ReLU, but instead of flattening everything below zero, it just makes it much shallower. The formula for Leaky ReLU is $$\\mathrm{LeakyReLU}(z) = \\max(0.1z, z).$$ So there's still a crease, but nothing gets squashed completely flat.",
  tanh: "Tanh squeezes each neuron's sheet between a floor and a ceiling. The formula for tanh is $$\\tanh(z) = \\frac{e^{z} - e^{-z}}{e^{z} + e^{-z}}.$$ Instead of a sharp crease, the sheet bends smoothly, so the dividing line comes out curved with no sharp corners.",
  sigmoid:
    "Sigmoid bends smoothly like Tanh, but squeezes every value between 0 and 1. The formula for sigmoid is $$\\sigma(z) = \\frac{1}{1 + e^{-z}}.$$ That makes the sheets flatter, so the network usually learns more slowly.",
  gelu: "GELU is like a smooth ReLU. Instead of a sharp crease, it rounds the bend, and just below zero it dips a little before flattening out. The formula for GELU is $$\\mathrm{GELU}(z) = z\\,\\Phi(z),$$ where $\\Phi(z)$ is how much of a bell curve lies to the left of $z$. It's what most language models, like GPT, use.",
  silu: "SiLU, also called Swish, is another smooth ReLU, with almost the same shape as GELU. The formula for SiLU is $$\\mathrm{SiLU}(z) = z\\,\\sigma(z),$$ which is $z$ times the sigmoid of $z$. It's the activation inside SwiGLU, the layer that models like LLaMA use.",
};

// The activations, for the one-input sandbox, where each neuron is a line.
export const LINE_ACTIVATION_TIPS = {
  none: "Without an activation function, each neuron passes on $z$, the sum of everything feeding into it, unchanged. The formula is just $$f(z) = z.$$ So each neuron's graph is a straight line. Adding straight lines together is like stacking ramps. You only ever get another straight ramp, so the network can only split the number line in one place.",
  relu: "ReLU flattens everything below zero. The formula for ReLU is $$\\mathrm{ReLU}(z) = \\max(0, z).$$ So each neuron's straight line gets one bend where it crosses zero, like a hockey stick. Adding bent lines together lets the network's answer go up and down, so it can cross zero in many places.",
  leaky:
    "Leaky ReLU is like ReLU, but instead of flattening everything below zero, it just makes it much shallower. The formula for Leaky ReLU is $$\\mathrm{LeakyReLU}(z) = \\max(0.1z, z).$$ So each line still bends, but nothing gets squashed completely flat.",
  tanh: "Tanh squeezes each neuron's line between a floor and a ceiling. The formula for tanh is $$\\tanh(z) = \\frac{e^{z} - e^{-z}}{e^{z} + e^{-z}}.$$ Instead of bending sharply, the line curves smoothly, like a stretched-out letter S.",
  sigmoid:
    "Sigmoid curves smoothly like Tanh, but squeezes every value between 0 and 1. The formula for sigmoid is $$\\sigma(z) = \\frac{1}{1 + e^{-z}}.$$ That makes the curves flatter, so the network usually learns more slowly.",
  gelu: "GELU is like a smooth ReLU. Instead of a sharp bend, it rounds the corner, and just below zero it dips a little before flattening out. The formula for GELU is $$\\mathrm{GELU}(z) = z\\,\\Phi(z),$$ where $\\Phi(z)$ is how much of a bell curve lies to the left of $z$. It's what most language models, like GPT, use.",
  silu: "SiLU, also called Swish, is another smooth ReLU, with almost the same shape as GELU. The formula for SiLU is $$\\mathrm{SiLU}(z) = z\\,\\sigma(z),$$ which is $z$ times the sigmoid of $z$. It's the activation inside SwiGLU, the layer that models like LLaMA use.",
};


// For the height axis's tooltip: how each activation's name is written in
// its label, and what it does to z.
export const HEIGHT_LABEL_NAMES = {
  relu: "\\mathrm{ReLU}",
  leaky: "\\mathrm{LeakyReLU}",
  tanh: "\\tanh",
  sigmoid: "\\sigma",
  gelu: "\\mathrm{GELU}",
  silu: "\\mathrm{SiLU}",
};
export const HEIGHT_LABEL_EFFECTS = {
  relu: "$z$ with everything below zero flattened",
  leaky: "$z$ with everything below zero made much shallower",
  tanh: "$z$ squeezed between a floor and a ceiling",
  sigmoid: "$z$ squeezed between 0 and 1",
  gelu: "$z$ with everything below zero smoothly flattened",
  silu: "$z$ with everything below zero smoothly flattened",
};

