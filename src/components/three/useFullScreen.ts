import { useEffect, useState, type RefObject } from 'react'

/**
 * Show one element full screen, using the browser's own full-screen mode
 * (Esc leaves it, as usual). `supported` is false where the browser can't
 * do this for part of a page (e.g. Safari on iPhone), so the button can be
 * left out rather than do nothing.
 */
export function useFullScreen(ref: RefObject<HTMLElement | null>) {
  const [isFull, setIsFull] = useState(false)
  const supported = typeof document !== 'undefined' && document.fullscreenEnabled === true

  useEffect(() => {
    const onChange = () => setIsFull(document.fullscreenElement !== null && document.fullscreenElement === ref.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [ref])

  function toggle() {
    const el = ref.current
    if (!el) return
    // A refusal (e.g. not allowed in this frame) just leaves the view as it is.
    if (document.fullscreenElement === el) void document.exitFullscreen().catch(() => {})
    else void el.requestFullscreen().catch(() => {})
  }

  return { supported, isFull, toggle }
}
