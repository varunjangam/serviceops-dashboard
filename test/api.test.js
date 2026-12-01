const assert = require('node:assert/strict');
const { once } = require('node:events');
const { after, before, test } = require('node:test');
const { createApp } = require('../src/app');
const { loadUsage } = require('../src/usage');

let server;
let baseUrl;

before(async () => {
  server = createApp(loadUsage()).listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

async function get(path, status = 200) {
  const response = await fetch(baseUrl + path);
  assert.equal(response.status, status);
  return response.json();
}

test('usage returns all retained records and applies inclusive, case-sensitive filters', async () => {
  assert.equal((await get('/api/usage')).count, 240);
  const dates = '&startDate=2026-10-19&endDate=2026-10-19';
  const flagged = await get('/api/usage?service=Payments-API' + dates);
  assert.equal(flagged.count, 1);
  assert.equal(flagged.records[0].requests, 588035);
  const verified = await get('/api/usage?service=payments-api' + dates);
  assert.equal(verified.count, 1);
  assert.equal(verified.records[0].requests, 95398);
  assert.equal((await get('/api/usage?startDate=2026-10-30')).count, 8);
  assert.equal((await get('/api/usage?endDate=2026-10-01')).count, 8);
});

test('summary accepts the same filters as usage', async () => {
  assert.equal((await get('/api/summary')).totalRequests, 44817354);
  const summary = await get('/api/summary?service=search&startDate=2026-10-09&endDate=2026-10-09');
  assert.equal(summary.recordCount, 1);
  assert.equal(summary.totalCostUsd, -130.28);
  assert.equal(summary.peakDailyP95.p95_ms, 248);
});

test('data quality reports source counts and warning rows', async () => {
  const quality = await get('/api/data-quality');
  assert.equal(quality.issues.length, 5);
  assert.equal(quality.sourceRecords, 241);
  assert.ok(quality.issues.some((issue) => issue.code === 'negative_cost' && issue.severity === 'warning' && issue.cost_usd === -130.28));
  assert.ok(quality.issues.some((issue) => issue.code === 'unverified_service' && issue.severity === 'warning' && issue.service === 'Payments-API'));
});

test('both filtered endpoints return 400 for invalid parameters', async () => {
  for (const endpoint of ['/api/usage', '/api/summary']) {
    for (const query of ['startDate=2026-02-30', 'startDate=2026-10-02&endDate=2026-10-01',
      'service=', 'service=auth-api&service=search', 'unknown=1', 'service=bad%20name']) {
      assert.equal(typeof (await get(endpoint + '?' + query, 400)).error, 'string');
    }
  }
});

test('valid filters with no matches return 200 and empty results', async () => {
  assert.deepEqual(await get('/api/usage?service=unknown-service'), { count: 0, records: [] });
  const summary = await get('/api/summary?startDate=2026-11-01');
  assert.equal(summary.recordCount, 0);
  assert.equal(summary.errorRatePercent, null);
  assert.equal(summary.peakDailyP95, null);
  assert.equal(summary.costPer1000RequestsUsd, null);
});
