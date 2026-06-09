// Type declaration for the Mekari Pixel Design System UMD bundle.
// The bundle exposes itself at window.MekariPixelDesignSystem_513218.
// No file outside client/src/ds/ may reference this global directly.

import type { MekariPixelDS } from "./types";

declare global {
  interface Window {
    MekariPixelDesignSystem_513218: MekariPixelDS;
    // The layout exposes React and ReactDOM so the UMD bundle can resolve them.
    React: typeof import("react");
    ReactDOM: typeof import("react-dom");
  }
}
