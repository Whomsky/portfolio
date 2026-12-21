const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let active: Animation | undefined
let exiting = false
// Fading the body changes the backdrop sampled by the sticky header's blur.
// Cover the composited page instead, keeping the old paper color through the swap.
const cover = document.createElement('div')
cover.style.cssText = 'position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0'

export function fade(change: () => void) {
  const opacity = cover.isConnected ? getComputedStyle(cover).opacity : '0'
  const paper = getComputedStyle(document.documentElement).backgroundColor
  const color = cover.isConnected ? getComputedStyle(cover).backgroundColor : paper
  if (active) {
    active.onfinish = null
    active.cancel()
  }
  // A second tap before the theme changes cancels the pending switch.
  exiting = !exiting
  if (reduced.matches) {
    cover.remove()
    if (exiting) change()
    exiting = false
    return
  }
  function reveal(from: string, duration: number) {
    active = cover.animate({opacity:[from,'0']}, {duration, easing:'ease-out'})
    active.onfinish = () => cover.remove()
  }
  cover.style.backgroundColor = color
  if (!cover.isConnected) document.body.append(cover)
  if (!exiting) return reveal(opacity, 140)

  const exit = cover.animate({opacity:[opacity,'1'], backgroundColor:[color,paper]},
    {duration:140, easing:'ease-in', fill:'forwards'})
  active = exit
  exit.onfinish = () => {
    exiting = false
    cover.style.backgroundColor = paper
    exit.cancel()
    change()
    reveal('1', 220)
  }
}
