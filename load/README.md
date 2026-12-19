# Load test (k6)

`api-load.js` is a light load test of the Tip Calculator API, written for [k6](https://k6.io), a free load-testing tool from Grafana.

## What it does

- **Load:** 10 virtual users for 1 minute. Each one repeats the same round: is the API alive, the currency list, two rates, one tip calculation, then a 1-second pause. That is about 2 000 requests in total.
- **Only reading:** nothing is created or deleted, so the test data stays as it is.
- **Pass or fail (thresholds):** fewer than 1% of requests fail, 95% of answers come within 800 ms (for all requests and for each kind on its own), and over 99% of checks pass. If one of these is broken, k6 says so and ends with an error.
- **Safe for the free plan:** Cloudflare Workers allow 100 000 requests a day. This test uses about 2% of that, so the API and the site stay up. Don't raise the number of users or the duration much without counting first.

The site itself (GitHub Pages) is never load-tested: those are GitHub's servers, and their rules don't allow it.

## Run it on Windows

If `winget` or `k6` is not recognized, see [docs/TROUBLESHOOTING.md](../docs/TROUBLESHOOTING.md).


1. Install k6 (free), once. In PowerShell:
   ```powershell
   winget install k6 --source winget
   ```
   Then close PowerShell and open it again, so it finds `k6`. Check with `k6 version`.
   (Without winget: download and run https://dl.k6.io/msi/k6-latest-amd64.msi)
2. Go to the repository folder, for example:
   ```powershell
   cd "D:\path\to\TipCalculator"
   ```
3. Run the test:
   ```powershell
   k6 run load/api-load.js
   ```
   It takes about a minute and shows a progress bar.

## Read the result

At the end k6 prints a summary. The lines that matter:

- `checks` - how many checks passed, for example `100.00% ✓ 8000 ✗ 0`.
- `http_req_duration` - answer times: `avg` (average), `p(95)` (95% of answers were faster than this). Each kind of request also has its own line, for example `{ name:rates }`.
- `http_req_failed` - the share of failed requests; it should be `0.00%`.
- `http_reqs` - how many requests were sent and how many per second.
- The thresholds at the top of the summary have a ✓ when met and a ✗ when broken. All ✓ means the test passed.

## Save an HTML report

k6 can save a report with graphs at the end of the run:

```powershell
$env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="k6-report.html"; k6 run load/api-load.js
```

Open `k6-report.html` in the browser. To stop making reports in that PowerShell window, close it or run `Remove-Item Env:K6_WEB_DASHBOARD, Env:K6_WEB_DASHBOARD_EXPORT`.

## Run it in GitHub

On github.com open the repository > **Actions** > **Load test (k6)** > **Run workflow** > **Run workflow**. It runs only by hand, never on a schedule. When it ends, the HTML report is under **Artifacts** at the bottom of the run's page (`k6-report`).

## Test another copy of the API

```powershell
k6 run -e BASE_URL=http://localhost:8787/v1 load/api-load.js
```
