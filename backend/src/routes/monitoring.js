// Pattern alerts, escalation history and the accountability report (Algorithm 5),
// plus manual triggers for Algorithms 2 and 3 (Phase 3 will schedule them automatically).
const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { positiveInt, isoDate } = require('../utils/validate');

const router = express.Router();

const ALERT_SELECT = `
  SELECT p.alert_id, p.area, p.category, p.dept_id, d.dept_name, p.complaint_count,
         p.detected_on, p.auth_id, a.auth_name, a.designation
  FROM pattern_alert p
  JOIN department d ON d.dept_id = p.dept_id
  JOIN authority a ON a.auth_id = p.auth_id`;

const ESCALATION_SELECT = `
  SELECT l.log_id, l.complaint_id, c.area, c.category, c.dept_id, l.auth_id, a.auth_name,
         a.designation, a.level_no, l.escalated_on, l.reason
  FROM escalation_log l
  JOIN complaint c ON c.complaint_id = l.complaint_id
  JOIN authority a ON a.auth_id = l.auth_id`;

router.get(
  '/alerts',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(`${ALERT_SELECT} ORDER BY p.alert_id DESC`);
    res.json(rows);
  })
);

router.get(
  '/escalations',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(`${ESCALATION_SELECT} ORDER BY l.log_id DESC`);
    res.json(rows);
  })
);

// GET /api/accountability - reads the v_accountability view exactly as defined in the report.
router.get(
  '/accountability',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM v_accountability');
    res.json(rows);
  })
);

// POST /api/run/detect-patterns  { "today": "2026-11-02", "days": 30, "min": 3 } (all optional)
// Calls Algorithm 2 and returns only the alerts created by THIS run.
router.post(
  '/run/detect-patterns',
  asyncHandler(async (req, res) => {
    const today = isoDate(req.body.today, 'today');
    const days = req.body.days === undefined ? 30 : positiveInt(req.body.days, 'days');
    const min = req.body.min === undefined ? 3 : positiveInt(req.body.min, 'min');

    const [[{ last }]] = await pool.query('SELECT COALESCE(MAX(alert_id), 0) AS last FROM pattern_alert');
    await pool.query('CALL sp_detect_patterns(?, ?, ?)', [today, days, min]);
    const [created] = await pool.query(`${ALERT_SELECT} WHERE p.alert_id > ? ORDER BY p.alert_id`, [last]);

    res.json({ ran_on: today, days, min, new_alerts: created });
  })
);

// POST /api/run/escalate  { "today": "2026-11-02", "days": 7 } (all optional)
// Calls Algorithm 3 and returns only the escalations created by THIS run.
// Each run moves a complaint up at most one level, as in the report.
router.post(
  '/run/escalate',
  asyncHandler(async (req, res) => {
    const today = isoDate(req.body.today, 'today');
    const days = req.body.days === undefined ? 7 : positiveInt(req.body.days, 'days');

    const [[{ last }]] = await pool.query('SELECT COALESCE(MAX(log_id), 0) AS last FROM escalation_log');
    await pool.query('CALL sp_escalate_overdue(?, ?)', [today, days]);
    const [created] = await pool.query(`${ESCALATION_SELECT} WHERE l.log_id > ? ORDER BY l.log_id`, [last]);

    res.json({ ran_on: today, days, new_escalations: created });
  })
);

module.exports = router;
