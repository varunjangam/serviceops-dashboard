const { createApp } = require('./app');
const { loadUsage } = require('./usage');

const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);

try {
  const server = createApp(loadUsage()).listen(port, host, () => {
    console.log('Usage API listening at http://' + host + ':' + server.address().port);
  });
  server.on('error', (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
