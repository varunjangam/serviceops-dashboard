import { getJson } from './api.js';

const byId = (id) => document.getElementById(id);
const form = byId('filters');
const service = byId('service');
const status = byId('usage-status');
const integer = new Intl.NumberFormat('en-US');
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const dollars = { style: 'currency', currency: 'USD' };
const cost = new Intl.NumberFormat('en-US', dollars);
const unitCost = new Intl.NumberFormat('en-US', { ...dollars, maximumFractionDigits: 4 });
const unverified = new Set(['Payments-API']);
let request;

function serviceLabel(value) {
  return unverified.has(value) ? value + ' (Unverified)' : value;
}

function renderServices(records) {
  const names = [...new Set(records.map((row) => row.service))].sort((a, b) => a.localeCompare(b));
  const selected = service.value;
  service.replaceChildren(new Option('All services', ''), ...names.map((name) => new Option(serviceLabel(name), name)));
  service.value = selected;
}

function renderMetrics(summary) {
  const peak = summary?.peakDailyP95;
  byId('error-rate').textContent = summary?.errorRatePercent == null ? '—' : decimal.format(summary.errorRatePercent) + '%';
  byId('peak').textContent = peak ? decimal.format(peak.p95_ms) + ' ms' : '—';
  byId('peak-detail').textContent = peak ? serviceLabel(peak.service) + ' · ' + peak.date : '';
  byId('unit-cost').textContent = summary?.costPer1000RequestsUsd == null ? '—' : unitCost.format(summary.costPer1000RequestsUsd);
}

function renderUsage({ records, count }) {
  const rows = document.createDocumentFragment();
  for (const record of records) {
    const row = document.createElement('tr');
    const values = [
      record.date, serviceLabel(record.service), record.region,
      integer.format(record.requests), integer.format(record.errors),
      record.p95_ms === null ? '—' : decimal.format(record.p95_ms) + ' ms',
      cost.format(record.cost_usd),
    ];
    for (const value of values) row.insertCell().textContent = value;
    row.lastElementChild.classList.toggle('negative', record.cost_usd < 0);
    rows.append(row);
  }
  byId('records').replaceChildren(rows);
  byId('table-scroll').hidden = count === 0;
  byId('count').textContent = integer.format(count) + (count === 1 ? ' record' : ' records');
}

async function loadUsage() {
  request?.abort();
  request = new AbortController();
  const { signal } = request;
  const filters = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (value) filters.set(name, value);
  }

  status.classList.remove('error');
  status.textContent = 'Loading usage and metrics…';
  renderMetrics(null);
  byId('table-scroll').hidden = true;
  byId('count').textContent = '';

  try {
    const options = { filters, signal };
    const [usage, summary] = await Promise.all([
      getJson('/api/usage', options),
      getJson('/api/summary', options),
    ]);
    if (signal.aborted) return;
    if (filters.size === 0) renderServices(usage.records);
    renderUsage(usage);
    renderMetrics(summary);
    status.textContent = usage.count ? 'Showing ' + byId('count').textContent + '.' : 'No usage records match these filters.';
  } catch (error) {
    if (signal.aborted) return;
    status.classList.add('error');
    status.textContent = 'Could not load usage and metrics. ' + error.message;
  }
}

async function loadQuality() {
  const qualityStatus = byId('quality-status');
  try {
    const quality = await getJson('/api/data-quality');
    const names = [...new Set(quality.issues.filter((issue) => issue.code === 'unverified_service').map((issue) => issue.service))];
    for (const name of names) unverified.add(name);
    for (const option of service.options) {
      if (option.value) option.textContent = serviceLabel(option.value);
    }
    const amounts = quality.issues.filter((issue) => issue.code === 'negative_cost').map((issue) => cost.format(issue.cost_usd));
    const items = [
      ['Exact duplicates removed', quality.exactDuplicatesRemoved],
      ['Missing latency values', quality.missingLatencyCount],
      ['Negative cost records', quality.negativeCostCount, amounts.join(', ')],
      ['Unverified service records', quality.unverifiedServiceRecordCount, names.join(', ')],
    ];
    for (const [label, count, detail] of items) {
      const item = document.createElement('li');
      const total = document.createElement('strong');
      total.textContent = integer.format(count);
      const copy = document.createElement('span');
      copy.textContent = label;
      if (detail) {
        const note = document.createElement('small');
        note.textContent = detail;
        copy.append(note);
      }
      item.append(total, copy);
      byId('quality-items').append(item);
    }
    qualityStatus.textContent = '';
  } catch (error) {
    qualityStatus.classList.add('error');
    qualityStatus.textContent = 'Could not load data quality. ' + error.message;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  loadUsage();
});
form.addEventListener('reset', () => setTimeout(loadUsage, 0));
loadUsage();
loadQuality();
