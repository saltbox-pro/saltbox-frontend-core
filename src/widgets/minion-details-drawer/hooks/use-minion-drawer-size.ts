import { useViewportWidth } from "@saltbox/saltbox-frontend-common";
import { useEffect, useState } from "react";

const DEFAULT_WIDTH = 1000;
const LIST_OFFSET = 96;

export function useMinionDrawerSize(open: boolean, fromLink: boolean) {
  const [override, setOverride] = useState<boolean>();
  const viewport = useViewportWidth(open);
  const canToggle = viewport > DEFAULT_WIDTH;
  const expanded = override ?? fromLink;

  useEffect(() => {
    setOverride(undefined);
  }, [open, fromLink]);

  const minWidth = expanded ? viewport : Math.min(DEFAULT_WIDTH, viewport);

  // Keep the resizable layout mounted and its saved width intact, even at full width.
  return {
    width: DEFAULT_WIDTH,
    minWidth,
    maxWidth: Math.max(minWidth, viewport - LIST_OFFSET),
    canToggle,
    expanded,
    animateWidth: open && override !== undefined,
    toggle: () => setOverride(!expanded),
  };
}
