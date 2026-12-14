import { useSyncExternalStore } from "react";

function layoutQuery(query: string) {
  return {
    snapshot: () => window.matchMedia(query).matches,
    subscribe(listener: () => void) {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    }
  };
}

const desktop = layoutQuery("(min-width: 1200px)");
const laptop = layoutQuery("(min-width: 1024px)");
const mobile = layoutQuery("(max-width: 767px)");
export function useMobileLayout() {
  return useSyncExternalStore(mobile.subscribe, mobile.snapshot, serverSnapshot);
}
const serverSnapshot = () => false;

export function useDesktopLayout() {
  return useSyncExternalStore(desktop.subscribe, desktop.snapshot, serverSnapshot);
}

export function useLaptopLayout() {
  return useSyncExternalStore(laptop.subscribe, laptop.snapshot, serverSnapshot);
}
