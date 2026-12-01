const paths={
  PAPER:'<path d="M8 3h11l5 5v21H8zM19 3v7h5M12 15h8M12 20h8M12 25h5"/>',
  SPYGLASS:'<path d="m7 25 5-5m-8 8 4-4M12 7l13 13M18 3l11 11-7 8L10 10zM15 5l12 12"/>',
  SUNFLOWER:'<circle cx="16" cy="16" r="6"/><path d="M16 2v5m0 18v5M2 16h5m18 0h5M6 6l4 4m12 12 4 4M6 26l4-4M22 10l4-4"/>',
  BLAZE_POWDER:'<path d="M17 2c3 7-1 9 3 13 2-1 3-3 3-5 8 9 5 19-6 20C4 30 1 19 10 10c-1 5 2 6 4 7 2-5-1-9 3-15z"/>',
  BLACK_CANDLE:'<path d="M10 14h12v15H10zM7 29h18M12 14V9m8 5V9M16 2c-6 5-5 8 0 9 5-1 6-4 0-9z"/>',
  IRON_SWORD:'<path d="M22 3h7v7L13 26l-7-7zM8 17l8 8M3 29l7-7M2 25l5 5"/>',
  NAUTILUS_SHELL:'<path d="M28 23C31 8 23 2 14 4 2 5 1 18 9 23c8 5 16-5 10-10-6-5-13 3-7 7 4 3 8-4 3-5M19 26l-2 4-8-4"/>',
  GHAST_TEAR:'<path d="M16 2C12 9 5 16 5 22a11 11 0 0 0 22 0c0-6-7-13-11-20zM10 23c0 4 3 6 6 6"/>',
  TRIPWIRE_HOOK:'<path d="M8 29V3h16v26M4 29h24M20 18h1M13 6l7 3v20H8V3"/>',
  FERMENTED_SPIDER_EYE:'<path d="M2 16C8 4 24 4 30 16 24 28 8 28 2 16z"/><circle cx="16" cy="16" r="6"/><path d="m12 12 8 8m-8 0 8-8"/>',
  BONE:'<path d="M6 7a4 4 0 1 1 6-5l18 18a4 4 0 0 1-4 6 4 4 0 0 1-6 4L2 12a4 4 0 0 1 4-5z"/>'
};
export function pathwaySigil(emblem) {
  const shape=paths[emblem]||'<path d="m16 2 5 9 9 5-9 5-5 9-5-9-9-5 9-5z"/>';
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
}
