/** Umriss des goldenen Siegels im 64er Raster: ein Kranz aus 16 Bögen. */
export const WAX_PATH = (() => {
  const count = 16;
  const point = (index: number): string => {
    const angle = (index / count) * 2 * Math.PI;
    return `${(32 + 27 * Math.cos(angle)).toFixed(2)} ${(32 + 27 * Math.sin(angle)).toFixed(2)}`;
  };
  const arcs = Array.from({ length: count }, (_, index) => `A5.6 5.6 0 0 1 ${point(index + 1)}`);
  return `M${point(0)}${arcs.join('')}Z`;
})();
