const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config');
const { HttpError } = require('./utils/validate');

const app = express();

app.use(cors({ origin: config.corsOrigin }));
app.use(express.json());

// Serves backend/public (includes socket-test.html, used to test real-time in Phase 1).
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/health', require('./routes/health'));
app.use('/api', require('./routes/reference'));
app.use('/api/complaints', require('./routes/complaints'));
app.use('/api', require('./routes/monitoring'));

app.use((req, res) => res.status(404).json({ error: `No route for ${req.method} ${req.originalUrl}` }));

// Central error handler: turns validation and MySQL errors into clean JSON responses.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON' });
  if (err.errno === 1452) {
    return res.status(400).json({ error: 'citizen_id or dept_id does not exist' });
  }
  if (err.errno === 1062) return res.status(409).json({ error: 'That record already exists' });
  if (err.code === 'ECONNREFUSED' || err.code === 'ER_ACCESS_DENIED_ERROR' || err.code === 'ER_BAD_DB_ERROR') {
    console.error(err);
    return res.status(503).json({ error: 'Database unavailable. Check MySQL and your .env settings.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
