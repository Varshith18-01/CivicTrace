-- Optional: the demonstration run from the PBL report (Section 4.2).
-- Run AFTER civictrace.sql:  mysql -u root -p civictrace_classroom < db/demo.sql
USE civictrace_classroom;

CALL sp_register_complaint(4, 1, 'Ward 1', 'Pipe Leakage',
                           'Main pipe leaking near bus stop', '2026-10-31');
CALL sp_resolve_complaint(6, '2026-10-25');
CALL sp_detect_patterns('2026-11-02', 30, 3);
CALL sp_escalate_overdue('2026-11-02', 7);

SELECT * FROM pattern_alert;
SELECT * FROM v_accountability;
