import { useCallback, useEffect, useState } from 'react'
import { loadRates, type RatesState } from './rates'

const OFF: RatesState = { status: 'off', rates: null, error: null }
const LOADING: RatesState = { status: 'loading', rates: null, error: null }

/**
 * Loads exchange rates for the listed currencies the first time conversion is switched on, and
 * again when the list changes. `retry` asks again after an error.
 */
export function useRates(enabled: boolean, codes: readonly string[]): RatesState & { retry: () => void } {
  const [state, setState] = useState<RatesState>(OFF)
  const [attempt, setAttempt] = useState(0)
  const key = codes.join(',')

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    setState((s) => (s.rates ? s : LOADING))
    loadRates(fetch, new Date(), globalThis.localStorage, key.split(',')).then((next) => {
      if (!cancelled) setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [enabled, attempt, key])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { ...(enabled ? state : OFF), retry }
}
