# ServiceOps Dashboard

A dashboard for an operations lead reviewing service usage, reliability, and cost. Express serves the API and a frontend built with plain HTML, CSS, and JavaScript.

## Run locally

Install Node.js 20 or later. From the project folder, run `npm ci` once to install dependencies, then start the app with `npm start`. In Windows PowerShell, use `npm.cmd ci` and `npm.cmd start`.

Open [the dashboard](http://127.0.0.1:3000/). If port 3000 is in use, set a different port before starting. For example, in PowerShell run `$env:PORT = '4173'`, then `npm.cmd start`, and open [port 4173](http://127.0.0.1:4173/).

## Using the dashboard

The three KPIs show the request-weighted error rate, the highest reported daily p95 latency with its service and date, and net cost per 1,000 requests. Choose a service or an inclusive date range and select **Apply filters** to update the KPIs and usage table together. **Reset** restores the full view. The data-quality panel always describes the entire dataset.

## Data handling

- The original `data/service-usage.json` is preserved. The API removes one exact duplicate when loading the data.
- Two missing p95 latency values display as an em dash. They are skipped when finding the peak.
- The negative cost stays visible in the table and is included in net cost.
- `Payments-API` is labeled **Unverified** and kept separate from `payments-api`. Service filters match the original spelling and case.

## Project structure

- `src/server.js` starts Express. `src/app.js` serves the frontend and the usage, summary, and data-quality endpoints.
- `src/usage.js` validates the dataset, deduplicates rows, records data-quality issues, and calculates the KPIs.
- `public/` contains the dashboard markup, styles, rendering, and API client.
- `test/` covers data handling, KPI calculations, and API behavior.

## Verification

Run `npm test` or `npm.cmd test` in Windows PowerShell. All 11 tests passed during verification. Browser checks confirmed the dashboard loads with 240 records, a case-sensitive service filter and same-day date range return the expected record, an out-of-range filter shows an empty state, and Reset restores all records.

## With more time

I’d add a week-over-week comparison of the request-weighted error rate by service so the operations lead can spot worsening reliability during the morning review.
