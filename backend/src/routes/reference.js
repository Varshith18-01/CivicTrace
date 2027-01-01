// Lookup data: departments, authorities and citizens.
const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { text } = require('../utils/validate');
const { HttpError } = require('../utils/validate');

const router = express.Router();

router.get(
  '/departments',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query('SELECT dept_id, dept_name FROM department ORDER BY dept_id');
    res.json(rows);
  })
);

router.get(
  '/authorities',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(`
      SELECT a.auth_id, a.auth_name, a.designation, a.level_no, a.dept_id, d.dept_name
      FROM authority a
      JOIN department d ON d.dept_id = a.dept_id
      ORDER BY a.dept_id, a.level_no`);
    res.json(rows);
  })
);

router.get(
  '/citizens',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      'SELECT citizen_id, citizen_name, phone FROM citizen ORDER BY citizen_id'
    );
    res.json(rows);
  })
);

// POST /api/citizens  { "citizen_name": "...", "phone": "9876500006" }
router.post(
  '/citizens',
  asyncHandler(async (req, res) => {
    const citizen_name = text(req.body.citizen_name, 'citizen_name', { max: 40 });
    const phone = text(req.body.phone, 'phone', { max: 10 });
    if (!/^\d{10}$/.test(phone)) throw new HttpError(400, 'phone must be exactly 10 digits');

    const [result] = await pool.query(
      'INSERT INTO citizen (citizen_name, phone) VALUES (?, ?)',
      [citizen_name, phone]
    );
    res.status(201).json({ citizen_id: result.insertId, citizen_name, phone });
  })
);

module.exports = router;
