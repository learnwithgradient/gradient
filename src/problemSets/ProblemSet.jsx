"use client";

// A problem set: multiple-choice questions on paper, in the reading pane's
// one fixed-width column (so nothing re-wraps when the plan opens or the card
// goes fullscreen). Each learner gets the questions, within each section, and
// each question's options in their own shuffled order, kept between visits.
// Picking a wrong option crosses it out and opens a note under it saying why
// it's wrong, with a hint toward the right one; the learner can keep trying.
// Picking the right one checks it and opens the explanation. A bar along the
// bottom edge shows the share of questions answered right, which is the
// entry's progress in the plan.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { renderTipText } from "../sandboxes/sandboxUI";
import { loadProblemSetState, problemSetShare, saveProblemSetState } from "../engine/lessonProgress";
import { useRememberedScroll } from "../engine/rememberedScroll";
import "../readings/Reading.css";
import "./ProblemSet.css";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

// A small seeded random number generator (mulberry32), so a learner's
// shuffle comes out the same every visit.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = state;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(items, random) {
  const copy = [...items];
  for (let k = copy.length - 1; k > 0; k -= 1) {
    const j = Math.floor(random() * (k + 1));
    [copy[k], copy[j]] = [copy[j], copy[k]];
  }
  return copy;
}

function shuffleSections(sections, seed) {
  const random = seededRandom(seed);
  return sections.map((section) => ({
    ...section,
    questions: shuffled(section.questions, random).map((question) => ({
      ...question,
      options: shuffled(question.options, random),
    })),
  }));
}

// Opens and closes by animating its height from 0 to its content's, with the
// content fading and sliding in. Closed, it's hidden from screen readers and
// can't be reached.
function Reveal({ isOpen, className = "", children }) {
  return (
    <div className={`problem-reveal${isOpen ? " is-open" : ""} ${className}`} aria-hidden={!isOpen} inert={!isOpen}>
      <div className="problem-reveal-inner">{children}</div>
    </div>
  );
}

function Mark() {
  return (
    <svg className="problem-option-mark-art" viewBox="0 0 12 12" aria-hidden="true">
      <path className="problem-option-check" pathLength="1" d="M2.6 6.3 L5 8.6 L9.5 3.5" />
      <path className="problem-option-cross" pathLength="1" d="M3.4 3.4 L8.6 8.6 M8.6 3.4 L3.4 8.6" />
    </svg>
  );
}

function Question({ question, number, picks, onPick }) {
  const isSolved = picks.includes(question.answer);
  return (
    <section className={`problem${isSolved ? " is-solved" : ""}`} aria-label={`Question ${number}`}>
      <p className="problem-prompt">
        <span className="problem-number">{number}.</span> {renderTipText(question.prompt)}
      </p>
      <ol className="problem-options">
        {question.options.map((option, index) => {
          const isPicked = picks.includes(option.id);
          const isRight = option.id === question.answer;
          const stateClass = isPicked ? (isRight ? " is-right" : " is-wrong") : "";
          return (
            <li key={option.id} className={`problem-option${stateClass}`}>
              <button
                type="button"
                className="problem-option-button"
                disabled={isSolved || isPicked}
                aria-label={`${LETTERS[index]}${isPicked ? (isRight ? ", right" : ", wrong") : ""}`}
                onClick={() => onPick(question, option.id)}
              >
                <span className="problem-option-mark">
                  <span className="problem-option-letter" aria-hidden="true">
                    {LETTERS[index]}
                  </span>
                  <Mark />
                </span>
                <span className="problem-option-text">{renderTipText(option.text)}</span>
              </button>
              {isRight ? null : (
                <Reveal isOpen={isPicked} className="problem-note">
                  <div className="problem-box">
                    <p>{renderTipText(option.why)}</p>
                    <p>
                      <span className="problem-hint-label">Hint</span>
                      {renderTipText(option.hint)}
                    </p>
                  </div>
                </Reveal>
              )}
            </li>
          );
        })}
      </ol>
      <Reveal isOpen={isSolved} className="problem-explain">
        <div className="problem-box">
          <p>{renderTipText(question.explain)}</p>
        </div>
      </Reveal>
    </section>
  );
}

export default function ProblemSet({ entry, onProgress }) {
  const [state, setState] = useState(() => loadProblemSetState(entry));
  useEffect(() => saveProblemSetState(entry, state), [entry, state]);
  const sections = useMemo(() => shuffleSections(entry.sections, state.seed), [entry.sections, state.seed]);
  const progress = problemSetShare(entry, state.picks);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  useEffect(() => onProgressRef.current?.(progress), [progress]);

  // It opens where it was left.
  const scrollerRef = useRef(null);
  useRememberedScroll(scrollerRef, entry);

  const handlePick = (question, optionId) => {
    setState((current) => {
      const picks = current.picks[question.id] ?? [];
      if (picks.includes(question.answer) || picks.includes(optionId)) return current;
      return { ...current, picks: { ...current.picks, [question.id]: [...picks, optionId] } };
    });
  };

  let number = 0;
  return (
    <div className="lesson-card-reading is-article">
      <div ref={scrollerRef} className="lesson-card-article">
        <article className="reading-article problem-set">
          <header className="reading-header">
            <h1>{entry.title}</h1>
            <p className="reading-subtitle">{entry.subtitle}</p>
          </header>
          <p>{renderTipText(entry.intro)}</p>
          {sections.map((section, sectionIndex) => (
            <React.Fragment key={section.heading ?? sectionIndex}>
              {section.heading ? <h2>{section.heading}</h2> : null}
              {section.questions.map((question) => {
                number += 1;
                return (
                  <Question
                    key={question.id}
                    question={question}
                    number={number}
                    picks={state.picks[question.id] ?? []}
                    onPick={handlePick}
                  />
                );
              })}
            </React.Fragment>
          ))}
        </article>
      </div>
      <div
        className={`lesson-card-reading-progress${progress >= 1 ? " is-done" : ""}`}
        role="progressbar"
        aria-label="How many questions you've answered right"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <span className="lesson-card-reading-progress-fill" style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}
