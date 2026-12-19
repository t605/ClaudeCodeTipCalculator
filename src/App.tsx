import { useEffect, useState } from 'react'
import {
  calculate,
  isShareCancel,
  MAX_PEOPLE,
  MAX_TIP_PERCENT,
  parsePeople,
  peopleError,
  sanitizeDecimal,
  tipError,
} from './calc'
import { formatOf, keepOrDefault } from './currencies'
import { DEFAULT_CURRENCY, formatAmount } from './money'
import { convert, formatRate, rateBetween } from './rates'
import { useCurrencyList } from './useCurrencyList'
import { useRates } from './useRates'
import logo from './assets/logo.png'
import './App.css'

/** Bill, Tip and Number of people start empty (shown as the 0.00, 0 and 1 placeholders), so nothing has to be erased first. */
const DEFAULTS = { bill: '', tip: '', currency: DEFAULT_CURRENCY as string, people: '' }

/** Shown in a result box while the tip or the number of people is out of range. */
const NO_VALUE = '—'

function App() {
  const [bill, setBill] = useState(DEFAULTS.bill)
  const [tip, setTip] = useState(DEFAULTS.tip)
  const [currency, setCurrency] = useState<string>(DEFAULTS.currency)
  const [people, setPeople] = useState(DEFAULTS.people)
  /** Closed at start, so someone paying alone is not distracted by it. */
  const [splitOpen, setSplitOpen] = useState(false)
  const [shareNote, setShareNote] = useState('')
  /** Second currency to show the total in; '' means no conversion. */
  const [convertTo, setConvertTo] = useState<string>('')
  /** The site's own currencies at first, then the Tip Calculator API's list when it answers. */
  const list = useCurrencyList()
  const codes = list.currencies.map((c) => c.code)
  const rates = useRates(convertTo !== '', codes)
  const formatMoney = (value: number, code: string) => formatAmount(value, formatOf(code, list.currencies))
  const isListed = (value: string) => codes.includes(value)

  // A currency switched off in the API disappears from the list: fall back to USD or no conversion.
  useEffect(() => {
    setCurrency((c) => keepOrDefault(c, list.currencies))
    setConvertTo((c) => (c === '' || list.currencies.some((o) => o.code === c) ? c : ''))
  }, [list.currencies])

  const tipProblem = tipError(tip)
  const peopleProblem = peopleError(people)
  const result = calculate(bill, tip, people)
  const show = (value: number | undefined) => (value === undefined ? NO_VALUE : formatMoney(value, currency))
  const showConverted = (value: number | undefined) =>
    value === undefined || convertTo === '' || !rates.rates
      ? NO_VALUE
      : formatMoney(convert(value, currency, convertTo, rates.rates), convertTo)

  const changeCurrency = (next: string) => {
    setCurrency(next)
    // Converting into the same currency means nothing, so switch conversion off.
    if (next === convertTo) setConvertTo('')
  }

  const reset = () => {
    setBill(DEFAULTS.bill)
    setTip(DEFAULTS.tip)
    setCurrency(DEFAULTS.currency)
    setPeople(DEFAULTS.people)
    setSplitOpen(false)
    setConvertTo('')
    setShareNote('')
  }

  const flashNote = (text: string) => {
    setShareNote(text)
    setTimeout(() => setShareNote(''), 2500)
  }

  const share = async () => {
    if (!result) {
      flashNote('Fix the highlighted field first')
      return
    }
    const text =
      `Bill ${bill || '0'} ${currency}, tip ${tip || '0'}%: tip ${formatMoney(result.tipAmount, currency)}, ` +
      `total ${formatMoney(result.total, currency)} ${currency}. ` +
      `Split between ${parsePeople(people)}: ${formatMoney(result.totalPerPerson, currency)} ${currency} each.` +
      (convertTo !== '' && rates.rates
        ? ` In ${convertTo}: total ${showConverted(result.total)}, ` +
          `${showConverted(result.totalPerPerson)} each (rates of ${rates.rates.date}).`
        : '')
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Tip calculator', text })
        return
      }
      await navigator.clipboard.writeText(text)
      flashNote('Copied to clipboard')
    } catch (error) {
      // Closing the share sheet is a normal choice, not an error.
      if (isShareCancel(error)) return
      flashNote('Could not share')
    }
  }

  return (
    <main className="page">
      <section className="card" aria-label="Tip calculator">
        <header className="header">
          <span className="logo" data-testid="logo" aria-hidden="true">
            <img src={logo} width={93} height={66} alt="" />
          </span>
          <h1 className="title" data-testid="app-title">Tip Calculator</h1>
        </header>

        <div className="field">
          <label htmlFor="bill">Bill</label>
          <div className="input">
            <input
              id="bill" data-testid="bill-input"
              inputMode="decimal"
              placeholder="0.00"
              value={bill}
              onChange={(e) => setBill(sanitizeDecimal(e.target.value))}
            />
            <select
              aria-label="Currency" data-testid="currency-select"
              data-source={list.source}
              className="unit-select"
              value={currency}
              onChange={(e) => {
                if (isListed(e.target.value)) changeCurrency(e.target.value)
              }}
            >
              {codes.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="tip">Tip (0–{MAX_TIP_PERCENT}%)</label>
          <div className={'input' + (tipProblem ? ' invalid' : '')}>
            <input
              id="tip"
              data-testid="tip-input"
               inputMode="decimal"
              placeholder="0"
              maxLength={6}
              value={tip}
              aria-invalid={tipProblem ? true : undefined}
              aria-describedby={tipProblem ? 'tip-error' : undefined}
              onChange={(e) => setTip(sanitizeDecimal(e.target.value))}
            />
            <span className="unit">%</span>
          </div>
          {tipProblem && (
            <p id="tip-error" data-testid="tip-error" className="error" role="alert">
              {tipProblem}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="tip-amount">Tip amount</label>
          <div className="input readonly">
            <output id="tip-amount" data-testid="tip-amount">{show(result?.tipAmount)}</output>
            <span className="unit">{currency}</span>
          </div>
        </div>

        <div className="field">
          <label htmlFor="total">Total</label>
          <div className="input readonly total">
            <output id="total" data-testid="total">{show(result?.total)}</output>
            <span className="unit">{currency}</span>
          </div>
        </div>

        <div className="field">
          <label htmlFor="convert-to">Convert to</label>
          <div className="input">
            <select
              id="convert-to" data-testid="convert-select"
              className="convert-select"
              value={convertTo}
              onChange={(e) => setConvertTo(isListed(e.target.value) ? e.target.value : '')}
            >
              <option value="">No conversion</option>
              {codes.filter((c) => c !== currency).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {convertTo !== '' && (
          <div className="convert-body">
            <div className="field">
              <label htmlFor="converted-total">Total in {convertTo}</label>
              <div className="input readonly total">
                <output id="converted-total" data-testid="converted-total">{showConverted(result?.total)}</output>
                <span className="unit">{convertTo}</span>
              </div>
            </div>
            <p
              data-testid="rates-note"
              className={'rates-note' + (rates.status === 'error' ? ' error' : '')}
              role="status"
              data-status={rates.status}
              data-source={rates.rates?.source}
            >
              {rates.status === 'loading' && 'Loading exchange rates…'}
              {(rates.status === 'ready' || rates.status === 'saved') && rates.rates && (
                <>
                  1 {currency} = {formatRate(rateBetween(currency, convertTo, rates.rates), formatOf(convertTo, list.currencies))} {convertTo}
                  {' · '}
                  {rates.status === 'saved' ? 'offline, saved rates of ' : 'rates of '}
                  {rates.rates.date} ({rates.rates.source === 'api' ? 'Frankfurter via Tip Calculator API' : 'Frankfurter'})
                </>
              )}
              {rates.status === 'error' && 'Exchange rates are unavailable. Check the internet connection.'}
            </p>
            {rates.status === 'error' && (
              <button type="button" className="retry" data-testid="rates-retry" onClick={rates.retry}>
                Try again
              </button>
            )}
          </div>
        )}

        <div className="split">
          <button
            type="button"
            className="split-toggle" data-testid="split-toggle"
            aria-expanded={splitOpen}
            aria-controls="split-body"
            onClick={() => setSplitOpen((o) => !o)}
          >
            <svg
              className={'chevron' + (splitOpen ? '' : ' closed')}
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 15l6-6 6 6" />
            </svg>
            Are you splitting the bill?
          </button>

          {splitOpen && (
            <div id="split-body" data-testid="split-body" className="split-body">
              <div className="field">
                <label htmlFor="people">Number of people (1–{MAX_PEOPLE})</label>
                <div className={'input' + (peopleProblem ? ' invalid' : '')}>
                  <input
                    id="people"
                    data-testid="people-input"
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="1"
                    value={people}
                    aria-invalid={peopleProblem ? true : undefined}
                    aria-describedby={peopleProblem ? 'people-error' : undefined}
                    onChange={(e) => setPeople(e.target.value.replace(/\D/g, ''))}
                  />
                </div>
                {peopleProblem && (
                  <p id="people-error" data-testid="people-error" className="error" role="alert">
                    {peopleProblem}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor="tip-per-person">Tip per person</label>
                <div className="input readonly">
                  <output id="tip-per-person" data-testid="tip-per-person">{show(result?.tipPerPerson)}</output>
                  <span className="unit">{currency}</span>
                </div>
              </div>

              <div className="field">
                <label htmlFor="total-per-person">Total per person</label>
                <div className="input readonly total">
                  <output id="total-per-person" data-testid="total-per-person">{show(result?.totalPerPerson)}</output>
                  <span className="unit">{currency}</span>
                </div>
              </div>

              {convertTo !== '' && (
                <div className="field">
                  <label htmlFor="converted-per-person">Total per person in {convertTo}</label>
                  <div className="input readonly total">
                    <output id="converted-per-person" data-testid="converted-per-person">{showConverted(result?.totalPerPerson)}</output>
                    <span className="unit">{convertTo}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="actions">
          <button type="button" className="action share" data-testid="share-button" onClick={share}>
            <span className="share-icon" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.6 10.5l7-4M8.6 13.5l7 4" stroke="currentColor" strokeWidth="2" />
              </svg>
            </span>
            Share result
          </button>
          <button type="button" className="action" onClick={reset} data-testid="clear-button">
            Clear all changes
          </button>
          <p className="note" data-testid="share-note" role="status">
            {shareNote}
          </p>
          <p className="version" data-testid="app-version">
            Version {__APP_VERSION__}
          </p>
        </footer>
      </section>
    </main>
  )
}

export default App
