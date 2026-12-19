import { useEffect, useState } from "react";

const read = () => (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);

export function useDevicePixelRatio(): number {
  const [ratio, setRatio] = useState(1);

  useEffect(() => {
    let media: MediaQueryList | undefined;
    const update = () => {
      const current = read();
      setRatio(current);
      media?.removeEventListener("change", update);
      media = window.matchMedia?.(`(resolution: ${current}dppx)`);
      media?.addEventListener("change", update);
    };
    update();
    return () => media?.removeEventListener("change", update);
  }, []);

  return ratio;
}
