import { useEffect, useRef, useState } from 'react'

/** A number that runs from its old value to its new one. Use only where screen readers do not listen. */
export function Count({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = from.current
    if (start === value || matchMedia('(prefers-reduced-motion: reduce)').matches) { from.current = value; setShown(value); return }
    const began = performance.now()
    let id = 0
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - began) / 900), at = t === 1 ? value : start + (value - start) * (1 - (1 - t) ** 3)
      from.current = at; setShown(at)
      if (t < 1) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [value])
  const digits = String(value).split('.')[1]?.length ?? 0
  return <>{shown === value ? value : shown.toFixed(digits)}</>
}
