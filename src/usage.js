const { readFileSync } = require('node:fs');
const path = require('node:path');

const fields = ['date', 'service', 'region', 'requests', 'errors', 'p95_ms', 'cost_usd'];
const verifiedServices = new Set([
  'auth-api', 'payments-api', 'search', 'notifications',
  'reports', 'media-resize', 'web-gateway', 'ledger',
]);

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validRecord(row) {
  return row && typeof row === 'object' && Object.keys(row).length === fields.length
    && fields.every((field) => Object.hasOwn(row, field))
    && isDate(row.date)
    && typeof row.service === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(row.service)
    && typeof row.region === 'string' && /^[a-z]{2}-[a-z]+-\d+$/.test(row.region)
    && Number.isSafeInteger(row.requests) && row.requests >= 0
    && Number.isSafeInteger(row.errors) && row.errors >= 0 && row.errors <= row.requests
    && (row.p95_ms === null || (Number.isFinite(row.p95_ms) && row.p95_ms > 0))
    && Number.isFinite(row.cost_usd) && /^-?\d+(?:\.\d{1,2})?$/.test(String(row.cost_usd))
    && Number.isSafeInteger(Math.round(row.cost_usd * 100));
}

function prepareUsage(input) {
  if (!Array.isArray(input)) throw new Error('Usage data must be a JSON array.');

  const records = [];
  const issues = [];
  const seenRows = new Set();
  const seenKeys = new Set();
  let exactDuplicatesRemoved = 0;

  input.forEach((row, index) => {
    const sourceRow = index + 1;
    if (!validRecord(row)) throw new Error('Invalid usage record at source row ' + sourceRow + '.');

    const { date, service, region } = row;
    const location = { sourceRow, date, service, region };
    const fingerprint = JSON.stringify(fields.map((field) => row[field]));
    if (seenRows.has(fingerprint)) {
      exactDuplicatesRemoved += 1;
      issues.push({ code: 'exact_duplicate_removed', ...location });
      return;
    }

    const key = JSON.stringify([date, service, region]);
    if (seenKeys.has(key)) throw new Error('Conflicting usage records at source row ' + sourceRow + '.');

    seenRows.add(fingerprint);
    seenKeys.add(key);
    records.push(row);
    if (row.p95_ms === null) issues.push({ code: 'missing_latency', ...location });
    if (row.cost_usd < 0) issues.push({ code: 'negative_cost', severity: 'warning', ...location, cost_usd: row.cost_usd });
    if (!verifiedServices.has(service)) issues.push({ code: 'unverified_service', severity: 'warning', ...location });
  });

  records.sort((a, b) => a.date.localeCompare(b.date)
    || a.service.localeCompare(b.service) || a.region.localeCompare(b.region));

  return {
    records,
    quality: {
      sourceRecords: input.length,
      retainedRecords: records.length,
      exactDuplicatesRemoved,
      missingLatencyCount: issues.filter(({ code }) => code === 'missing_latency').length,
      negativeCostCount: issues.filter(({ code }) => code === 'negative_cost').length,
      unverifiedServiceRecordCount: issues.filter(({ code }) => code === 'unverified_service').length,
      issues,
    },
  };
}

function loadUsage(file = path.join(__dirname, '..', 'data', 'service-usage.json')) {
  return prepareUsage(JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')));
}

function summarize(records) {
  let totalRequests = 0;
  let totalErrors = 0;
  let totalCostCents = 0;
  let peakDailyP95 = null;

  for (const row of records) {
    totalRequests += row.requests;
    totalErrors += row.errors;
    totalCostCents += Math.round(row.cost_usd * 100);
    if (row.p95_ms !== null && (peakDailyP95 === null || row.p95_ms > peakDailyP95.p95_ms)) {
      const { date, service, region, p95_ms } = row;
      peakDailyP95 = { date, service, region, p95_ms };
    }
  }

  const totalCostUsd = totalCostCents / 100;
  return {
    recordCount: records.length,
    totalRequests,
    totalErrors,
    totalCostUsd,
    errorRatePercent: totalRequests === 0 ? null : (totalErrors / totalRequests) * 100,
    peakDailyP95,
    costPer1000RequestsUsd: totalRequests === 0 ? null : (totalCostUsd / totalRequests) * 1000,
  };
}

module.exports = { isDate, prepareUsage, loadUsage, summarize };
