import { useState } from 'react'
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
import { CURRENCIES, type Currency, DEFAULT_CURRENCY, formatMoney, isCurrency } from './money'
import logo from './assets/logo.png'
import './App.css'

const DEFAULTS = { bill: '321.00', tip: '10', currency: DEFAULT_CURRENCY as Currency, people: '2' }

/** Shown in a result box while the tip or the number of people is out of range. */
const NO_VALUE = '—'

function App() {
  const [bill, setBill] = useState(DEFAULTS.bill)
  const [tip, setTip] = useState(DEFAULTS.tip)
  const [currency, setCurrency] = useState<Currency>(DEFAULTS.currency)
  const [people, setPeople] = useState(DEFAULTS.people)
  const [splitOpen, setSplitOpen] = useState(true)
  const [shareNote, setShareNote] = useState('')

  const tipProblem = tipError(tip)
  const peopleProblem = peopleError(people)
  const result = calculate(bill, tip, people)
  const show = (value: number | undefined) => (value === undefined ? NO_VALUE : formatMoney(value, currency))

  const reset = () => {
    setBill(DEFAULTS.bill)
    setTip(DEFAULTS.tip)
    setCurrency(DEFAULTS.currency)
    setPeople(DEFAULTS.people)
    setSplitOpen(true)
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
      `Split between ${parsePeople(people)}: ${formatMoney(result.totalPerPerson, currency)} ${currency} each.`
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
          <span className="logo" aria-hidden="true">
            <img src={logo} width={93} height={66} alt="" />
          </span>
          <h1 className="title">Tip Calculator</h1>
        </header>

        <div className="field">
          <label htmlFor="bill">Bill</label>
          <div className="input">
            <input
              id="bill"
              inputMode="decimal"
              placeholder="0.00"
              value={bill}
              onChange={(e) => setBill(sanitizeDecimal(e.target.value))}
            />
            <select
              aria-label="Currency"
              className="unit-select"
              value={currency}
              onChange={(e) => {
                if (isCurrency(e.target.value)) setCurrency(e.target.value)
              }}
            >
              {CURRENCIES.map((c) => (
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
            <p id="tip-error" className="error" role="alert">
              {tipProblem}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="tip-amount">Tip amount</label>
          <div className="input readonly">
            <output id="tip-amount">{show(result?.tipAmount)}</output>
            <span className="unit">{currency}</span>
          </div>
        </div>

        <div className="field">
          <label htmlFor="total">Total</label>
          <div className="input readonly total">
            <output id="total">{show(result?.total)}</output>
            <span className="unit">{currency}</span>
          </div>
        </div>

        <div className="split">
          <button
            type="button"
            className="split-toggle"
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
            <div id="split-body" className="split-body">
              <div className="field">
                <label htmlFor="people">Number of people (1–{MAX_PEOPLE})</label>
                <div className={'input' + (peopleProblem ? ' invalid' : '')}>
                  <input
                    id="people"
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
                  <p id="people-error" className="error" role="alert">
                    {peopleProblem}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor="tip-per-person">Tip per person</label>
                <div className="input readonly">
                  <output id="tip-per-person">{show(result?.tipPerPerson)}</output>
                  <span className="unit">{currency}</span>
                </div>
              </div>

              <div className="field">
                <label htmlFor="total-per-person">Total per person</label>
                <div className="input readonly total">
                  <output id="total-per-person">{show(result?.totalPerPerson)}</output>
                  <span className="unit">{currency}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <footer className="actions">
          <button type="button" className="action share" onClick={share}>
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
          <button type="button" className="action" onClick={reset}>
            Clear all changes
          </button>
          <p className="note" role="status">
            {shareNote}
          </p>
        </footer>
      </section>
    </main>
  )
}

export default App
