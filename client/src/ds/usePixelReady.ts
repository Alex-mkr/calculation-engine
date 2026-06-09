"use client";

// Returns true once window.MekariPixelDesignSystem_513218 is available.
// Components can render a skeleton while false to avoid a flash of unstyled content.

import { useEffect, useState } from "react";

export function usePixelReady(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Sync check: if the bundle already loaded (cached or fast connection) mark
    // ready immediately rather than waiting for the first interval tick.
    if (typeof window !== "undefined" && window.MekariPixelDesignSystem_513218) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: sync guard before setInterval subscription
      setReady(true);
      return;
    }

    // Poll until the bundle is available. afterInteractive fires after hydration so
    // the bundle should arrive within one or two 50ms ticks on a warm connection.
    const id = setInterval(() => {
      if (typeof window !== "undefined" && window.MekariPixelDesignSystem_513218) {
        setReady(true);
        clearInterval(id);
      }
    }, 50);
    return () => clearInterval(id);
  }, []);

  return ready;
}
