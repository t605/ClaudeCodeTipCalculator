import { useCallback, useEffect, useState } from 'react'
import { loadRates, type RatesState } from './rates'

const OFF: RatesState = { status: 'off', rates: null, error: null }
const LOADING: RatesState = { status: 'loading', rates: null, error: null }

/** Loads exchange rates the first time conversion is switched on. `retry` asks again after an error. */
export function useRates(enabled: boolean): RatesState & { retry: () => void } {
  const [state, setState] = useState<RatesState>(OFF)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    setState((s) => (s.rates ? s : LOADING))
    loadRates().then((next) => {
      if (!cancelled) setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [enabled, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { ...(enabled ? state : OFF), retry }
}
