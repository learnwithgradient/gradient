// The Activation Functions lesson's two problem sets. Each question is
// multiple choice, written in the tooltips' markup ($…$ for math, {weights}
// and {bias} in their colors). The options are stored in a fixed order, and
// each learner sees the questions and options in their own shuffled order
// (ProblemSet.jsx). A wrong option says why it's wrong and gives a hint
// toward the right one without giving it away; the right one's `explain`
// shows once it's picked. Every number here was checked by computing it.
// Keep each question's and option's id once it ships: answers are saved by
// them.

const t = String.raw;

const CORE_QUESTIONS = [
  {
    id: "stacked-linear",
    prompt: t`A network has 50 hidden layers but no activation functions anywhere. Compared with a network that has no hidden layers at all, which functions can it represent?`,
    answer: "b",
    options: [
      {
        id: "a",
        text: t`Far more, because every extra layer adds one more bend to the output`,
        why: t`Layers on their own never bend anything. Each one multiplies by its {weights} and adds a {bias}, which turns a straight line into another straight line.`,
        hint: t`Think of one layer as a ramp. What shape do you get when you feed a ramp into another ramp?`,
      },
      { id: "b", text: t`Exactly the same ones, because all its layers add up to one weighted sum` },
      {
        id: "c",
        text: t`Fewer, because a signal shrinks a little at every layer it passes through`,
        why: t`A signal fading as it goes through layers is a problem for learning, not a limit on what the network can represent. With the right {weights}, nothing has to shrink.`,
        hint: t`Set learning aside. If you could pick every weight by hand, what could 50 layers of weighted sums build that one layer couldn't?`,
      },
      {
        id: "d",
        text: t`The same ones, but only once each layer is wider than the input itself`,
        why: t`Width doesn't come into it. A wide layer with no activation is still just a set of weighted sums.`,
        hint: t`Write two layers with no activation as formulas, one inside the other. What kind of expression comes out, whatever their widths?`,
      },
    ],
    explain: t`Each layer only multiplies by its {weights} and adds a {bias}. Put a weighted sum into another weighted sum and you get one more weighted sum, so all 50 layers together collapse into a single layer. Activation functions are the only thing that adds a bend, which is why every network needs them between its layers.`,
  },
  {
    id: "dead-relu",
    prompt: t`During training, one ReLU neuron's total comes out negative for every example in the dataset. What happens to it from then on?`,
    answer: "c",
    options: [
      {
        id: "a",
        text: t`It passes on small negative numbers, so it still learns, just more slowly`,
        why: t`ReLU never passes on a negative number. It turns every negative total into exactly 0. Passing on small negatives is what Leaky ReLU does.`,
        hint: t`Picture ReLU's graph to the left of 0. What does it output there, and how steep is it?`,
      },
      {
        id: "b",
        text: t`It flips the signs of its weights by itself, so its total turns positive`,
        why: t`Nothing in training flips {weights} on its own. Weights only change by following the learning signal that reaches them.`,
        hint: t`How big is the learning signal that reaches this neuron's weights when every example lands on ReLU's flat part?`,
      },
      { id: "c", text: t`It passes on 0 for everything and gets no signal, so it stays stuck at 0` },
      {
        id: "d",
        text: t`It passes on 0 for everything, but its bias keeps learning so it recovers`,
        why: t`The {bias} gets its learning signal through ReLU's slope, just like the {weights} do, so it can't learn on its own.`,
        hint: t`Trace the learning signal back to the bias. Which slope does it have to pass through on the way, and what is that slope here?`,
      },
    ],
    explain: t`For every example the total lands where ReLU is flat, so the neuron passes on 0 everywhere. The learning signal reaches its {weights} and {bias} through ReLU's slope, which is 0 there, so nothing about the neuron changes and it never comes back. That's called a dead ReLU.`,
  },
  {
    id: "temperature-output",
    prompt: t`A model predicts tomorrow's temperature in °C, which can be negative. Which activation fits its last neuron best?`,
    answer: "a",
    options: [
      { id: "a", text: t`None, so its total can land on any number at all, negative or positive` },
      {
        id: "b",
        text: t`ReLU, so its output stays smooth and the whole model trains more easily`,
        why: t`ReLU turns every negative total into 0, so this model could never predict a temperature below freezing. ReLU also has a sharp corner at 0, so it isn't smooth.`,
        hint: t`What's the coldest temperature a ReLU output could ever predict?`,
      },
      {
        id: "c",
        text: t`Sigmoid, rescaled to cover the temperatures seen in the training set`,
        why: t`A rescaled sigmoid only reaches the range you stretch it to, so it could never predict a day hotter or colder than any in the training set.`,
        hint: t`Imagine a record-breaking heat wave next summer. Could this model ever predict it?`,
      },
      {
        id: "d",
        text: t`Tanh, because unlike sigmoid it lets the output be negative as well`,
        why: t`Tanh does allow negatives, but only down to −1, and it only goes up to 1. A temperature like −15 or 30 is out of its reach.`,
        hint: t`Negative numbers are only half of it. How big can tanh's output get?`,
      },
    ],
    explain: t`A temperature can be any size, and it can be negative. Any activation on the last neuron would limit the answer. ReLU would cut off the negatives, and sigmoid and tanh would squeeze everything into a narrow range. Leaving the last neuron unbent lets its total be the prediction itself.`,
  },
  {
    id: "multi-label",
    prompt: t`A photo-tagging model can give one photo several tags at once (beach, dog, sunset). How should its last layer turn each tag's total into an answer?`,
    answer: "d",
    options: [
      {
        id: "a",
        text: t`A softmax over all the tags, so the tags' probabilities add up to 1`,
        why: t`Softmax makes the tags compete, so when one tag's probability goes up, the others have to go down. That only fits when exactly one tag is right.`,
        hint: t`A photo is clearly both a beach and a sunset. Can both tags get a probability near 1 if all the probabilities have to add up to 1?`,
      },
      {
        id: "b",
        text: t`A ReLU on each tag, so the tags that don't apply come out exactly 0`,
        why: t`A ReLU's output can be any positive number, so it isn't a probability. A tag could come out as 7, and there'd be no way to read that as how likely it is.`,
        hint: t`What should each tag's output tell you, and what range does that kind of number live in?`,
      },
      {
        id: "c",
        text: t`One sigmoid on all the tags' totals added up, for one overall score`,
        why: t`One score can only say one thing. It can't say that a dog is in the photo but a cat isn't.`,
        hint: t`How many separate yes-or-no answers does each photo need?`,
      },
      { id: "d", text: t`A sigmoid on each tag, so every tag's probability is set on its own` },
    ],
    explain: t`Each tag is its own yes-or-no question, like whether there's a beach or a dog. A sigmoid on each tag's total turns it into a probability between 0 and 1, and since each is set on its own, any number of tags can be likely at once.`,
  },
  {
    id: "relu-bends",
    prompt: t`A network has one input, one hidden layer of 3 ReLU neurons, and a last neuron with no activation. At most, how many bends can the graph of its output have?`,
    answer: "b",
    options: [
      {
        id: "a",
        text: t`8`,
        why: t`8 is $2^3$, the number of ways three neurons can be on or off. But along a single number line, most of those combinations never happen.`,
        hint: t`Walk along the number line from left to right. How many times can each neuron switch between on and off?`,
      },
      { id: "b", text: t`3` },
      {
        id: "c",
        text: t`6`,
        why: t`That counts two bends per neuron, as if each one made a bump. A single ReLU neuron makes a hockey-stick shape.`,
        hint: t`Picture one ReLU neuron's graph. How many corners does it have?`,
      },
      {
        id: "d",
        text: t`4`,
        why: t`That's a count of the straight pieces between the bends, not the bends themselves.`,
        hint: t`Are you counting the corners, or the straight stretches between them?`,
      },
    ],
    explain: t`Each hidden neuron bends once, at the spot where its total crosses 0. The last neuron only adds the three bent lines together, which can't make new corners, so the graph has at most 3 bends.`,
  },
  {
    id: "tanh-vs-sigmoid",
    prompt: t`Why does tanh often train better than sigmoid in a hidden layer?`,
    answer: "c",
    options: [
      {
        id: "a",
        text: t`It never flattens out, so its slope stays big however large z gets to be`,
        why: t`Tanh flattens out at both ends, just like sigmoid, so its slope gets tiny for big totals too.`,
        hint: t`Picture tanh's graph far out to the right. What happens to its steepness there?`,
      },
      {
        id: "b",
        text: t`It needs no exponentials, so it's cheap to work out for each neuron`,
        why: t`Tanh is built from exponentials too, $\tanh(z) = \frac{e^z - e^{-z}}{e^z + e^{-z}}$, so it's no cheaper.`,
        hint: t`Put the two graphs side by side. Where is each one centered, and which climbs faster through the middle?`,
      },
      { id: "c", text: t`Its outputs center on 0, and its steepest slope is 1 instead of 0.25` },
      {
        id: "d",
        text: t`Its outputs are always positive, which keeps the next layer's sums steady`,
        why: t`Tanh's outputs run from −1 to 1, so they aren't always positive. Always-positive outputs are sigmoid's, and they cause trouble, since they push every {weight} of the next neuron the same way at once.`,
        hint: t`What range does tanh's output cover? And would a layer that only ever passes on positive numbers help the next one or hurt it?`,
      },
    ],
    explain: t`Tanh's outputs spread around 0, from −1 to 1, so the next layer's inputs balance out instead of all pulling one way. Its slope also reaches 1 in the middle, four times sigmoid's 0.25, so the learning signal shrinks much less each time it passes back through a layer.`,
  },
  {
    id: "deep-sigmoid",
    prompt: t`In a 20-layer network of sigmoid neurons, the first layers barely learn. What's the main reason?`,
    answer: "d",
    options: [
      {
        id: "a",
        text: t`Sigmoid's outputs go above 1 for big totals, which swamps the later layers`,
        why: t`Sigmoid never goes above 1. However big the total, its output stays between 0 and 1.`,
        hint: t`Look at where sigmoid's graph levels off on the right.`,
      },
      {
        id: "b",
        text: t`Sigmoid has a sharp corner at 0 that stops the signal getting through it`,
        why: t`Sigmoid is smooth everywhere, with no corners. The sharp corner at 0 belongs to ReLU.`,
        hint: t`The trouble is in how steep sigmoid is, not in its shape at one point. How steep does it ever get?`,
      },
      {
        id: "c",
        text: t`The first layers have fewer neurons, so they get less of the signal back`,
        why: t`The size of a layer isn't what weakens the signal. Even with every layer the same width, the first layers barely learn.`,
        hint: t`Follow the learning signal backward from the output. What happens to it each time it passes back through a sigmoid?`,
      },
      { id: "d", text: t`The signal is scaled by a slope of at most 0.25 at every layer it passes` },
    ],
    explain: t`On its way back from the output, the learning signal is multiplied by sigmoid's slope at every layer, and that slope is never more than 0.25. After 20 layers it has been shrunk again and again, so almost nothing reaches the first layers. That's called the vanishing gradient problem.`,
  },
  {
    id: "silu-dip",
    prompt: t`Unlike ReLU, SiLU dips a little below 0 for negative totals. What does that let a SiLU neuron do that a ReLU neuron can't?`,
    answer: "a",
    options: [
      { id: "a", text: t`Keep getting a learning signal when its total is negative, not a flat 0` },
      {
        id: "b",
        text: t`Pass on any negative number, so it can stand in for an unbent last layer`,
        why: t`SiLU's dip is shallow. It never goes below about −0.28, so it can't pass on big negative numbers.`,
        hint: t`How far below 0 does SiLU's graph ever reach?`,
      },
      {
        id: "c",
        text: t`Never pass on exactly 0, so it no longer needs a bias to shift its bend`,
        why: t`SiLU passes on exactly 0 when its total is 0, and a neuron still needs its {bias} to decide where its bend sits.`,
        hint: t`What's SiLU of 0? And what moves a neuron's bend left or right?`,
      },
      {
        id: "d",
        text: t`Fold the space along a curved crease, where ReLU only folds along a line`,
        why: t`SiLU bends where the total crosses 0, and that's a straight line, just as it is for ReLU. SiLU's bend is only softer.`,
        hint: t`A neuron bends where its weighted sum equals 0. What shape is the set of points where a weighted sum equals 0?`,
      },
    ],
    explain: t`ReLU is completely flat for negative totals, so its slope there is 0, and a neuron stuck on that side gets no learning signal. SiLU dips a little below 0 instead of going flat, so it still has a slope there and keeps learning. That's part of why today's language models use it.`,
  },
  {
    id: "depth-vs-width",
    prompt: t`One hidden layer can already approximate any continuous function. Why do real models use many layers anyway?`,
    answer: "c",
    options: [
      {
        id: "a",
        text: t`The proof only works for sigmoid, and today's models mostly use ReLU`,
        why: t`The theorem holds for ReLU and almost every other activation too. Any activation that isn't a straight line will do.`,
        hint: t`The theorem says one layer can do it. Does it say anything about how many neurons that takes?`,
      },
      {
        id: "b",
        text: t`One hidden layer can't handle functions that take more than one input`,
        why: t`The theorem holds for any number of inputs, not just one.`,
        hint: t`The theorem promises that one layer can do it. What does it leave out about the cost?`,
      },
      { id: "c", text: t`Depth can do the same job with far fewer neurons, for many functions` },
      {
        id: "d",
        text: t`It needs infinitely many neurons, so no real network could ever reach it`,
        why: t`For any accuracy you pick, a finite number of neurons is enough. It can just be a very large number.`,
        hint: t`If one layer always can, what's the catch? Think about how many neurons it might take, and whether arranging them differently could help.`,
      },
    ],
    explain: t`The theorem says one hidden layer can do it, but not how many neurons that takes, and for many functions the number is enormous. Stacking layers lets later layers reuse what earlier ones built, so a deep network can do the same job with far fewer neurons.`,
  },
  {
    id: "swiglu-shut-gate",
    prompt: t`In SwiGLU, the gate's total is very negative. Whatever the value is, what comes out?`,
    answer: "b",
    options: [
      {
        id: "a",
        text: t`The value itself, since the gate only changes how the big totals scale`,
        why: t`The gate multiplies everything that comes through, big or small. It never leaves the value alone.`,
        hint: t`SwiGLU's output is SiLU of the gate times the value. What's SiLU of a very negative number?`,
      },
      { id: "b", text: t`Close to 0, with the opposite sign to the value, since SiLU dips below 0` },
      {
        id: "c",
        text: t`Close to 0, with the same sign as the value, since the gate is fully shut`,
        why: t`It is close to 0, but SiLU of a very negative number isn't exactly 0, and that changes the sign.`,
        hint: t`Look closely at SiLU's graph far to the left. Is it exactly 0, a little above it, or a little below?`,
      },
      {
        id: "d",
        text: t`A big negative number, because a negative gate flips and grows the value`,
        why: t`A very negative gate gives SiLU a tiny output, so it shrinks the value instead of growing it.`,
        hint: t`How big is SiLU of a very negative number? What happens when you multiply the value by it?`,
      },
    ],
    explain: t`SwiGLU multiplies the value by SiLU of the gate. For a very negative gate, SiLU gives a tiny negative number, so the value is scaled down to almost nothing and its sign flips. The gate is shut, but not perfectly.`,
  },
];

