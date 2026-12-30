import { useEffect, useRef, type HTMLAttributes, type PointerEvent } from "react";

const statusHoldDuration = 500;
const statusHoldMoveTolerance = 8;

export function useActionStatusPress(onOpenStatus?: () => void, busy?: boolean): HTMLAttributes<HTMLElement> {
  const press = useRef<{ pointerId: number; x: number; y: number; timer: number } | undefined>(undefined);
  const suppressClick = useRef(false);

  useEffect(() => () => window.clearTimeout(press.current?.timer), []);

  const endPress = (event: PointerEvent<HTMLElement>, cancelled = false) => {
    const activePress = press.current;
    if (!activePress || activePress.pointerId !== event.pointerId) return;
    window.clearTimeout(activePress.timer);
    press.current = undefined;
    delete event.currentTarget.dataset.statusHolding;
    if (cancelled) suppressClick.current = true;
  };

  return {
    onPointerDown: (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      window.clearTimeout(press.current?.timer);
      press.current = undefined;
      suppressClick.current = false;
      const row = event.currentTarget;
      delete row.dataset.statusHolding;
      const target = event.target;
      if (!onOpenStatus || busy || !(target instanceof Element) || target.closest("a:not(.action-list-row-title), button:not(.action-status-icon), input, textarea, select, label, summary, [contenteditable]")) return;
      const statusButton = row.querySelector<HTMLButtonElement>(".action-status-icon");
      const trigger = target.closest<HTMLElement>("a, button") ?? statusButton;
      const timer = window.setTimeout(() => {
        press.current = undefined;
        delete row.dataset.statusHolding;
        if (statusButton?.disabled) return;
        suppressClick.current = true;
        trigger?.focus({ preventScroll: true });
        onOpenStatus();
      }, statusHoldDuration);
      press.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, timer };
      row.style.setProperty("--action-status-hold-duration", `${statusHoldDuration}ms`);
      row.dataset.statusHolding = "";
    },
    onPointerMove: (event) => {
      const activePress = press.current;
      if (activePress && Math.hypot(event.clientX - activePress.x, event.clientY - activePress.y) > statusHoldMoveTolerance) endPress(event, true);
    },
    onPointerUp: endPress,
    onPointerLeave: (event) => endPress(event, true),
    onPointerCancel: (event) => endPress(event, true),
    onContextMenu: (event) => {
      if (press.current || suppressClick.current) event.preventDefault();
    },
    onClickCapture: (event) => {
      if (event.detail === 0 || !suppressClick.current) return;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
