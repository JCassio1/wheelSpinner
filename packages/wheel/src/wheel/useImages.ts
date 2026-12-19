import { useEffect, useMemo, useState } from "react";

export function useImages(urls: readonly (string | undefined)[]): ReadonlyMap<string, HTMLImageElement> {
  const key = useMemo(
    () => Array.from(new Set(urls.filter((u): u is string => Boolean(u)))).sort().join("\n"),
    [urls],
  );
  const [images, setImages] = useState<ReadonlyMap<string, HTMLImageElement>>(() => new Map());

  useEffect(() => {
    const wanted = key ? key.split("\n") : [];
    let active = true;

    setImages((previous) => {
      const kept = new Map<string, HTMLImageElement>();
      for (const url of wanted) {
        const image = previous.get(url);
        if (image) kept.set(url, image);
      }
      return kept.size === previous.size ? previous : kept;
    });

    for (const url of wanted) {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        if (!active) return;
        setImages((previous) => {
          if (previous.get(url) === image) return previous;
          const next = new Map(previous);
          next.set(url, image);
          return next;
        });
      };
      image.src = url;
    }

    return () => {
      active = false;
    };
  }, [key]);

  return images;
}
