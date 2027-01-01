// One shared MySQL connection pool for the whole app.
// All business logic stays inside the stored procedures from the report;
// this file only opens connections to them.
const mysql = require('mysql2/promise');
const { db } = require('./index');

const pool = mysql.createPool({
  ...db,
  waitForConnections: true,
  connectionLimit: 10,
  // Return DATE columns as plain 'YYYY-MM-DD' strings. Without this, the driver
  // creates JavaScript Date objects and time-zone shifts can move a date by one day.
  dateStrings: true,
});

module.exports = pool;