const RESEARCH_MATH = [
  {
    id: "leaky-init",
    prompt: t`You're setting up a deep network whose hidden layers use Leaky ReLU, with $f(z) = z$ for $z > 0$ and $f(z) = az$ for $z \le 0$. Each layer computes $z'_i = \sum_{j=1}^{n} W_{ij}\,f(z_j)$. The $W_{ij}$ are drawn independently, with average 0 and variance $s$, independently of the $z_j$, and each $z_j$ is a bell curve with average 0 and variance $q$. Which $s$ keeps $\text{Var}(z'_i) = q$, so the signal neither grows nor shrinks from layer to layer?`,
    answer: "b",
    options: [
      {
        id: "a",
        text: t`$s = \dfrac{2}{n(1 + a)}$`,
        why: t`This is what you'd get if the slope $a$ came in once. But $f(z)$ gets squared on the way to the variance.`,
        hint: t`On the negative side $f(z) = az$. What is $f(z)^2$ there?`,
      },
      { id: "b", text: t`$s = \dfrac{2}{n(1 + a^2)}$` },
      {
        id: "c",
        text: t`$s = \dfrac{2}{n}$`,
        why: t`That's He's result for plain ReLU, where the negative side adds nothing. With a leak, it does.`,
        hint: t`Split $E[f(z)^2]$ into the half where $z > 0$ and the half where $z \le 0$. What does each half add?`,
      },
      {
        id: "d",
        text: t`$s = \dfrac{2\pi}{n\big(\pi(1 + a^2) - (1 - a)^2\big)}$`,
        why: t`This subtracts the square of $f(z)$'s average, as if what mattered were $\text{Var}(f(z))$. With $E[W] = 0$, nothing needs subtracting.`,
        hint: t`Work out $\text{Var}(Wx)$ for independent $W$ and $x$ with $E[W] = 0$. Does $x$'s variance show up, or its average square, $E[x^2]$?`,
      },
    ],
    explain: t`Each $W_{ij}$ has average 0 and is independent of $f(z_j)$, so $\text{Var}(W f(z)) = s\,E[f(z)^2]$, which uses the average square, not the variance. Half the time $f(z)^2 = z^2$ and half the time it's $a^2 z^2$, so $E[f(z)^2] = (1 + a^2)\,q/2$. Adding up $n$ such terms and setting the total to $q$ gives $$s = \frac{2}{n(1 + a^2)}.$$ At $a = 0$ that's He initialization's $2/n$, and it's the gain PyTorch uses for Leaky ReLU.`,
  },
  {
    id: "sawtooth",
    prompt: t`Let $T(x) = 2\,\text{ReLU}(x) - 4\,\text{ReLU}(x - \tfrac12)$, a layer of two ReLU neurons. Stacking it 10 times gives $F = T \circ T \circ \cdots \circ T$, a network 10 layers deep with 20 ReLU neurons in all. On $[0, 1]$, $F$ zigzags; everywhere else it's 0. A network with one hidden layer computes $y = c + \sum_i a_i\,\text{ReLU}(w_i x + b_i)$. What's the fewest neurons it needs to equal $F$ at every real $x$?`,
    answer: "c",
    options: [
      {
        id: "a",
        text: t`1,023`,
        why: t`That counts the bends inside the zigzag, but those aren't the only places $F$ bends.`,
        hint: t`Look at the two ends of the zigzag. Is $F$'s slope just outside $[0, 1]$ the same as just inside?`,
      },
      {
        id: "b",
        text: t`512`,
        why: t`512 is the number of teeth in the zigzag. One neuron can't make a whole tooth, since it only bends once.`,
        hint: t`Each tooth goes up and comes back down. How many bends is that, and how many can one neuron make?`,
      },
      { id: "c", text: t`1,025` },
      {
        id: "d",
        text: t`1,048,576`,
        why: t`That's $2^{20}$, every way the deep network's 20 neurons could be on or off. Most of those patterns never happen, and what a one-layer network needs depends only on the shape of $F$'s graph.`,
        hint: t`Forget how $F$ was built. Looking only at its graph, what does a one-layer network have to copy, and what can each of its neurons add?`,
      },
    ],
    explain: t`$T$ maps each half of $[0, 1]$ onto all of $[0, 1]$, so every layer doubles the straight pieces. After 10 layers, $F$ has $2^{10} = 1024$ of them on $[0, 1]$, with 1023 bends between them. It also bends at $x = 0$ and $x = 1$, where the zigzag meets the flat 0 outside, so it has 1025 bends in all. A one-layer network can only bend where one of its neurons does, so it needs at least 1025, and one neuron at each bend, scaled to that bend's change in slope, matches $F$ exactly. The deep network did it with 20 neurons, and each extra layer doubles the gap. That's Telgarsky's depth separation (2016).`,
  },
  {
    id: "balanced-layers",
    prompt: t`A ReLU neuron has incoming weights $u$ (a vector, with its bias folded in) and one outgoing weight $v$, so it adds $v\,\text{ReLU}(u \cdot x)$ to the output. The whole network trains by gradient flow (gradient descent with infinitely small steps) on any loss. Which quantity stays exactly the same throughout training?`,
    answer: "d",
    options: [
      {
        id: "a",
        text: t`$\lVert u \rVert\,\lvert v \rvert$`,
        why: t`Scaling $u$ by $c$ and $v$ by $1/c$ leaves this unchanged, and the function too, but that's a symmetry, not something training keeps. This product sets the size of the neuron's output, which changes as it learns.`,
        hint: t`Work out $\tfrac{d}{dt}\lVert u \rVert^2$ and $\tfrac{d}{dt}v^2$ under gradient flow. How do they compare?`,
      },
      {
        id: "b",
        text: t`$\lVert u \rVert^2 + v^2$`,
        why: t`As the neuron learns, $\lVert u \rVert^2$ and $v^2$ don't trade off against each other, so their sum keeps changing.`,
        hint: t`Use $\text{ReLU}'(s)\,s = \text{ReLU}(s)$ to compare $u \cdot \partial L/\partial u$ with $v\,\partial L/\partial v$.`,
      },
      {
        id: "c",
        text: t`$\lVert u \rVert / \lvert v \rvert$`,
        why: t`A ratio stays fixed when every weight shrinks in proportion, as it does under weight decay. The gradient doesn't move $u$ and $v$ in proportion to their sizes.`,
        hint: t`Compare $\tfrac{d}{dt}\lVert u \rVert^2 = -2u \cdot \partial L/\partial u$ with $\tfrac{d}{dt}v^2 = -2v\,\partial L/\partial v$. Is there a reason these two could be equal?`,
      },
      { id: "d", text: t`$\lVert u \rVert^2 - v^2$` },
    ],
    explain: t`Let $g$ be how the loss changes with this neuron's contribution. Then $\partial L/\partial v = g\,\text{ReLU}(u \cdot x)$ and $\partial L/\partial u = g\,v\,\text{ReLU}'(u \cdot x)\,x$, summed over the examples. Since $\text{ReLU}'(s)\,s = \text{ReLU}(s)$, that makes $u \cdot \partial L/\partial u = v\,\partial L/\partial v$. Under gradient flow $\tfrac{d}{dt}\lVert u \rVert^2 = -2u \cdot \partial L/\partial u$ and $\tfrac{d}{dt}v^2 = -2v\,\partial L/\partial v$, which are equal, so their difference never changes. It holds for any activation with $f'(s)\,s = f(s)$, like Leaky ReLU, but not for SiLU or GELU. It's why a ReLU network's layers grow in step as it trains (Du, Hu and Lee, 2018).`,
  },
];

