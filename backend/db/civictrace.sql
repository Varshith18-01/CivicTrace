-- CivicTrace: Public Complaint Pattern Detection and Accountability System
-- Schema, sample data, stored procedures and view (from the PBL report).
--
-- Use a fresh database to avoid overwriting an existing project.
CREATE DATABASE civictrace_classroom;
USE civictrace_classroom;

CREATE TABLE department (
    dept_id    INT PRIMARY KEY AUTO_INCREMENT,
    dept_name  VARCHAR(40) NOT NULL UNIQUE
);

CREATE TABLE authority (
    auth_id      INT PRIMARY KEY AUTO_INCREMENT,
    auth_name    VARCHAR(40) NOT NULL,
    designation  VARCHAR(40) NOT NULL,
    level_no     INT NOT NULL CHECK (level_no BETWEEN 1 AND 3),
    dept_id      INT NOT NULL,
    UNIQUE (dept_id, level_no),
    FOREIGN KEY (dept_id) REFERENCES department(dept_id)
);

CREATE TABLE citizen (
    citizen_id    INT PRIMARY KEY AUTO_INCREMENT,
    citizen_name  VARCHAR(40) NOT NULL,
    phone         CHAR(10) NOT NULL
);

CREATE TABLE complaint (
    complaint_id     INT PRIMARY KEY AUTO_INCREMENT,
    citizen_id       INT NOT NULL,
    dept_id          INT NOT NULL,
    area             VARCHAR(30) NOT NULL,
    category         VARCHAR(40) NOT NULL,
    description      VARCHAR(200),
    filed_on         DATE NOT NULL,
    status           ENUM('OPEN','IN_PROGRESS','RESOLVED') NOT NULL DEFAULT 'OPEN',
    resolved_on      DATE NULL,
    escalation_level INT NOT NULL DEFAULT 0,
    INDEX idx_pattern (area, category, filed_on),
    FOREIGN KEY (citizen_id) REFERENCES citizen(citizen_id),
    FOREIGN KEY (dept_id) REFERENCES department(dept_id)
);

CREATE TABLE escalation_log (
    log_id        INT PRIMARY KEY AUTO_INCREMENT,
    complaint_id  INT NOT NULL,
    auth_id       INT NOT NULL,
    escalated_on  DATE NOT NULL,
    reason        VARCHAR(100) NOT NULL,
    FOREIGN KEY (complaint_id) REFERENCES complaint(complaint_id),
    FOREIGN KEY (auth_id) REFERENCES authority(auth_id)
);

CREATE TABLE pattern_alert (
    alert_id         INT PRIMARY KEY AUTO_INCREMENT,
    area             VARCHAR(30) NOT NULL,
    category         VARCHAR(40) NOT NULL,
    dept_id          INT NOT NULL,
    complaint_count  INT NOT NULL,
    detected_on      DATE NOT NULL,
    auth_id          INT NOT NULL,
    UNIQUE (area, category, detected_on),
    FOREIGN KEY (dept_id) REFERENCES department(dept_id),
    FOREIGN KEY (auth_id) REFERENCES authority(auth_id)
);

-- Sample data
INSERT INTO department (dept_name) VALUES
    ('Water Supply'), ('Roads and Transport'), ('Sanitation');

INSERT INTO authority (auth_name, designation, level_no, dept_id) VALUES
    ('R. Kumar',   'Section Officer',        1, 1),
    ('S. Reddy',   'Department Head',        2, 1),
    ('A. Rao',     'Municipal Commissioner', 3, 1),
    ('P. Naresh',  'Section Officer',        1, 2),
    ('M. Lavanya', 'Department Head',        2, 2),
    ('K. Venkat',  'Municipal Commissioner', 3, 2),
    ('T. Sridhar', 'Section Officer',        1, 3),
    ('B. Anitha',  'Department Head',        2, 3),
    ('D. Prakash', 'Municipal Commissioner', 3, 3);

-- Synthetic classroom records; phone values are intentionally non-dialable placeholders.
INSERT INTO citizen (citizen_name, phone) VALUES
    ('Ravi Teja', '0000000001'),   ('Sita Devi', '0000000002'),
    ('Imran Khan', '0000000003'),  ('Meena Kumari', '0000000004'),
    ('John Paul', '0000000005');

