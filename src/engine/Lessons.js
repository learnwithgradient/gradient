// Centralized lessons/sections data for the projector curriculum.

export const PROJECTOR_SECTIONS = [
  "Fundamentals",
  "Data Science",
  "Machine Learning",
  "Research",
  "Engineering",
];

// Each section's chapters ({ topic, subtopics }). Empty sections show "Coming soon!".
export const PROJECTOR_TOPICS = {
  Fundamentals: [],
  "Data Science": [],
  "Machine Learning": [
    {
      topic: "Learning from Data",
      subtopics: [
        "Learning as Function Fitting",
        "Loss & Risk",
        "Generalization",
        "Bias-Variance Tradeoff",
        "Inductive Bias",
        "Learning Paradigms",
      ],
    },
    {
      topic: "Neural Networks",
      subtopics: [
        "The Perceptron",
        "Linear Separability",
        "Multilayer Networks",
        "Activation Functions",
        "Loss Functions",
        "Universal Approximation",
      ],
    },
    {
      topic: "Backpropagation",
      subtopics: [
        "Computational Graphs",
        "The Chain Rule",
        "The Backward Pass",
        "Automatic Differentiation",
        "Vanishing & Exploding Gradients",
      ],
    },
    {
      topic: "Optimization",
      subtopics: [
        "Gradient Descent",
        "Stochastic & Mini-Batch",
        "Momentum",
        "Adaptive Optimizers",
        "Learning Rate Schedules",
        "Loss Landscapes",
      ],
    },
    {
      topic: "Training Deep Networks",
      subtopics: [
        "Weight Initialization",
        "Normalization Layers",
        "Residual Connections",
        "Regularization",
        "Data Augmentation",
        "Reading Training Curves",
      ],
    },
    {
      topic: "Convolutional Networks",
      subtopics: [
        "Convolution",
        "Pooling & Stride",
        "Receptive Fields",
        "Classic Architectures",
        "Residual Networks",
        "Transfer Learning",
      ],
    },
    {
      topic: "Sequence Models",
      subtopics: [
        "Sequential Data",
        "Recurrent Networks",
        "LSTMs & GRUs",
        "Seq2Seq",
        "The Bottleneck Problem",
      ],
    },
    {
      topic: "Attention & Transformers",
      subtopics: [
        "Attention",
        "Self-Attention",
        "Multi-Head Attention",
        "Positional Encoding",
        "The Transformer Block",
        "Encoders & Decoders",
      ],
    },
    {
      topic: "Tokens & Embeddings",
      subtopics: [
        "Tokenization",
        "Subword Tokenizers",
        "Word Embeddings",
        "Contextual Embeddings",
        "Embedding Spaces",
        "Similarity Search",
      ],
    },
    {
      topic: "Representation Learning",
      subtopics: [
        "Good Representations",
        "Autoencoders",
        "Contrastive Learning",
        "Masked Modeling",
        "Pretraining & Fine-Tuning",
      ],
    },
    {
      topic: "Generative Models",
      subtopics: [
        "Modeling Distributions",
        "Variational Autoencoders",
        "GANs",
        "Autoregressive Models",
        "Normalizing Flows",
        "Diffusion Models",
      ],
    },
    {
      topic: "Language Models",
      subtopics: [
        "Next-Token Prediction",
        "Pretraining",
        "Scaling Laws",
        "Decoding & Sampling",
        "In-Context Learning",
        "Fine-Tuning & LoRA",
        "RLHF & DPO",
      ],
    },
    {
      topic: "Reinforcement Learning",
      subtopics: [
        "Agents & Environments",
        "Markov Decision Processes",
        "Value Functions",
        "Q-Learning & DQN",
        "Policy Gradients",
        "Actor-Critic",
        "Exploration",
      ],
    },
    {
      topic: "Multimodal Models",
      subtopics: [
        "Vision Transformers",
        "Image-Text Alignment",
        "Vision-Language Models",
        "Audio Representations",
        "Multimodal Generation",
      ],
    },
    {
      topic: "Beyond Transformers",
      subtopics: [
        "Graph Neural Networks",
        "Message Passing",
        "State Space Models",
        "Mixture of Experts",
        "Choosing an Architecture",
      ],
    },
  ],
  Research: [],
  Engineering: [],
};
