import { useEffect, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

export function usePreviewHistory(fallback: (id: string) => HTMLElement | null | undefined) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const id = params.get("preview");
  const previous = useRef(id);
  const trigger = useRef<HTMLElement | null>(null);
  const origin = useRef<string | null>(null);

  useEffect(() => {
    const closed = previous.current;
    previous.current = id;
    if (!closed || id) return;
    const target = trigger.current;
    trigger.current = null;
    origin.current = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
    if (!target || document.activeElement !== target) fallback(closed)?.focus({ preventScroll: true });
  }, [id, fallback]);

  function openPreview(item: { id: string }, button: HTMLElement) {
    trigger.current = button;
    if (!id) origin.current = location.key;
    const next = new URLSearchParams(params);
    next.set("preview", item.id);
    setParams(next, { replace: Boolean(id), state: { ...location.state, previewOrigin: origin.current } });
  }

  function closePreview() {
    // Only pop entries created from this mounted list. Deep links have no known predecessor.
    if (origin.current && location.state?.previewOrigin === origin.current) {
      navigate(-1);
      return;
    }
    const next = new URLSearchParams(params);
    next.delete("preview");
    setParams(next, { replace: true, state: location.state });
  }
  return { openPreview, closePreview };
}