INSERT INTO complaint
    (citizen_id, dept_id, area, category, description, filed_on) VALUES
    (1,1,'Ward 5','No Water Supply','No water for 2 days','2026-10-12'),
    (2,1,'Ward 5','No Water Supply','Tap dry since morning','2026-10-15'),
    (3,1,'Ward 5','No Water Supply','No supply again','2026-10-20'),
    (4,1,'Ward 5','No Water Supply','Supply stopped','2026-10-26'),
    (5,2,'Ward 2','Potholes','Large pothole on road','2026-10-05'),
    (1,2,'Ward 2','Potholes','Pothole near school','2026-10-18'),
    (2,2,'Ward 2','Potholes','Road damaged by rain','2026-10-24'),
    (3,3,'Ward 7','Garbage Not Collected','Garbage piled up','2026-10-28'),
    (4,3,'Ward 7','Garbage Not Collected','No pickup','2026-10-30'),
    (5,3,'Ward 3','Overflowing Drain','Drain overflowing','2026-10-10'),
    (1,2,'Ward 9','Damaged Footpath','Broken footpath','2026-10-29');

UPDATE complaint SET status = 'IN_PROGRESS' WHERE complaint_id = 4;

DELIMITER //

-- Algorithm 1: register a new complaint
CREATE PROCEDURE sp_register_complaint(
    IN p_citizen INT, IN p_dept INT, IN p_area VARCHAR(30),
    IN p_category VARCHAR(40), IN p_desc VARCHAR(200), IN p_date DATE)
BEGIN
    INSERT INTO complaint
        (citizen_id, dept_id, area, category, description, filed_on)
    VALUES (p_citizen, p_dept, p_area, p_category, p_desc, p_date);
    SELECT LAST_INSERT_ID() AS new_complaint_id;
END //

-- Algorithm 2: detect repeated complaints and alert the Department Head
CREATE PROCEDURE sp_detect_patterns(
    IN p_today DATE, IN p_days INT, IN p_min INT)
BEGIN
    INSERT IGNORE INTO pattern_alert
        (area, category, dept_id, complaint_count, detected_on, auth_id)
    SELECT c.area, c.category, c.dept_id, COUNT(*), p_today, a.auth_id
    FROM complaint c
    JOIN authority a ON a.dept_id = c.dept_id AND a.level_no = 2
    WHERE c.filed_on BETWEEN DATE_SUB(p_today, INTERVAL p_days DAY) AND p_today
    GROUP BY c.area, c.category, c.dept_id, a.auth_id
    HAVING COUNT(*) >= p_min;
END //

-- Algorithm 3: escalate unresolved complaints to the next authority level
CREATE PROCEDURE sp_escalate_overdue(IN p_today DATE, IN p_days INT)
BEGIN
    INSERT INTO escalation_log (complaint_id, auth_id, escalated_on, reason)
    SELECT c.complaint_id, a.auth_id, p_today,
           CONCAT('Unresolved for ', DATEDIFF(p_today, c.filed_on), ' days')
    FROM complaint c
    JOIN authority a
      ON a.dept_id = c.dept_id AND a.level_no = c.escalation_level + 1
    WHERE c.status <> 'RESOLVED'
      AND DATEDIFF(p_today, c.filed_on) > p_days * (c.escalation_level + 1);

    UPDATE complaint c
    JOIN authority a
      ON a.dept_id = c.dept_id AND a.level_no = c.escalation_level + 1
    SET c.escalation_level = c.escalation_level + 1
    WHERE c.status <> 'RESOLVED'
      AND DATEDIFF(p_today, c.filed_on) > p_days * (c.escalation_level + 1);
END //

-- Algorithm 4: mark a complaint as resolved
CREATE PROCEDURE sp_resolve_complaint(IN p_id INT, IN p_date DATE)
BEGIN
    UPDATE complaint
    SET status = 'RESOLVED', resolved_on = p_date
    WHERE complaint_id = p_id AND status <> 'RESOLVED';
END //

DELIMITER ;

-- Algorithm 5: accountability report (authority-wise escalations)
CREATE VIEW v_accountability AS
SELECT a.auth_name, a.designation, d.dept_name,
       COUNT(l.log_id) AS escalations,
       COALESCE(SUM(c.status <> 'RESOLVED'), 0) AS still_pending
FROM authority a
JOIN department d ON d.dept_id = a.dept_id
LEFT JOIN escalation_log l ON l.auth_id = a.auth_id
LEFT JOIN complaint c ON c.complaint_id = l.complaint_id
GROUP BY a.auth_id, a.auth_name, a.designation, d.dept_name;
