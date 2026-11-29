"use client";

// Checklist tasks that tick themselves. A sandbox reports its state (what's
// chosen, its accuracy, its neurons) every time it changes; each task's test
// runs on the latest report, and a task is done once its test has passed for
// TASK_HOLD_MS straight. Done tasks are remembered in this browser.

import { useEffect, useMemo, useRef, useState } from "react";

export const TASK_HOLD_MS = 3000;
const CHECK_EVERY_MS = 200;

// Carries a sandbox's reports to the checklist without re-rendering the
// lesson card on every one.
export function createTaskReporter() {
  let latest = null;
  const listeners = new Set();
  return {
    report(next) {
      latest = next;
      listeners.forEach((listener) => listener(next));
    },
    latest: () => latest,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const passes = (task, report) => {
  if (!report) return false;
  try {
    return Boolean(task.test(report));
  } catch {
    return false;
  }
};

function loadDone(storageKey) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

// The ids of the tasks that are done. `onDone(task)` hears each task as it
// gets done (not the ones already done when the checklist opens).
export function useTaskProgress(tasks, reporter, storageKey, onDone) {
  const [done, setDone] = useState(() => loadDone(storageKey));
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!reporter) return undefined;
    // When each pending task's test started passing.
    const since = new Map();
    const finished = new Set(done);

    const track = (report) => {
      const now = performance.now();
      tasks.forEach((task) => {
        if (finished.has(task.id)) return;
        if (passes(task, report)) {
          if (!since.has(task.id)) since.set(task.id, now);
        } else {
          since.delete(task.id);
        }
      });
    };

    const check = () => {
      const now = performance.now();
      const report = reporter.latest();
      const newlyDone = tasks.filter(
        (task) =>
          !finished.has(task.id) &&
          since.has(task.id) &&
          now - since.get(task.id) >= TASK_HOLD_MS &&
          passes(task, report)
      );
      if (!newlyDone.length) return;
      newlyDone.forEach((task) => {
        finished.add(task.id);
        since.delete(task.id);
      });
      const next = [...finished];
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Remembering is a nicety; without storage the ticks just don't stick.
      }
      setDone(next);
      newlyDone.forEach((task) => onDoneRef.current?.(task));
    };

    track(reporter.latest());
    const unsubscribe = reporter.subscribe(track);
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
    // `done` only seeds `finished`; later ticks come from this effect itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, reporter, storageKey]);

  return useMemo(() => new Set(done), [done]);
}
