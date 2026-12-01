const express = require('express');
const { isDate, summarize } = require('./usage');
const path = require('node:path');

function createApp({ records, quality }) {
  const app = express();
  const supportedFilters = new Set(['service', 'startDate', 'endDate']);

  function selectRecords(req, res, next) {
    const filters = new URL(req.originalUrl, 'http://localhost').searchParams;
    for (const [name, value] of filters) {
      if (!supportedFilters.has(name) || filters.getAll(name).length !== 1 || value.trim() === '') {
        return res.status(400).json({ error: 'Unknown, repeated, or empty filter: ' + name });
      }
    }

    const service = filters.get('service');
    const startDate = filters.get('startDate');
    const endDate = filters.get('endDate');
    if (service !== null && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(service)) {
      return res.status(400).json({ error: 'service must be a service identifier.' });
    }
    if ((startDate !== null && !isDate(startDate)) || (endDate !== null && !isDate(endDate))) {
      return res.status(400).json({ error: 'Dates must be valid calendar dates in YYYY-MM-DD format.' });
    }
    if (startDate && endDate && startDate > endDate) {
      return res.status(400).json({ error: 'startDate must be on or before endDate.' });
    }

    res.locals.records = records.filter((row) => (
      (!service || row.service === service)
      && (!startDate || row.date >= startDate)
      && (!endDate || row.date <= endDate)
    ));
    next();
  }

  app.get('/api/usage', selectRecords, (req, res) => {
    const matches = res.locals.records;
    res.json({ count: matches.length, records: matches });
  });
  app.get('/api/summary', selectRecords, (req, res) => res.json(summarize(res.locals.records)));
  app.get('/api/data-quality', (req, res) => res.json(quality));
  app.use(express.static(path.join(__dirname, '..', 'public'), { redirect: false }));
  app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));
  return app;
}

module.exports = { createApp };
