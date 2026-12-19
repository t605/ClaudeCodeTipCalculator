// Light load test of the Tip Calculator API with k6 (https://k6.io).
// 10 virtual users for 1 minute, read-only requests only: health, the currency list, rates and
// the tip calculation (which saves nothing). That is about 2 000 requests, far below the free
// Cloudflare limit of 100 000 a day, so the API and the site stay up.
//
// Run:            k6 run load/api-load.js
// Another copy:   k6 run -e BASE_URL=http://localhost:8787/v1 load/api-load.js
import http from 'k6/http'
import { check, group, sleep } from 'k6'

const BASE_URL = (__ENV.BASE_URL || 'https://tip-calculator-api.yeruhi.workers.dev/v1').replace(/\/+$/, '')

export const options = {
  vus: 10,
  duration: '1m',
  thresholds: {
    // Fewer than 1% of requests may fail.
    http_req_failed: ['rate<0.01'],
    // 95% of answers within 800 ms, and every kind of request on its own too.
    http_req_duration: ['p(95)<800'],
    'http_req_duration{name:health}': ['p(95)<800'],
    'http_req_duration{name:currencies}': ['p(95)<800'],
    'http_req_duration{name:rates}': ['p(95)<800'],
    'http_req_duration{name:calculate}': ['p(95)<800'],
    // Almost every check must pass.
    checks: ['rate>0.99'],
  },
}

const JSON_HEADERS = { headers: { 'Content-Type': 'application/json' } }

export default function () {
  group('read the API', () => {
    const health = http.get(`${BASE_URL}/health`, { tags: { name: 'health' } })
    check(health, {
      'health: status 200': (r) => r.status === 200,
      'health: status ok': (r) => r.json('status') === 'ok',
    })

    const currencies = http.get(`${BASE_URL}/currencies?enabled=true`, { tags: { name: 'currencies' } })
    check(currencies, {
      'currencies: status 200': (r) => r.status === 200,
      'currencies: USD is listed': (r) => (r.json('items') || []).some((c) => c.code === 'USD'),
    })

    const rates = http.get(`${BASE_URL}/rates?base=USD&quotes=EUR,ILS`, { tags: { name: 'rates' } })
    check(rates, {
      'rates: status 200': (r) => r.status === 200,
      'rates: two rates above 0': (r) => (r.json('rates') || []).filter((x) => x.rate > 0).length === 2,
    })

    const body = JSON.stringify({ bill: 321, tipPercent: 10, people: 2, currency: 'USD' })
    const calc = http.post(`${BASE_URL}/calculate`, body, { ...JSON_HEADERS, tags: { name: 'calculate' } })
    check(calc, {
      'calculate: status 200': (r) => r.status === 200,
      'calculate: total is 353.10': (r) => r.json('formatted.total') === '353.10',
    })
  })

  // Like a person who reads the answer before the next step.
  sleep(1)
}
