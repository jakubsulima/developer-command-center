import { useSyncExternalStore } from "react";

function layoutQuery(minWidth: number) {
  const query = `(min-width: ${minWidth}px)`;
  return {
    snapshot: () => window.matchMedia(query).matches,
    subscribe(listener: () => void) {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    }
  };
}

const desktop = layoutQuery(1200);
const laptop = layoutQuery(1024);
const serverSnapshot = () => false;

export function useDesktopLayout() {
  return useSyncExternalStore(desktop.subscribe, desktop.snapshot, serverSnapshot);
}

export function useLaptopLayout() {
  return useSyncExternalStore(laptop.subscribe, laptop.snapshot, serverSnapshot);
}
