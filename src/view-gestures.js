export function wheelPixels(event, pageHeight) {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? pageHeight : 1;
  return { x: event.deltaX * unit, y: event.deltaY * unit };
}
export const wheelZoomFactor = dy => Math.exp(-Math.max(-250, Math.min(250, dy)) * 0.003);
