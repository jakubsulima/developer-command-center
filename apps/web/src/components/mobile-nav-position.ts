import { createContext, useContext, useLayoutEffect, useRef, type RefObject } from "react";

interface NavFrame {
  nav: HTMLElement;
  width: number;
  height: number;
  labelHeight: number;
  labelOpacity: string;
}

export interface MobileNavPosition {
  activeIndex?: number;
  outgoingFrame?: NavFrame;
}

// Route pages render separate shells, so pass their last visible nav state through App.
export const MobileNavPositionContext = createContext<RefObject<MobileNavPosition> | null>(null);

const motion = { duration: 280, easing: "cubic-bezier(.2, .8, .2, 1)" };

function canAnimateMobileNav() {
  return window.matchMedia("(max-width: 767px)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function readFrame(nav: HTMLElement, label: HTMLElement): NavFrame {
  const { width, height } = nav.getBoundingClientRect();
  return { nav, width, height, labelHeight: label.getBoundingClientRect().height, labelOpacity: getComputedStyle(label).opacity };
}

function enableTabDrag(nav: HTMLElement, indicator: HTMLElement, position: MobileNavPosition) {
  const tabs = Array.from(nav.querySelectorAll<HTMLElement>(":scope > a, :scope > button"));
  let start: Touch | undefined;
  let preview: HTMLElement | undefined;

  function reset() {
    start = undefined;
    if (!preview) return;
    preview.removeAttribute("data-preview");
    preview = undefined;
    indicator.style.transform = `translateX(${(position.activeIndex ?? 0) * 100}%)`;
  }

  function begin(event: TouchEvent) {
    reset();
    if (event.touches.length === 1) start = event.touches[0];
  }

  function indexAt(touch: Touch) {
    const { left, width } = nav.getBoundingClientRect();
    const index = (touch.clientX - left) / width * tabs.length - 0.5;
    return Math.max(0, Math.min(tabs.length - 1, index));
  }

  function move(event: TouchEvent) {
    const touch = event.touches[0];
    if (!start || !touch) return;
    if (!preview) {
      const dx = Math.abs(touch.clientX - start.clientX);
      if (dx < 8) return;
      if (dx <= Math.abs(touch.clientY - start.clientY)) return reset();
      indicator.getAnimations?.().forEach((animation) => animation.cancel());
    }
    const index = indexAt(touch);
    const tab = tabs[Math.round(index)];
    if (!tab) return;
    if (preview !== tab) {
      preview?.removeAttribute("data-preview");
      preview = tab;
      preview.setAttribute("data-preview", "");
    }
    indicator.style.transform = `translateX(${index * 100}%)`;
  }

  function finish(event: TouchEvent) {
    const touch = event.changedTouches[0];
    if (!preview || !touch) return reset();
    event.preventDefault();
    const bounds = nav.getBoundingClientRect();
    const index = Math.round(indexAt(touch));
    const tab = tabs[index];
    reset();
    if (!tab || touch.clientY < bounds.top || touch.clientY > bounds.bottom) return;
    if (tab.matches("a")) {
      if (index === position.activeIndex) return;
      // The indicator already travelled with the finger. Skip the route animation.
      position.activeIndex = index;
      indicator.style.transform = `translateX(${index * 100}%)`;
    }
    tab.click();
  }

  nav.addEventListener("touchstart", begin, { passive: true });
  nav.addEventListener("touchmove", move, { passive: true });
  nav.addEventListener("touchend", finish);
  nav.addEventListener("touchcancel", reset);
  return () => {
    reset();
    nav.removeEventListener("touchstart", begin);
    nav.removeEventListener("touchmove", move);
    nav.removeEventListener("touchend", finish);
    nav.removeEventListener("touchcancel", reset);
  };
}

export function useMobileNavIndicator(loading: boolean, activeRoute: string) {
  const position = useContext(MobileNavPositionContext);
  const indicatorRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const indicator = indicatorRef.current;
    if (!loading && indicator?.parentElement && position) {
      return enableTabDrag(indicator.parentElement, indicator, position.current);
    }
  }, [loading, activeRoute, position]);

  useLayoutEffect(() => {
    const indicator = indicatorRef.current;
    const nav = indicator?.parentElement;
    if (!indicator || !nav) return;

    const activeIndex = Array.from(nav.children).findIndex((item) => item.getAttribute("aria-current") === "page");
    const previousIndex = position?.current.activeIndex;
    if (position) position.current.activeIndex = activeIndex;
    if (activeIndex < 0) return;

    indicator.style.transform = `translateX(${activeIndex * 100}%)`;
    if (previousIndex === undefined || previousIndex < 0 || previousIndex === activeIndex || !canAnimateMobileNav()) return;

    indicator.animate?.([
      { transform: `translateX(${previousIndex * 100}%)`, easing: "cubic-bezier(.4, 0, .7, .52)" },
      { transform: `translateX(${(previousIndex + activeIndex) * 50}%) scale(1.24, .9)`, offset: .4, easing: "cubic-bezier(.3, .72, .45, 1.15)" },
      { transform: indicator.style.transform },
    ], { duration: 340 });
  }, [loading, activeRoute, position]);

  useLayoutEffect(() => {
    const nav = indicatorRef.current?.parentElement;
    const labels = nav?.querySelectorAll<HTMLElement>(".bottom-nav-label");
    const firstLabel = labels?.[0];
    const navPosition = position?.current;
    if (!nav || !labels || !firstLabel || !navPosition) return;

    const previous = navPosition.outgoingFrame;
    navPosition.outgoingFrame = undefined;
    if (previous && previous.nav !== nav && canAnimateMobileNav()) {
      const size = readFrame(nav, firstLabel);
      if (previous.width !== size.width || previous.height !== size.height) {
        nav.animate?.([{ width: `${previous.width}px`, height: `${previous.height}px` }, {}], motion);
      }
      if (previous.labelHeight !== size.labelHeight || previous.labelOpacity !== size.labelOpacity) {
        labels.forEach((label) => {
          label.animate?.([{ maxHeight: `${previous.labelHeight}px`, opacity: previous.labelOpacity }, {}], motion);
        });
      }
    }

    return () => {
      if (!canAnimateMobileNav()) return;
      const frame = readFrame(nav, firstLabel);
      if (frame.width > 0) navPosition.outgoingFrame = frame;
    };
  }, [loading, position]);

  return indicatorRef;
}
