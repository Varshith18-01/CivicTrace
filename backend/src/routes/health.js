const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

// GET /api/health - proves the API is up AND the report's tables exist with data.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [[counts]] = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM department)     AS departments,
        (SELECT COUNT(*) FROM authority)      AS authorities,
        (SELECT COUNT(*) FROM citizen)        AS citizens,
        (SELECT COUNT(*) FROM complaint)      AS complaints,
        (SELECT COUNT(*) FROM escalation_log) AS escalations,
        (SELECT COUNT(*) FROM pattern_alert)  AS pattern_alerts`);
    res.json({ status: 'ok', database: 'connected', counts });
  })
);

module.exports = router;
