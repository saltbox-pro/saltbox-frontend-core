import { useEffect, useState } from "react";

const DEFAULT_WIDTH = 1000;

export function useMinionDrawerSize(open: boolean, fromLink: boolean) {
  const [override, setOverride] = useState<boolean>();
  const [viewport, setViewport] = useState(() => window.innerWidth);
  const canToggle = viewport > DEFAULT_WIDTH;
  const expanded = override ?? fromLink;

  useEffect(() => {
    setOverride(undefined);
  }, [open, fromLink]);

  useEffect(() => {
    if (!open) return;
    const resize = () => setViewport(window.innerWidth);
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [open]);

  // Keep the resizable layout mounted and its saved width intact, even at full width.
  return {
    width: DEFAULT_WIDTH,
    minWidth: expanded ? viewport : Math.min(DEFAULT_WIDTH, viewport),
    canToggle,
    expanded,
    toggle: () => setOverride(!expanded),
  };
}
