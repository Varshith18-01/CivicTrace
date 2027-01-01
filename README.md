# CivicTrace

Public complaint pattern detection and accountability | DBMS classroom demo

## Run the video example on Windows

1. Clone or download this repository. Use Node.js 24 or later.
2. Double-click Start-CivicTrace.cmd. Keep the terminal open during the demo.
3. If the browser does not open, visit http://127.0.0.1:4000/ in Chrome or Edge.
4. Stop the server with Ctrl+C. Restart to restore the 11 sample complaints.

On macOS or Linux, run `node backend/demo.cjs` in this folder and open the same address. No npm install or internet connection is needed for this mode once Node.js is installed.

## Repeat the walkthrough

1. Leave the demo date at 2 Nov 2026. Ward 7 has two reports for missed garbage collection, CT-008 and CT-009.
2. Choose New complaint, Ravi Teja, Ward 7, Sanitation and Garbage Not Collected. Type “Garbage piling up near the bus stop for 3 days.” Register it. The new complaint is CT-012.
3. Choose Pattern alerts and Check patterns. The three Ward 7 reports qualify for a department head alert. Check the count beside B. Anitha. This is an internal database record. No email is sent.
4. Open Escalations, change the demo date to 10 Nov 2026 and click Check overdue once. The complaint is eight days old and goes to T. Sridhar. Each check can advance a complaint one level. The three levels apply after more than 7, 14 and 21 days respectively.
5. Open Accountability. T. Sridhar has four escalations and four pending. Under Complaints, click CT-012, Start work and Mark resolved. Close the dialog.
6. Return to Accountability. Four escalations remain on record and three are pending. The other two reports from Ward 7 remain separate records.

## How the database works

The recording uses the offline classroom server in backend/demo.cjs. It runs SQLite in memory, loads the six-table schema and sample rows from the project's SQL file and uses the same accountability view. The offline routes implement the same checks with SQL and Node.js. Reloading the page preserves changes until you stop the server. The date controls are for sample data. Move dates forward during a run.

The dashboard in backend/public/index.html also uses the original Phase 1 REST API paths. The MySQL edition in backend/src uses Express, Socket.io and stored procedures. Monitoring checks run when you press their buttons. Scheduling is outside this demo.

## Optional MySQL edition

Use a fresh local MySQL 8 database for a separate demonstration. The setup script creates civictrace_classroom. If that name is already in use, stop and choose a new name in both the setup script and your configuration. Keep existing project databases intact.

1. Stop the offline server. In MySQL Workbench run backend/db/civictrace.sql once, stopping on any errors. Leave demo.sql unused for the video example.
2. Copy backend/.env.example to backend/.env. Set your local MySQL credentials and verify DB_NAME. Keep the .env file private.
3. In the backend directory, run `npm install` followed by `npm start`. Open http://127.0.0.1:4000/.
4. This edition persists changes in MySQL. Use only sample data. The seeded phone numbers are non-dialable placeholders. Both servers are for a single local demonstration and have no user authentication; do not expose them to the public internet.
