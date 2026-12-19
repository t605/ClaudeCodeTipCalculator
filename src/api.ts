// Address of the Tip Calculator API (api/ in this repository). A build can point at another
// copy with VITE_API_URL, for example http://localhost:8787/v1 while running the API locally.
export const API_URL: string = ((import.meta.env.VITE_API_URL as string | undefined) || 'https://tip-calculator-api.yeruhi.workers.dev/v1').replace(/\/+$/, '')

/** How long the site waits for the API or Frankfurter before it gives up and uses its fallback. */
export const REQUEST_TIMEOUT_MS = 5000

/** GET a JSON answer. Throws with a plain message when the service can't be reached, answers an error or sends something unreadable. */
export async function getJson(url: string, fetchImpl: typeof fetch = fetch, serviceName = 'The exchange-rate service'): Promise<unknown> {
  let response: Response
  try {
    const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(REQUEST_TIMEOUT_MS) : undefined
    response = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal })
  } catch {
    throw new Error(`${serviceName} could not be reached.`)
  }
  if (!response.ok) throw new Error(`${serviceName} answered with an error (${response.status}).`)
  try {
    return await response.json()
  } catch {
    throw new Error(`${serviceName} sent an answer that could not be read.`)
  }
}
