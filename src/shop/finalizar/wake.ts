// The jet's course between the buoys: half a sine wave from one buoy to the next, alternating sides,
// like the slalom lines on the expedition pages.
export function wakeX(y: number, stops: number[], cx: number, amp: number) {
  for (let index = 0; index < stops.length - 1; index++) {
    if (y <= stops[index + 1]) {
      const t = Math.max(0, (y - stops[index]) / (stops[index + 1] - stops[index]))
      return cx + (index % 2 ? -1 : 1) * amp * Math.sin(Math.PI * t)
    }
  }
  return cx
}

// SVG path from `top` down to the last buoy, one point every 5 px; dx shifts it sideways (the foam lines).
export function wakePath(stops: number[], cx: number, amp: number, top: number, dx = 0) {
  const end = stops[stops.length - 1] ?? top
  let path = ''
  for (let y = top; y <= end + 0.1; y += 5) {
    path += (path ? 'L' : 'M') + (wakeX(y, stops, cx, amp) + dx).toFixed(1) + ' ' + y.toFixed(1)
  }
  return path
}
