import { useEffect, useState, type RefObject } from "react";

export function useElementSize(ref: RefObject<HTMLElement | null>, enabled = true): number {
  const [size, setSize] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;

    const update = (width: number) => setSize(Math.max(0, Math.floor(width)));
    update(element.getBoundingClientRect().width);

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, enabled]);

  return size;
}
