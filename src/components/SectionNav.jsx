import React, { useEffect, useRef } from "react";

// A quick swipe across the list (e.g. flicking the cursor up to the menu bar)
// shouldn't select every section it passes over. A section is selected right
// away when the cursor arrives slowly, otherwise only once the cursor has
// stayed on it for HOVER_DWELL_MS.
const HOVER_DWELL_MS = 80;
const SLOW_POINTER_PX_PER_MS = 0.45;
const MAX_SPEED_SAMPLE_GAP_MS = 60;

function SectionNav({
  sections,
  activeSection,
  selectedSection,
  onSectionHover,
  onSectionBlur,
  onSectionClick,
}) {
  const lastPointerRef = useRef(null);
  const pendingHoverTimerRef = useRef(null);

  const clearPendingHover = () => {
    if (pendingHoverTimerRef.current !== null) {
      clearTimeout(pendingHoverTimerRef.current);
      pendingHoverTimerRef.current = null;
    }
  };

  useEffect(() => {
    const trackPointer = (event) => {
      lastPointerRef.current = { x: event.clientX, y: event.clientY, t: event.timeStamp };
    };
    window.addEventListener("mousemove", trackPointer, { passive: true });
    return () => {
      window.removeEventListener("mousemove", trackPointer);
      clearPendingHover();
    };
  }, []);

  // mouseenter fires before the mousemove that caused it reaches the window
  // listener, so the last tracked sample is the previous cursor position.
  const getPointerSpeed = (event) => {
    const last = lastPointerRef.current;
    if (!last) return Infinity;
    const elapsed = event.timeStamp - last.t;
    if (elapsed <= 0 || elapsed > MAX_SPEED_SAMPLE_GAP_MS) return Infinity;
    return Math.hypot(event.clientX - last.x, event.clientY - last.y) / elapsed;
  };

  const handleSectionEnter = (section, event) => {
    clearPendingHover();
    if (getPointerSpeed(event) <= SLOW_POINTER_PX_PER_MS) {
      onSectionHover(section);
      return;
    }
    pendingHoverTimerRef.current = setTimeout(() => {
      pendingHoverTimerRef.current = null;
      onSectionHover(section);
    }, HOVER_DWELL_MS);
  };

  const handleListLeave = () => {
    clearPendingHover();
    onSectionBlur();
  };

  return (
    <nav className="projector-sections" aria-label="Learning sections">
      <ul onMouseLeave={handleListLeave}>
        {sections.map((section) => {
          const isActive = activeSection === section;
          return (
            <li key={section}>
              <button
                type="button"
                className={`projector-section-trigger${isActive ? " is-active" : ""}`}
                onMouseEnter={(event) => handleSectionEnter(section, event)}
                onMouseLeave={clearPendingHover}
                onFocus={() => onSectionHover(section)}
                onBlur={onSectionBlur}
                onClick={() => {
                  clearPendingHover();
                  onSectionClick(section);
                }}
                aria-pressed={selectedSection === section}
              >
                {section}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default SectionNav;
