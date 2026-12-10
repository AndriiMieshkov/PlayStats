/**
 * Runs fn at most once per `ms`: the first call schedules it and later calls in that window join it.
 * Live events can arrive in bursts (or be spammed), so the reloads they trigger stay at a fixed rate.
 */
export function throttle(fn: () => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const run = () => {
    if (timer !== undefined) return
    timer = setTimeout(() => {
      timer = undefined
      fn()
    }, ms)
  }
  run.cancel = () => {
    clearTimeout(timer)
    timer = undefined
  }
  return run
}
