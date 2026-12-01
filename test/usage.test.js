const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadUsage, prepareUsage, summarize } = require('../src/usage');

const sample = {
  date: '2026-10-02', service: 'payments-api', region: 'ap-south-1',
  requests: 100, errors: 5, p95_ms: 180, cost_usd: 10.2,
};

test('dataset is deduplicated, sorted and retains flagged values', () => {
  const { records, quality } = loadUsage();
  assert.equal(quality.sourceRecords, 241);
  assert.equal(records.length, 240);
  assert.equal(quality.exactDuplicatesRemoved, 1);
  assert.equal(quality.missingLatencyCount, 2);
  assert.equal(quality.negativeCostCount, 1);
  assert.equal(quality.unverifiedServiceRecordCount, 1);
  assert.equal(records.filter((row) => row.p95_ms === null).length, 2);
  assert.equal(records.find((row) => row.cost_usd < 0).cost_usd, -130.28);
  assert.equal(records.filter((row) => row.date === '2026-10-19' && row.service === 'payments-api').length, 1);
  assert.equal(records.filter((row) => row.date === '2026-10-19' && row.service === 'Payments-API').length, 1);
  assert.deepEqual(records.map((row) => row.date), records.map((row) => row.date).sort());
});

test('deduplication ignores object property order and retains a separate service label', () => {
  const reversed = Object.fromEntries(Object.entries(sample).reverse());
  const earlier = { ...sample, date: '2026-10-01', service: 'Payments-API', p95_ms: null, cost_usd: -3 };
  const { records, quality } = prepareUsage([sample, reversed, earlier]);
  assert.deepEqual(records, [earlier, sample]);
  assert.deepEqual(quality.issues.map((issue) => issue.code), [
    'exact_duplicate_removed', 'missing_latency', 'negative_cost', 'unverified_service',
  ]);
});

test('invalid dates, counts, latency, and conflicting keys fail validation', () => {
  assert.throws(() => prepareUsage({}), /JSON array/);
  for (const invalid of [
    { date: '2026-02-30' }, { errors: 101 }, { requests: -1 },
    { requests: 100.5 }, { p95_ms: '180' }, { cost_usd: 1.005 },
  ]) {
    assert.throws(() => prepareUsage([{ ...sample, ...invalid }]), /source row 1/);
  }
  assert.throws(() => prepareUsage([sample, { ...sample, errors: 9 }]), /Conflicting/);
});

test('summary uses weighted error rate, net cost and the maximum available daily p95', () => {
  const summary = summarize([
    sample, { ...sample, date: '2026-10-01', requests: 900, errors: 0, p95_ms: null, cost_usd: -2.2 },
  ]);
  assert.deepEqual(summary, {
    recordCount: 2, totalRequests: 1000, totalErrors: 5, totalCostUsd: 8,
    errorRatePercent: 0.5,
    peakDailyP95: { date: sample.date, service: sample.service, region: sample.region, p95_ms: 180 },
    costPer1000RequestsUsd: 8,
  });
});

test('the supplied dataset produces the expected KPI totals', () => {
  const result = summarize(loadUsage().records);
  assert.equal(result.totalRequests, 44817354);
  assert.equal(result.totalErrors, 168255);
  assert.equal(result.totalCostUsd, 16730);
  assert.equal(result.errorRatePercent.toFixed(4), '0.3754');
  assert.equal(result.costPer1000RequestsUsd.toFixed(4), '0.3733');
  assert.deepEqual(result.peakDailyP95, {
    date: '2026-10-30', service: 'search', region: 'ap-southeast-1', p95_ms: 1389,
  });
});

test('empty and zero-request summaries return null for undefined KPIs', () => {
  assert.deepEqual(summarize([]), {
    recordCount: 0, totalRequests: 0, totalErrors: 0, totalCostUsd: 0,
    errorRatePercent: null, peakDailyP95: null, costPer1000RequestsUsd: null,
  });
  const summary = summarize([{ ...sample, requests: 0, errors: 0, p95_ms: null }]);
  assert.equal(summary.recordCount, 1);
  assert.equal(summary.totalCostUsd, 10.2);
  assert.equal(summary.errorRatePercent, null);
  assert.equal(summary.costPer1000RequestsUsd, null);
  assert.equal(summary.peakDailyP95, null);
});
