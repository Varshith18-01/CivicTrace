// Offline classroom edition. The browser also works unchanged with src/server.js and MySQL.
const http = require('node:http'), fs = require('node:fs'), path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {text,positiveInt,isoDate,HttpError}=require('./src/utils/validate')
const db = new DatabaseSync(':memory:')
const sql = fs.readFileSync(path.join(__dirname,'db/civictrace.sql'),'utf8')
db.exec('PRAGMA foreign_keys=ON;')
db.exec(sql.slice(sql.indexOf('CREATE TABLE'),sql.indexOf('DELIMITER'))
 .replaceAll('INT PRIMARY KEY AUTO_INCREMENT','INTEGER PRIMARY KEY AUTOINCREMENT')
 .replace("ENUM('OPEN','IN_PROGRESS','RESOLVED')","TEXT")
 .replace('INDEX idx_pattern (area, category, filed_on),',''))
db.exec('CREATE INDEX idx_pattern ON complaint(area,category,filed_on)')
db.exec(sql.slice(sql.indexOf('CREATE VIEW')))
const rows=(q,...p)=>db.prepare(q).all(...p)
const run=(q,...p)=>db.prepare(q).run(...p)
const select='SELECT c.*, ci.citizen_name, d.dept_name FROM complaint c JOIN citizen ci USING(citizen_id) JOIN department d USING(dept_id)'
const log='SELECT l.*,c.area,c.category,c.dept_id,a.auth_name,a.designation,a.level_no FROM escalation_log l JOIN complaint c USING(complaint_id) JOIN authority a ON a.auth_id=l.auth_id'
function one(id) {
 const c=rows(select+' WHERE complaint_id=?',id)[0]
 if(!c) throw new HttpError(404,'Unknown complaint')
 return {...c,escalations:rows(log+' WHERE l.complaint_id=? ORDER BY log_id',id)}
}
const queries={
 '/complaints':select+' ORDER BY filed_on DESC,complaint_id DESC',
 '/citizens':'SELECT citizen_id,citizen_name FROM citizen',
 '/departments':'SELECT * FROM department',
 '/alerts':'SELECT p.*,d.dept_name,a.auth_name,a.designation FROM pattern_alert p JOIN department d USING(dept_id) JOIN authority a ON p.auth_id=a.auth_id ORDER BY p.alert_id DESC',
 '/escalations':log+' ORDER BY l.log_id DESC',
 '/accountability':'SELECT * FROM v_accountability'
}
function api(method,url,b) {
 const match=url.match(/^\/complaints\/(\d+)(\/status|\/resolve)?$/)
 if(method==='GET'){
  if(Object.hasOwn(queries,url))return rows(queries[url])
  if(match&&!match[2])return one(+match[1])
 }
 if(method==='POST'&&url==='/complaints'){
  const r=run('INSERT INTO complaint(citizen_id,dept_id,area,category,description,filed_on) VALUES (?,?,?,?,?,?)',
   positiveInt(b.citizen_id,'Citizen'),positiveInt(b.dept_id,'Department'),text(b.area,'Area',{max:30}),text(b.category,'Category',{max:40}),text(b.description,'Description',{max:200,required:false}),isoDate(b.filed_on,'Filed on'))
  return one(r.lastInsertRowid)
 }
 if(match){
  const c=one(+match[1])
  if(method==='PATCH'&&match[2]==='/status'&&c.status==='OPEN'&&b.status==='IN_PROGRESS')
   run("UPDATE complaint SET status='IN_PROGRESS' WHERE complaint_id=?",c.complaint_id)
  else if(method==='POST'&&match[2]==='/resolve'&&c.status!=='RESOLVED'){
   const date=isoDate(b.resolved_on,'Resolution date')
   if(date<c.filed_on) throw new HttpError(400,'Choose a date on or after the filing date.')
   run("UPDATE complaint SET status='RESOLVED', resolved_on=? WHERE complaint_id=?",date,c.complaint_id)
  } else throw new HttpError(409,'Invalid change')
  return one(c.complaint_id)
 }
 if(method==='POST'&&url==='/run/detect-patterns'){
  const day=isoDate(b.today,'Review date')
  return run(`INSERT OR IGNORE INTO pattern_alert (area,category,dept_id,complaint_count,detected_on,auth_id)
   SELECT c.area,c.category,c.dept_id,COUNT(*),?,a.auth_id
   FROM complaint c JOIN authority a ON a.dept_id=c.dept_id AND a.level_no=2
   WHERE c.filed_on BETWEEN date(?,?) AND ?
   GROUP BY c.area,c.category,c.dept_id,a.auth_id HAVING COUNT(*)>=?`,
   day,day,'-'+positiveInt(b.days??30,'Days')+' days',day,positiveInt(b.min??3,'Threshold'))
 }
 if(method==='POST'&&url==='/run/escalate'){
  const day=isoDate(b.today,'Review date')
  db.exec('BEGIN')
  try {
   const due=rows(`SELECT c.complaint_id,a.auth_id,CAST(julianday(?)-julianday(c.filed_on) AS INTEGER) AS age
    FROM complaint c JOIN authority a ON a.dept_id=c.dept_id AND a.level_no=c.escalation_level+1
    WHERE c.status<>'RESOLVED' AND julianday(?)-julianday(c.filed_on)>?*(c.escalation_level+1)`,day,day,positiveInt(b.days??7,'Days'))
   for(const c of due){
    run('INSERT INTO escalation_log(complaint_id,auth_id,escalated_on,reason) VALUES(?,?,?,?)',c.complaint_id,c.auth_id,day,'Unresolved for '+c.age+' days')
    run('UPDATE complaint SET escalation_level=escalation_level+1 WHERE complaint_id=?',c.complaint_id)
   }
   db.exec('COMMIT')
   return {new_escalations:due}
  } catch(e){db.exec('ROLLBACK'); throw e}
 }
 throw new HttpError(404,'Unknown route')
}
const port=Number(process.env.PORT)||4000
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){res.writeHead(403);return res.end()}
 if(['/', '/index.html'].includes(req.url)){
  res.setHeader('Content-Type','text/html; charset=utf-8')
  return res.end(fs.readFileSync(path.join(__dirname,'public/index.html')))
 }
 res.setHeader('Content-Type','application/json')
 try{
  if(!req.url.startsWith('/api/'))throw new HttpError(404,'Unknown route')
  if(req.method!=='GET'&&req.headers['content-type']!=='application/json')throw new HttpError(415,'Send JSON')
  let body=''
  for await(const s of req){body+=s;if(body.length>8192) throw new HttpError(413,'Request too large')}
  res.end(JSON.stringify(api(req.method,req.url.slice(4).split('?')[0],JSON.parse(body||'{}'))))
 } catch(e){res.statusCode=e.status||400; res.end(JSON.stringify({error:e.message}))}
})
server.listen(port,'127.0.0.1',()=>console.log('CivicTrace classroom demo | http://127.0.0.1:'+port+' | Stop with Ctrl+C to reset sample data.'))
