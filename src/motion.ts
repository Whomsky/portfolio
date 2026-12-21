const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let active: Animation | undefined
let exiting = false

export function fade(change: () => void) {
  // Start at the visible opacity, even during the first paint or a previous fade.
  const body = document.body
  const opacity = getComputedStyle(body).opacity
  delete document.documentElement.dataset.enter
  if (active) {
    active.onfinish = null
    active.cancel()
  }
  // A second tap before the theme changes cancels the pending switch.
  exiting = !exiting
  if (reduced.matches) {
    if (exiting) change()
    exiting = false
    return
  }
  if (!exiting) {
    active = body.animate({opacity:[opacity,'1']}, {duration:140, easing:'ease-out'})
    return
  }
  const exit = body.animate({opacity:[opacity,'0']}, {duration:140, easing:'ease-in', fill:'forwards'})
  active = exit
  exit.onfinish = () => {
    exiting = false
    exit.cancel()
    change()
    active = body.animate({opacity:[0,1]}, {duration:220, easing:'ease-out'})
  }
}
