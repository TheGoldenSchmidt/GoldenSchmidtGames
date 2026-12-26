/**
 * Layout of the pictures of Doppelgänger (src/assets/doppelgaenger/), shared by the canvas and by
 * scripts/assets/render-doppelgaenger-sprites.mjs. Lengths in field units unless noted.
 *
 * figuren.webp: one row per direction (row 0 looks right, then clockwise), one column per picture.
 * markt.webp: the obstacles of the square side by side, in the order of `PROPS`.
 */
export const SHEET = {
  cell: 128, dirs: 8, cols: 15,
  stand: 0, walk: { from: 1, count: 8 }, strike: { from: 9, count: 3 }, fall: { from: 12, count: 3 },
  /** Figure height and width of a cell. */
  tall: 1.75, span: 2.7,
  /** Height of the feet in a cell, as a share of it. */
  foot: .76
} as const;

/** Camera of the pictures: degrees above the horizon. Figures are seen flatter, so their faces stay visible. */
export const PITCH = { figures: 30, market: 45 } as const;
export const PROP_CELL = 224;
export const PROPS = {
  kinds: ["fruit", "bread", "pots", "cloth", "fountain", "crates"],
  /** Width of a cell; the middle of the footprint stands at `foot` of its height. */
  span: 4.2, foot: .56
} as const;
