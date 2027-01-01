// Small input-validation helpers. Every failure becomes an HTTP 400 with a clear message.

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function positiveInt(value, name) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n) || n < 1) {
    throw new HttpError(400, `${name} must be a positive whole number`);
  }
  return n;
}

function text(value, name, { max, required = true } = {}) {
  const empty =
    value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
  if (empty) {
    if (required) throw new HttpError(400, `${name} is required`);
    return null;
  }
  if (typeof value !== 'string') throw new HttpError(400, `${name} must be text`);
  const trimmed = value.trim();
  if (max && trimmed.length > max) {
    throw new HttpError(400, `${name} must be at most ${max} characters`);
  }
  return trimmed;
}

function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Today's date as YYYY-MM-DD in the server's local time zone.
function todayISO() {
  return new Date().toLocaleDateString('en-CA');
}

// Returns a valid YYYY-MM-DD string; falls back to today's date when the value is omitted.
function isoDate(value, name) {
  if (value === undefined || value === null || value === '') return todayISO();
  if (!isValidDate(value)) throw new HttpError(400, `${name} must be a real date in YYYY-MM-DD format`);
  return value;
}

module.exports = { HttpError, positiveInt, text, isoDate, todayISO };
