// Complaint management: Algorithm 1 (register) and Algorithm 4 (resolve) from the report.
const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { HttpError, positiveInt, text, isoDate } = require('../utils/validate');
const { publish } = require('../realtime');

const router = express.Router();
const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];

const COMPLAINT_SELECT = `
  SELECT c.complaint_id, c.citizen_id, ci.citizen_name,
         c.dept_id, d.dept_name, c.area, c.category, c.description,
         c.filed_on, c.status, c.resolved_on, c.escalation_level
  FROM complaint c
  JOIN citizen ci ON ci.citizen_id = c.citizen_id
  JOIN department d ON d.dept_id = c.dept_id`;

async function fetchComplaint(id) {
  const [rows] = await pool.query(`${COMPLAINT_SELECT} WHERE c.complaint_id = ?`, [id]);
  return rows[0] || null;
}

// Events go to every browser, so citizen identity is removed from the broadcast copy.
function toPublicEvent(complaint) {
  const { citizen_id, citizen_name, ...rest } = complaint;
  return rest;
}

// GET /api/complaints?status=OPEN&dept_id=1&area=Ward%205&limit=50
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const where = [];
    const params = [];

    if (req.query.status !== undefined) {
      if (!STATUSES.includes(req.query.status)) {
        throw new HttpError(400, `status must be one of ${STATUSES.join(', ')}`);
      }
      where.push('c.status = ?');
      params.push(req.query.status);
    }
    if (req.query.dept_id !== undefined) {
      where.push('c.dept_id = ?');
      params.push(positiveInt(req.query.dept_id, 'dept_id'));
    }
    if (req.query.area) {
      where.push('c.area = ?');
      params.push(String(req.query.area));
    }
    const limit =
      req.query.limit === undefined ? 100 : Math.min(positiveInt(req.query.limit, 'limit'), 500);

    const sql = `${COMPLAINT_SELECT}
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY c.filed_on DESC, c.complaint_id DESC
      LIMIT ?`;
    const [rows] = await pool.query(sql, [...params, limit]);
    res.json(rows);
  })
);

// GET /api/complaints/:id  (includes its escalation history)
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = positiveInt(req.params.id, 'id');
    const complaint = await fetchComplaint(id);
    if (!complaint) throw new HttpError(404, `Complaint ${id} not found`);

    const [escalations] = await pool.query(
      `SELECT l.log_id, l.auth_id, a.auth_name, a.designation, l.escalated_on, l.reason
       FROM escalation_log l
       JOIN authority a ON a.auth_id = l.auth_id
       WHERE l.complaint_id = ?
       ORDER BY l.log_id`,
      [id]
    );
    res.json({ ...complaint, escalations });
  })
);

// POST /api/complaints
// { "citizen_id": 1, "dept_id": 1, "area": "Ward 1", "category": "Pipe Leakage",
//   "description": "optional", "filed_on": "2026-11-18" (optional, defaults to today) }
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const citizen_id = positiveInt(req.body.citizen_id, 'citizen_id');
    const dept_id = positiveInt(req.body.dept_id, 'dept_id');
    const area = text(req.body.area, 'area', { max: 30 });
    const category = text(req.body.category, 'category', { max: 40 });
    const description = text(req.body.description, 'description', { max: 200, required: false });
    const filed_on = isoDate(req.body.filed_on, 'filed_on');

    // Algorithm 1: the stored procedure inserts the row (status OPEN, level 0)
    // and returns the new id. CALL returns [ [ {new_complaint_id} ], metadata ].
    const [result] = await pool.query('CALL sp_register_complaint(?, ?, ?, ?, ?, ?)', [
      citizen_id, dept_id, area, category, description, filed_on,
    ]);
    const newId = result[0][0].new_complaint_id;
    const complaint = await fetchComplaint(newId);

    // REAL-TIME: MySQL has confirmed the write, so tell every connected browser.
    publish('complaint:created', toPublicEvent(complaint));

    res.status(201).json(complaint);
  })
);

// PATCH /api/complaints/:id/status  { "status": "IN_PROGRESS" }
// The report allows OPEN -> IN_PROGRESS here; closing a complaint uses /resolve below.
router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const id = positiveInt(req.params.id, 'id');
    if (req.body.status !== 'IN_PROGRESS') {
      throw new HttpError(400, 'status must be IN_PROGRESS (use POST /:id/resolve to close a complaint)');
    }
    const existing = await fetchComplaint(id);
    if (!existing) throw new HttpError(404, `Complaint ${id} not found`);
    if (existing.status !== 'OPEN') {
      throw new HttpError(409, `Complaint ${id} is ${existing.status}; only OPEN complaints can become IN_PROGRESS`);
    }

    await pool.query("UPDATE complaint SET status = 'IN_PROGRESS' WHERE complaint_id = ? AND status = 'OPEN'", [id]);
    const complaint = await fetchComplaint(id);

    // REAL-TIME: status changed, so every dashboard row for this complaint refreshes.
    publish('complaint:updated', toPublicEvent(complaint));
    res.json(complaint);
  })
);

// POST /api/complaints/:id/resolve  { "resolved_on": "2026-11-18" (optional) }
router.post(
  '/:id/resolve',
  asyncHandler(async (req, res) => {
    const id = positiveInt(req.params.id, 'id');
    const resolved_on = isoDate(req.body.resolved_on, 'resolved_on');

    const existing = await fetchComplaint(id);
    if (!existing) throw new HttpError(404, `Complaint ${id} not found`);
    if (existing.status === 'RESOLVED') throw new HttpError(409, `Complaint ${id} is already resolved`);
    if (resolved_on < existing.filed_on) {
      throw new HttpError(400, `resolved_on cannot be earlier than the filing date (${existing.filed_on})`);
    }

    // Algorithm 4: after this, sp_escalate_overdue() will skip this complaint forever.
    await pool.query('CALL sp_resolve_complaint(?, ?)', [id, resolved_on]);
    const complaint = await fetchComplaint(id);

    // REAL-TIME: tell every connected browser the complaint is now closed.
    publish('complaint:updated', toPublicEvent(complaint));
    res.json(complaint);
  })
);

module.exports = router;