const RESEARCH_INTERVIEWS = [
  {
    id: "fp8-swiglu",
    prompt: t`You're pretraining a Llama-style 7B model in FP8. The loss tracks a BF16 baseline for about 200 billion tokens, then diverges. Your logs show rare, enormous values coming out of a few SwiGLU channels, and they only appear late in training. Keeping just the SwiGLU output in BF16 makes the run stable again. Which explanation fits all of this?`,
    answer: "b",
    options: [
      {
        id: "a",
        text: t`SiLU's dip below 0 adds a small negative offset at every layer, and these pile up with depth until they overflow`,
        why: t`SiLU's dip bottoms out near −0.28, so it can't make enormous values, and nothing about it changes late in training.`,
        hint: t`The spikes come from a few channels, and only late. What in SwiGLU could grow faster than its input, and what could change slowly over a long run to set that off?`,
      },
      {
        id: "b",
        text: t`Weight decay slowly lines up a channel's gate and value weights, so its output grows like the square of its input`,
      },
      {
        id: "c",
        text: t`The gate's SiLU flattens out for big inputs like a sigmoid, so its slope vanishes and the updates grow to compensate`,
        why: t`SiLU only flattens out for very negative inputs; for big positive ones it grows like the input. And a vanishing slope shrinks updates rather than making outputs spike.`,
        hint: t`ReLU, GELU and SiLU all grow at most as fast as their input. Is that true of SwiGLU, which multiplies two things together?`,
      },
      {
        id: "d",
        text: t`Channels whose SiLU had been stuck at 0 come back to life late in training and all fire at full strength in one step`,
        why: t`SiLU's slope is almost never 0, so its channels don't die the way ReLU's can. And a revival wouldn't explain values that grow much faster than their inputs.`,
        hint: t`If $w_1 \cdot x$ and $w_2 \cdot x$ were nearly the same number, what would SwiGLU's output look like as they grow?`,
      },
    ],
    explain: t`SwiGLU computes $\text{SiLU}(w_1 \cdot x)\,(w_2 \cdot x)$. ReLU, GELU and SiLU grow at most as fast as their input, but this product of two growing pieces grows like its square. Fishman et al. (2024) showed that over a long run, weight decay pulls a channel's $w_1$ and $w_2$ into line, so its output becomes roughly $(w \cdot x)^2$ and spikes past what FP8 can hold. That explains the late start, and why BF16's wider range fixes it. Their fix, Smooth-SwiGLU, scales each channel of the value before it's cast to FP8 and undoes the scale in the next layer. With it they trained to 2 trillion tokens, matching BF16.`,
  },
  {
    id: "relu-sparsity",
    prompt: t`Following Apple's paper “ReLU Strikes Back” (2023), you swap the SiLU in a Llama-style SwiGLU block for ReLU and fine-tune. The block computes $W_\text{down}\big(\text{ReLU}(W_\text{gate}\,x) \odot W_\text{up}\,x\big)$, with width $d = 4096$ and middle width 11,008. Now, for a typical token, 90% of the gate's outputs are exactly 0. With no way to know ahead of time which ones, what fraction of the block's multiply-adds can you skip for that token?`,
    answer: "a",
    options: [
      { id: "a", text: t`60%` },
      {
        id: "b",
        text: t`90%`,
        why: t`That skips the gate's own product too, but you only find out which of its outputs are 0 by computing it.`,
        hint: t`Which of the three products has to be finished before you know where the zeros are?`,
      },
      {
        id: "c",
        text: t`45%`,
        why: t`That treats the block as a plain MLP with two matrices. SwiGLU has a third.`,
        hint: t`Count the matrix products in this block, and for each one, ask whether a zero in the gate lets you skip part of it.`,
      },
      {
        id: "d",
        text: t`30%`,
        why: t`That skips only part of $W_\text{down}$'s work. A zero gate makes more of the block unnecessary than that.`,
        hint: t`If $\text{ReLU}(W_\text{gate}\,x)$ is 0 in some channel, does it matter what $W_\text{up}\,x$ is in that channel?`,
      },
    ],
    explain: t`The block is three matrix products of the same size, a third of the work each. You have to compute all of $W_\text{gate}\,x$ to find the zeros. Wherever the gate is 0 the product is 0, whatever $W_\text{up}\,x$ is, so you can skip 90% of $W_\text{up}$'s rows and 90% of $W_\text{down}$'s columns, which is $0.9 \times 2/3 = 60\%$ of the work. With SiLU, none of the gate's outputs are exactly 0, so nothing can be skipped without changing the answer. That's the point of the swap. On Llama-7B the paper cut compute from 6.6 to 2.9 GFLOPs per token, for about 2 points of average accuracy. Deja Vu (2023) goes further, with a small predictor that guesses the zeros before the gate is computed.`,
  },
  {
    id: "sigmoid-squared-error",
    prompt: t`A teammate trains a content classifier whose last neuron is a sigmoid, $p = \sigma(z)$, with squared error $\tfrac12(p - y)^2$ as its loss. Examples it gets confidently wrong, like $z = -8$ for a true label $y = 1$, barely change during training. Switching to binary cross-entropy, here $-\log p$, fixes it. At $z = -8$, how many times larger is cross-entropy's gradient with respect to $z$ than squared error's?`,
    answer: "d",
    options: [
      {
        id: "a",
        text: t`About 4`,
        why: t`4 comes from sigmoid's steepest slope, 0.25 at $z = 0$. At $z = -8$, sigmoid is far flatter than that.`,
        hint: t`Work out sigmoid's slope at $z = -8$, $\sigma'(z) = p(1 - p)$, using $p = \sigma(-8) \approx e^{-8}$.`,
      },
      {
        id: "b",
        text: t`About 1`,
        why: t`Only cross-entropy's gradient comes out as $p - y$. Squared error's has one more factor from the sigmoid.`,
        hint: t`Use the chain rule on $\tfrac12(p - y)^2$ with $p = \sigma(z)$. Which factor shows up that cross-entropy doesn't have?`,
      },
      {
        id: "c",
        text: t`About 0.0003`,
        why: t`That's the ratio upside down, squared error's gradient over cross-entropy's.`,
        hint: t`Which of the two gradients is bigger here, and so which one goes on top?`,
      },
      { id: "d", text: t`About 3,000` },
    ],
    explain: t`Cross-entropy's gradient is $p - y$. Squared error's is $(p - y)\,\sigma'(z)$, with $\sigma'(z) = p(1 - p)$. So the ratio is $$\frac{1}{p(1 - p)} = 2 + e^{8} + e^{-8} \approx 2983.$$ Squared error multiplies the signal by sigmoid's slope at −8, about 0.0003, so the model can barely learn from the very examples it's most wrong about. Cross-entropy's log undoes the sigmoid's exponential, which is also why PyTorch fuses the two into one loss (BCEWithLogitsLoss) for numerical stability.`,
  },
  {
    id: "soft-cap",
    prompt: t`Gemma 2 soft-caps its final logits as $30\tanh(z/30)$, and its attention logits the same way at 50. A teammate suggests a plain clip to ±30 instead, since it's simpler. What would the model lose?`,
    answer: "a",
    options: [
      { id: "a", text: t`Past ±30 a clip's slope is exactly 0, so big logits stop learning and come out tied with each other` },
      {
        id: "b",
        text: t`A clip moves every small logit a little, while tanh leaves the logits under 30 exactly as they are`,
        why: t`It's the other way round. A clip leaves logits under 30 exactly as they are, while tanh shrinks every logit a little.`,
        hint: t`What does each one do to a logit of 10? Work out $30\tanh(10/30)$.`,
      },
      {
        id: "c",
        text: t`A clip bounds only the largest logit, so the other logits can still drift off and overflow in fp16`,
        why: t`A clip bounds every logit, not only the largest.`,
        hint: t`Think about a logit that has run past 30. What does a clip turn it into, and how steep is the clip there?`,
      },
      {
        id: "d",
        text: t`A clip stops the model from ever being confident, because no single logit can rise any higher than 30`,
        why: t`tanh has the same ceiling of 30, so this isn't something a clip takes away. And logits of +30 and −30 already give a probability of almost exactly 1.`,
        hint: t`Compare a clip with $30\tanh(z/30)$ for logits of 35 and 45. What comes out of each, and how steep is each there?`,
      },
    ],
    explain: t`Past 30 a clip is flat. A logit that has run past the cap gets no learning signal, and logits of 35 and 45 both come out as exactly 30. tanh squeezes them instead, to 24.7 and 27.15, so their order survives, and their slopes, 0.32 and 0.18, keep them learning. Gemma 3 later dropped soft-capping for QK-norm, which keeps logits in range another way.`,
  },
  {
    id: "bias-delta",
    prompt: t`You log a layer of ReLU neurons on a large batch. Each neuron's total $z$ is close to a bell curve across tokens, with average −1 and spread 1, so it's off most of the time. You raise every {bias} in the layer by a small amount $\delta$. Per unit of $\delta$, how much does the layer's average output rise?`,
    answer: "c",
    options: [
      {
        id: "a",
        text: t`0.24`,
        why: t`0.24 is the bell curve's height at 0, $\varphi(-1)$. That's how fast the share of neurons that are on changes, not how fast the average output rises.`,
        hint: t`When the {bias} goes up by $\delta$, which neurons' outputs go up by $\delta$, and which stay at 0?`,
      },
      {
        id: "b",
        text: t`0.50`,
        why: t`Half the neurons would be on if the bell curve were centered on 0, but here it's centered on −1.`,
        hint: t`For a total that averages −1 with spread 1, how often is it above 0? Why might that matter here?`,
      },
      { id: "c", text: t`0.16` },
      {
        id: "d",
        text: t`0.08`,
        why: t`0.08 is the average output itself, $E[\text{ReLU}(z)]$, not how fast it rises as the {bias} goes up.`,
        hint: t`You want a rate of change. For one neuron, how much does $\text{ReLU}(z)$ change when $z$ goes up a little?`,
      },
    ],
    explain: t`Raising the {bias} shifts every $z$ up by $\delta$. A neuron that's on rises by $\delta$, and one that's off stays at 0, so the average rises by $P(z > 0) = \Phi(-1) \approx 0.16$ per unit of $\delta$, which is the share of neurons that are on. A quant would recognize it. $E[\max(z, 0)]$ for a bell-curve $z$ is the price of a call option struck at 0 (the Bachelier model), and this rate is its delta, the probability it ends in the money. It's also why a slightly positive {bias} at the start keeps more ReLUs alive.`,
  },
  {
    id: "relu-angle",
    prompt: t`Two token embeddings are 60° apart. They go through a wide layer of freshly initialized ReLU neurons with no biases, whose weight vectors point in uniformly random directions. On average, what fraction of the neurons fire for both tokens?`,
    answer: "b",
    options: [
      {
        id: "a",
        text: t`1/4`,
        why: t`That treats the two tokens as independent coin flips, $\tfrac12 \times \tfrac12$. But they point in similar directions, so a neuron that fires for one tends to fire for the other.`,
        hint: t`Look at the plane the two embeddings lie in. For which weight directions does a neuron fire for both?`,
      },
      { id: "b", text: t`1/3` },
      {
        id: "c",
        text: t`2/3`,
        why: t`That's the share of neurons that fire for at least one of the two tokens.`,
        hint: t`Draw the half-circle of weight directions that fire for each token. Do you want everything they cover, or only where they overlap?`,
      },
      {
        id: "d",
        text: t`1/6`,
        why: t`That's the share of neurons that fire for the first token but not the second.`,
        hint: t`Draw the half-circle of weight directions that fire for each token. How wide is the arc where they overlap?`,
      },
    ],
    explain: t`A neuron fires for an input on the positive side of its hyperplane. Seen in the plane of the two embeddings, a random weight direction points uniformly around the circle, and the half-circles that fire for each token overlap in an arc of $180^\circ - 60^\circ = 120^\circ$, so the fraction is $120/360 = 1/3$. It's random-hyperplane hashing (SimHash), used to find near-duplicate web pages, where the chance a random hyperplane puts two inputs on the same side is $1 - \theta/180^\circ$. It's also why a wide random ReLU layer keeps similar inputs similar (the arc-cosine kernel).`,
  },
  {
    id: "best-of-twenty",
    prompt: t`You propose a new activation function. On a 1B-parameter model you try 20 variants of it, one run each, against a SwiGLU baseline. The best variant beats SwiGLU's validation loss by 0.012. Re-running SwiGLU with 5 seeds shows a run-to-run spread (standard deviation) of 0.008. What should you conclude?`,
    answer: "c",
    options: [
      {
        id: "a",
        text: t`It's 1.5 run-to-run spreads better than SwiGLU, so it's a real gain with about 93% confidence`,
        why: t`A 1.5-spread win would be convincing if this were the only variant you'd tried. But it's the best of 20.`,
        hint: t`If all 20 variants were exactly as good as SwiGLU, how far would the luckiest of 20 runs land from the average?`,
      },
      {
        id: "b",
        text: t`It's real, since no model trained on the validation set, so choosing by it can't overfit to it`,
        why: t`Choosing among 20 by validation loss is a kind of fitting, so it does overfit to that set's noise.`,
        hint: t`Run 20 identical models with different seeds. Would one of them look better on the validation set, and would that be real?`,
      },
      { id: "c", text: t`It's about what the best of 20 equally good runs shows by luck, so retest it on new seeds first` },
      {
        id: "d",
        text: t`It's noise, so no activation in this family can beat SwiGLU, and the whole idea should be dropped`,
        why: t`This test can't tell a small real gain from none, and failing to show a gain isn't evidence that there isn't one.`,
        hint: t`How would you tell a real gain of 0.012 apart from luck, using runs you haven't looked at yet?`,
      },
    ],
    explain: t`Even if all 20 variants were exactly as good as SwiGLU, the best of 20 noisy runs would beat the average by about 1.87 spreads (the expected maximum of 20 bell-curve draws), or about 0.015, which is more than you saw. Picking the winner by validation loss fits that set's noise. Rerun the winner and SwiGLU on fresh seeds, and judge it on data it wasn't chosen on. Swish was itself found by searching over many candidates, then checked across many models and tasks before anyone trusted it.`,
  },
];

export const ACTIVATION_PROBLEM_SETS = {
  core: {
    title: "Problem Set 1",
    subtitle: "The core ideas",
    intro: t`Ten questions on the ideas so far. None needs much arithmetic, but each one takes some thought. Pick an answer, and if it isn't right you'll see why, with a hint to point you the right way.`,
    sections: [{ questions: CORE_QUESTIONS }],
  },
  research: {
    title: "Problem Set 2",
    subtitle: "Research math and interview problems",
    intro: t`Three questions on the math research papers lean on, then seven problems in the style of interviews for research jobs at AI labs and trading firms, each built on a real result. Work them out on paper. A wrong answer shows why it's wrong and a hint, so you can try again.`,
    sections: [
      { heading: "The math", questions: RESEARCH_MATH },
      { heading: "Interview problems", questions: RESEARCH_INTERVIEWS },
    ],
  },
};
