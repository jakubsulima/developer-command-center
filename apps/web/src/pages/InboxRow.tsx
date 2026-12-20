import { useRef, useState, type ReactNode } from "react";

type RowAction = { label: string; icon: ReactNode; onClick: () => void };
type Props = {
  id: string;
  selected: boolean;
  disabled: boolean;
  swipe?: { right: RowAction; left?: RowAction };
  children: ReactNode;
};

const threshold = 80;

export function InboxRow({ id, selected, disabled, swipe, children }: Props) {
  const start = useRef<{ x: number; y: number; horizontal: boolean } | undefined>(undefined);
  const [drag, setDrag] = useState<number>();
  const suppressClick = useRef(false);
  const offset = Math.max(swipe?.left ? -threshold : 0, Math.min(threshold, drag ?? 0));

  function begin(point: { clientX: number; clientY: number }) {
    suppressClick.current = false;
    start.current = { x: point.clientX, y: point.clientY, horizontal: false };
  }

  function move(point: { clientX: number; clientY: number }) {
    const from = start.current;
    if (!from) return;
    const dx = point.clientX - from.x;
    const dy = Math.abs(point.clientY - from.y);
    if (!from.horizontal) {
      if (Math.max(Math.abs(dx), dy) < 8) return;
      if (Math.abs(dx) <= 1.5 * dy) return cancel();
      from.horizontal = true;
      suppressClick.current = true;
    }
    setDrag(dx);
  }

  function finish(point?: { clientX: number; clientY: number }) {
    const from = start.current;
    cancel();
    if (!from?.horizontal || !point || !swipe || disabled) return;
    const dx = point.clientX - from.x;
    if (Math.abs(dx) < threshold || Math.abs(dx) <= 1.5 * Math.abs(point.clientY - from.y)) return;
    const action = dx > 0 ? swipe.right : swipe.left;
    action?.onClick();
  }

  function cancel() {
    start.current = undefined;
    setDrag(undefined);
  }

  return <li className="workspace-list-row inbox-result-row" data-inbox-id={id}
    data-selected={selected || undefined} tabIndex={-1}
    data-ready={Math.abs(offset) === threshold || undefined}
    data-slide={swipe ? (drag === undefined ? "idle" : "dragging") : undefined}
    style={swipe ? { "--slide": `${offset}px` } as React.CSSProperties : undefined}
    onTouchStart={event => {
      const point = event.touches[0];
      if (!swipe || disabled || event.touches.length !== 1 || !point) return cancel();
      begin(point);
    }}
    onTouchMove={event => {
      const point = event.touches[0];
      if (!point || event.touches.length !== 1) return cancel();
      move(point);
    }}
    onTouchCancel={cancel}
    onTouchEnd={event => finish(event.changedTouches[0])}
    onContextMenu={event => {
      if (start.current) event.preventDefault();
    }}
    onDragStart={event => { if (swipe) event.preventDefault(); }}
    onPointerDown={event => {
      if (!swipe || disabled || event.pointerType === "touch" || event.button !== 0) return;
      begin(event);
    }}
    onPointerMove={event => {
      if (event.pointerType === "touch" || !start.current) return;
      move(event);
      if (start.current?.horizontal) event.currentTarget.setPointerCapture?.(event.pointerId);
    }}
    onPointerLeave={event => {
      if (start.current && event.pointerType !== "touch" && !event.currentTarget.hasPointerCapture?.(event.pointerId)) cancel();
    }}
    onPointerCancel={event => { if (event.pointerType !== "touch") cancel(); }}
    onPointerUp={event => { if (event.pointerType !== "touch") finish(event); }}
    onClickCapture={event => {
      if (suppressClick.current && event.detail) {
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      }
    }}>
    {children}
    {swipe && <span className="inbox-swipe" data-side="right" aria-hidden="true">{swipe.right.icon}</span>}
    {swipe?.left && <span className="inbox-swipe" data-side="left" aria-hidden="true">{swipe.left.icon}</span>}
  </li>;
}
