import { useEffect, useState } from 'react'
import { BUILT_IN_CURRENCIES, loadCurrencyList, type CurrencyOption, type CurrencySource } from './currencies'

/** Starts with the site's own currencies, so the page works at once, and switches to the API's list when it answers. */
export function useCurrencyList(): { currencies: CurrencyOption[]; source: CurrencySource } {
  const [state, setState] = useState<{ currencies: CurrencyOption[]; source: CurrencySource }>({
    currencies: BUILT_IN_CURRENCIES,
    source: 'built-in',
  })
  useEffect(() => {
    let cancelled = false
    loadCurrencyList().then((next) => {
      if (!cancelled && next.source === 'api') setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return state
}
