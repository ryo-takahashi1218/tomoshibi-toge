export const LOGICAL_WIDTH = 960;
export const LOGICAL_HEIGHT = 540;

export function viewSize(portrait) {
  return portrait
    ? { width: LOGICAL_HEIGHT, height: LOGICAL_WIDTH }
    : { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT };
}

export function toView({ x, y }, portrait) {
  return portrait ? { x: LOGICAL_HEIGHT - y, y: x } : { x, y };
}

export function toLogical({ x, y }, portrait) {
  return portrait ? { x: y, y: LOGICAL_HEIGHT - x } : { x, y };
}
