const http = require('http');
const config = require('./config');
const pool = require('./config/db');
const app = require('./app');
const { initRealtime } = require('./realtime');

async function start() {
  // Fail fast with a readable message if MySQL is unreachable or the database is missing.
  try {
    await pool.query('SELECT 1');
    console.log(`MySQL connected: ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}`);
  } catch (err) {
    console.error('Could not connect to MySQL:', err.message);
    console.error('Check backend/.env and make sure db/civictrace.sql has been run.');
    process.exit(1);
  }

  // Express and Socket.io share ONE HTTP server, so the REST API and the real-time
  // channel use the same port (see realtime.js for the data flow).
  const server = http.createServer(app);
  initRealtime(server, config.corsOrigin);

  server.listen(config.port, '127.0.0.1', () => {
    console.log(`CivicTrace API + Socket.io listening on http://localhost:${config.port}`);
    console.log(`Real-time test page: http://localhost:${config.port}/socket-test.html`);
  });

  const shutdown = () => {
    console.log('Shutting down...');
    server.close(() => pool.end().finally(() => process.exit(0)));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
