/* DELTA OPPORTUNITIES — extension : rôles (admin, entreprise, formateur, évaluateur), tests, formations, correspondance, classement, recrutement, suivi, réseau. */
const crypto = require('crypto');
const STAGES = ['nouveau', 'présélection', 'test', 'entretien', 'offre', 'recruté', 'refusé'];
const KINDS = ['partenaire', 'fournisseur', 'prestataire', 'financement', 'collaborateur'];
const sk = v => { try { const x = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(x) ? x : []; } catch (e) { return []; } };
const lv = s => s >= 85 ? 4 : s >= 65 ? 3 : s >= 40 ? 2 : 1;
const match = (need, have) => { const n = sk(need); if (!n.length) return { score: null, missing: [] }; let t = 0; const missing = []; n.forEach(s => { const h = have[String(s.n).toLowerCase()] || 0, r = s.l || 1; t += Math.min(h / r, 1); if (h < r) missing.push(s.n); }); return { score: Math.round(t / n.length * 100), missing }; };
exports.init = async q => {
  await q(`alter table users drop constraint if exists users_role_check`);
  await q(`alter table users add constraint users_role_check check(role in('super','admin','org','candidate','trainer','evaluator'))`);
  await q(`alter table account_requests drop constraint if exists account_requests_role_check`);
  await q(`alter table account_requests add constraint account_requests_role_check check(role in('org','company','candidate','trainer','evaluator'))`);
  await q(`alter table users add column if not exists kind text`);
  await q(`alter table applications add column if not exists stage text not null default 'nouveau'`);
  await q(`create table if not exists ext_tests(id serial primary key,owner_id int not null references users(id) on delete cascade,title text not null,kind text not null,skill text,questions jsonb not null,created_at timestamptz default now())`);
  await q(`create table if not exists ext_results(id serial primary key,test_id int not null references ext_tests(id) on delete cascade,user_id int not null references users(id) on delete cascade,score int not null,created_at timestamptz default now())`);
  await q(`create table if not exists ext_courses(id serial primary key,trainer_id int not null references users(id) on delete cascade,title text not null,skill text,level int not null default 1,content text,created_at timestamptz default now())`);
  await q(`create table if not exists ext_enroll(course_id int not null references ext_courses(id) on delete cascade,user_id int not null references users(id) on delete cascade,progress int not null default 0,primary key(course_id,user_id))`);
  await q(`create table if not exists ext_interviews(id serial primary key,company_id int not null references users(id) on delete cascade,app_id int not null references applications(id) on delete cascade,at text not null,mode text,place text,status text not null default 'prévu')`);
  await q(`create table if not exists ext_hires(id serial primary key,company_id int not null references users(id) on delete cascade,user_id int not null references users(id) on delete cascade,app_id int unique references applications(id) on delete set null,title text,started timestamptz default now())`);
  await q(`create table if not exists ext_reviews(id serial primary key,hire_id int not null references ext_hires(id) on delete cascade,period text,score int,comment text,needs text,created_at timestamptz default now())`);
  await q(`alter table ext_tests add column if not exists minutes int`);
  await q(`alter table ext_interviews add column if not exists score int`);
  await q(`alter table ext_interviews add column if not exists notes text`);
  await q(`create table if not exists ext_starts(test_id int not null references ext_tests(id) on delete cascade,user_id int not null references users(id) on delete cascade,at timestamptz not null default now(),primary key(test_id,user_id))`);
  await q(`create table if not exists ext_notes(id serial primary key,company_id int not null references users(id) on delete cascade,user_id int not null references users(id) on delete cascade,text text not null,at timestamptz default now())`);
  await q(`create table if not exists ext_obj(id serial primary key,user_id int not null references users(id) on delete cascade,title text not null,due date,done boolean not null default false)`);
  await q(`create table if not exists ext_log(id bigserial primary key,actor_id int,actor text,role text,action text,detail text,at timestamptz default now())`);
  await q(`alter table users add column if not exists acct text`);
  await q(`update users set acct=case when role='org' then coalesce(kind,'org') else role end where acct is null`);
  await q(`drop index if exists users_phone_unique`);
  await q(`create unique index if not exists users_phone_acct on users(phone,acct) where phone is not null`);
  await q(`create table if not exists ext_flags(k text primary key,v boolean not null default false)`);
  for (const r of ['admin', 'trainer', 'evaluator']) await q(`insert into ext_flags(k,v) select $1,true where exists(select 1 from users where role=$1) on conflict(k) do nothing`, [r]);
  await q(`create table if not exists ext_geo(id bigserial primary key,user_id int not null references users(id) on delete cascade,lat double precision not null,lng double precision not null,acc real,kind text,at timestamptz not null default now())`);
  await q(`create table if not exists ext_push(id serial primary key,user_id int not null references users(id) on delete cascade,endpoint text unique not null,p256dh text not null,auth text not null,at timestamptz default now())`);
  await q(`alter table account_requests add column if not exists ack boolean not null default true`);
  await q(`alter table account_requests alter column ack set default false`);
  await q(`create table if not exists ext_posts(id serial primary key,author_id int not null references users(id) on delete cascade,kind text not null,title text not null,body text,link text,image text,aud text[] not null default '{candidate,org,company}',created_at timestamptz default now())`);
  await q(`create table if not exists ext_pay(id serial primary key,method text not null,number text not null,holder text,created_at timestamptz default now())`);
  await q(`create table if not exists ext_photos(user_id int primary key references users(id) on delete cascade,data text not null,at timestamptz default now())`);
  await q(`create table if not exists ext_voice(id serial primary key,from_id int not null references users(id) on delete cascade,to_id int not null references users(id) on delete cascade,data text not null,dur int not null,at timestamptz default now())`);
  await q(`update users set kind='company' where acct='company' and kind is distinct from 'company'`);
  await q(`create table if not exists ext_net(id serial primary key,owner_id int not null references users(id) on delete cascade,kind text not null,title text not null,description text,country text,domain text,created_at timestamptz default now())`);
};
const route0 = async (a, b, me, h) => {
  if (!/^x[A-Z]/.test(a)) return;
  const { q, str, E, note } = h, R = me.role, co = R === 'org' && me.kind === 'company', ad = R === 'super' || R === 'admin';
  const need = (...r) => { if (r.indexOf(R) < 0) throw E(403, 'Action non autorisée'); };
  const id = parseInt(b.id, 10), have = async uid => Object.fromEntries((await q(`select lower(name) n,level from skills where user_id=$1`, [uid])).map(x => [x.n, x.level]));
  if (a === 'xAdminCreate') {
    need('super'); const role = ['admin', 'trainer', 'evaluator'].includes(b.role) ? b.role : null, name = str(b.name, 120), idt = str(b.ident, 120).toLowerCase().replace(/[\s().-]/g, m => (b.ident || '').includes('@') ? m : '');
    if (!role || !name || !idt) throw E(400, 'Rôle, nom et identifiant obligatoires.');
    const pw = crypto.randomBytes(9).toString('base64url'), s = crypto.randomBytes(16).toString('hex'), ph = s + ':' + crypto.scryptSync(pw, s, 64).toString('hex'), mail = idt.includes('@');
    await q(`insert into users(email,phone,name,role,pw,status,must_change,acct) values($1,$2,$3,$4,$5,'active',true,$4)`, [mail ? idt : idt + '.' + role + '@phone.delta.invalid', mail ? null : idt, name, role, ph]); await q(`insert into ext_flags(k,v) values($1,true) on conflict(k) do update set v=true`, [role]);
    return { ok: 1, password: pw };
  }
  if (a === 'xTestSave') {
    need('trainer', 'evaluator', 'super', 'admin', 'org'); const qs = (Array.isArray(b.questions) ? b.questions : []).slice(0, 40).map(x => ({ q: str(x.q, 300), o: (x.o || []).slice(0, 6).map(o => str(o, 200)), k: parseInt(x.k, 10) })).filter(x => x.q && x.o.length > 1 && x.k >= 0 && x.k < x.o.length);
    if (!str(b.title, 150) || !qs.length) throw E(400, 'Titre et au moins une question valide (2 choix et une bonne réponse).');
    await q(`insert into ext_tests(owner_id,title,kind,skill,questions,minutes) values($1,$2,$3,$4,$5::jsonb,$6)`, [me.id, str(b.title, 150), ['technique', 'comportemental', 'examen', 'exercice'].includes(b.kind) ? b.kind : 'technique', str(b.skill, 80) || null, JSON.stringify(qs), Math.max(0, Math.min(180, parseInt(b.minutes, 10) || 0)) || null]); return { ok: 1 };
  }
  if (a === 'xTests') {
    const r = await q(`select t.id,t.title,t.kind,t.skill,t.questions,t.minutes,t.owner_id,u.name owner,(select max(score) from ext_results x where x.test_id=t.id and x.user_id=$1) best,(select count(*)::int from ext_results x where x.test_id=t.id) taken from ext_tests t join users u on u.id=t.owner_id order by t.id desc limit 200`, [me.id]);
    return { items: r.map(t => ({ id: t.id, title: t.title, kind: t.kind, skill: t.skill, minutes: t.minutes, owner: t.owner, n: sk(t.questions).length, best: t.best, taken: t.taken, mine: t.owner_id === me.id, questions: R === 'candidate' ? sk(t.questions).map(x => ({ q: x.q, o: x.o })) : undefined })) };
  }
  if (a === 'xTestTake') {
    need('candidate'); const t = (await q(`select * from ext_tests where id=$1`, [id]))[0]; if (!t) throw E(404, 'Test introuvable');
    if (t.minutes) { const st = (await q(`select at from ext_starts where test_id=$1 and user_id=$2`, [id, me.id]))[0]; if (!st || Date.now() - new Date(st.at) > (t.minutes + 1) * 60000) throw E(400, 'Temps écoulé ou test non démarré.'); } const qs = sk(t.questions), ans = Array.isArray(b.answers) ? b.answers : [];
    const ok = qs.filter((x, i) => parseInt(ans[i], 10) === x.k).length, score = Math.round(ok / qs.length * 100);
    await q(`insert into ext_results(test_id,user_id,score) values($1,$2,$3)`, [id, me.id, score]);
    if (t.skill && score >= 40) await q(`insert into skills(user_id,name,level) values($1,$2,$3) on conflict(user_id,name) do update set level=greatest(skills.level,excluded.level)`, [me.id, t.skill, lv(score)]);
    await note(t.owner_id, me.name + ' a passé « ' + t.title + ' » : ' + score + ' %'); return { score, ok, total: qs.length, wrong: qs.map((x, i) => parseInt(ans[i], 10) === x.k ? null : { q: x.q, good: x.o[x.k] }).filter(Boolean) };
  }
  if (a === 'xResults') { need('trainer', 'evaluator', 'super', 'admin', 'org'); return { items: await q(`select r.id,t.title,u.name,r.score,to_char(r.created_at,'YYYY-MM-DD') d from ext_results r join ext_tests t on t.id=r.test_id join users u on u.id=r.user_id where ($2 or t.owner_id=$1) order by r.id desc limit 300`, [me.id, ad]) }; }
  if (a === 'xCourseSave') { need('trainer', 'super', 'admin', 'org'); if (!str(b.title, 150)) throw E(400, 'Titre obligatoire'); await q(`insert into ext_courses(trainer_id,title,skill,level,content) values($1,$2,$3,$4,$5)`, [me.id, str(b.title, 150), str(b.skill, 80) || null, Math.min(4, Math.max(1, parseInt(b.level, 10) || 1)), str(b.content, 5000)]); return { ok: 1 }; }
  if (a === 'xCourses') return { items: await q(`select c.id,c.title,c.skill,c.level,c.content,u.name trainer,c.trainer_id=$1 mine,e.progress,(select count(*)::int from ext_enroll z where z.course_id=c.id) learners from ext_courses c join users u on u.id=c.trainer_id left join ext_enroll e on e.course_id=c.id and e.user_id=$1 order by c.id desc limit 200`, [me.id]) };
  if (a === 'xEnroll') { need('candidate'); await q(`insert into ext_enroll(course_id,user_id) values($1,$2) on conflict do nothing`, [id, me.id]); return { ok: 1 }; }
  if (a === 'xProgress') {
    need('candidate'); const p = Math.min(100, Math.max(0, parseInt(b.progress, 10) || 0)); await q(`update ext_enroll set progress=$3 where course_id=$1 and user_id=$2`, [id, me.id, p]);
    if (p === 100) { const c = (await q(`select * from ext_courses where id=$1`, [id]))[0]; if (c) { if (c.skill) await q(`insert into skills(user_id,name,level) values($1,$2,$3) on conflict(user_id,name) do update set level=greatest(skills.level,excluded.level)`, [me.id, c.skill, c.level]); await note(c.trainer_id, me.name + ' a terminé « ' + c.title + ' »'); } } return { ok: 1 };
  }
  if (a === 'xLearners') { need('trainer', 'super', 'admin'); return { items: await q(`select c.title,u.name,e.progress from ext_enroll e join ext_courses c on c.id=e.course_id join users u on u.id=e.user_id where ($2 or c.trainer_id=$1) order by c.id desc limit 300`, [me.id, ad]) }; }
  if (a === 'xMatch') {
    need('candidate'); const hv = await have(me.id), opps = await q(`select o.id,o.type,o.title,o.country,o.skills,u.org_name from opportunities o join users u on u.id=o.org_id where o.status='published' order by o.id desc limit 300`);
    const items = opps.map(o => ({ id: o.id, type: o.type, title: o.title, country: o.country, org: o.org_name, ...match(o.skills, hv) })).filter(x => x.score != null).sort((p, r) => r.score - p.score).slice(0, 15);
    const miss = [...new Set(items.flatMap(x => x.missing))].slice(0, 6), courses = miss.length ? await q(`select c.id,c.title,c.skill from ext_courses c where lower(c.skill)=any($1) limit 10`, [miss.map(s => s.toLowerCase())]) : [], tests = miss.length ? await q(`select id,title,skill from ext_tests where lower(skill)=any($1) limit 10`, [miss.map(s => s.toLowerCase())]) : [];
    return { items, missing: miss, courses, tests };
  }
  if (a === 'xTalents') {
    need('org'); const o = id ? (await q(`select skills from opportunities where id=$1 and org_id=$2`, [id, me.id]))[0] : null, t = str(b.text, 80).toLowerCase();
    const us = await q(`select u.id,u.name,u.country,(select json_agg(json_build_object('n',s.name,'l',s.level)) from skills s where s.user_id=u.id) sk,(select round(avg(score)) from ext_results r where r.user_id=u.id) avgt from users u where u.role='candidate' and u.status='active' limit 400`);
    const items = us.map(u => { const hv = Object.fromEntries(sk(u.sk).map(s => [s.n.toLowerCase(), s.l])), m = o ? match(o.skills, hv) : { score: null, missing: [] }; return { id: u.id, name: u.name, country: u.country, skills: sk(u.sk).map(s => s.n + ' ' + s.l + '/4').join(', '), avgt: u.avgt, score: m.score }; }).filter(x => !t || (x.skills + x.name).toLowerCase().includes(t)).sort((p, r) => (r.score || 0) - (p.score || 0)).slice(0, 40);
    return { items };
  }
  if (a === 'xMyOpps') { need('org'); return { items: await q(`select id,title,type from opportunities where org_id=$1 order by id desc`, [me.id]) }; }
  if (a === 'xRank') {
    if (!co) throw E(403, 'Réservé aux entreprises'); const o = (await q(`select id,skills from opportunities where id=$1 and org_id=$2`, [id, me.id]))[0]; if (!o) throw E(404, 'Annonce introuvable');
    const w = [b.ws, b.wt, b.we].map(x => Math.max(0, parseInt(x, 10) || 0)), tot = w[0] + w[1] + w[2] || 1;
    const ap = await q(`select a.id aid,a.stage,u.id uid,u.name,(select json_agg(json_build_object('n',s.name,'l',s.level)) from skills s where s.user_id=u.id) sk,(select round(avg(score)) from ext_results r where r.user_id=u.id) avgt from applications a join users u on u.id=a.user_id where a.opp_id=$1`, [id]);
    const items = ap.map(x => { const S = sk(x.sk), hv = Object.fromEntries(S.map(s => [s.n.toLowerCase(), s.l])), m = match(o.skills, hv), sc = m.score == null ? 0 : m.score, te = x.avgt == null ? 0 : +x.avgt, ex = Math.min(100, S.reduce((n, s) => n + s.l, 0) * 10); return { aid: x.aid, uid: x.uid, name: x.name, stage: x.stage, skills: sc, tests: te, exp: ex, missing: m.missing, total: Math.round((sc * w[0] + te * w[1] + ex * w[2]) / tot) }; }).sort((p, r) => r.total - p.total).map((x, i) => ({ ...x, rank: i + 1 }));
    return { items, stages: STAGES };
  }
  if (a === 'xStage') {
    if (!co) throw E(403, 'Réservé aux entreprises'); const s = str(b.stage, 20); if (STAGES.indexOf(s) < 0) throw E(400, 'Étape inconnue');
    const x = (await q(`select a.id,a.user_id,p.title from applications a join opportunities p on p.id=a.opp_id where a.id=$1 and p.org_id=$2`, [id, me.id]))[0]; if (!x) throw E(404, 'Candidature introuvable');
    await q(`update applications set stage=$2 where id=$1`, [id, s]); await note(x.user_id, '« ' + x.title + ' » : votre candidature passe à l’étape « ' + s + ' ».');
    if (s === 'recruté') { await q(`insert into ext_hires(company_id,user_id,app_id,title) values($1,$2,$3,$4) on conflict(app_id) do nothing`, [me.id, x.user_id, x.id, x.title]); await note(x.user_id, 'Félicitations ! Votre suivi de carrière (évaluations, formations, nouvelles opportunités) est ouvert dans l’onglet Carrière.'); } return { ok: 1 };
  }
  if (a === 'xInterview') {
    if (!co) throw E(403, 'Réservé aux entreprises'); const x = (await q(`select a.user_id,p.title from applications a join opportunities p on p.id=a.opp_id where a.id=$1 and p.org_id=$2`, [id, me.id]))[0]; if (!x || !str(b.at, 40)) throw E(400, 'Candidature et date obligatoires');
    await q(`insert into ext_interviews(company_id,app_id,at,mode,place) values($1,$2,$3,$4,$5)`, [me.id, id, str(b.at, 40), str(b.mode, 30), str(b.place, 200)]); await q(`update applications set stage='entretien' where id=$1`, [id]); await note(x.user_id, 'Entretien pour « ' + x.title + ' » le ' + str(b.at, 40).replace('T', ' ') + (b.place ? ' — ' + str(b.place, 200) : '')); return { ok: 1 };
  }
  if (a === 'xInterviews') return { items: await q(`select i.id,i.at,i.mode,i.place,i.status,i.score,i.notes,p.title,cu.name cand,co.name company from ext_interviews i join applications a on a.id=i.app_id join opportunities p on p.id=a.opp_id join users cu on cu.id=a.user_id join users co on co.id=i.company_id where i.company_id=$1 or a.user_id=$1 order by i.at desc limit 100`, [me.id]) };
  if (a === 'xHires') return { items: await q(`select h.id,h.title,to_char(h.started,'YYYY-MM-DD') started,cu.name cand,co.name company,(select json_agg(json_build_object('period',r.period,'score',r.score,'comment',r.comment,'needs',r.needs) order by r.id desc) from ext_reviews r where r.hire_id=h.id) reviews from ext_hires h join users cu on cu.id=h.user_id join users co on co.id=h.company_id where h.company_id=$1 or h.user_id=$1 order by h.id desc`, [me.id]) };
  if (a === 'xReview') {
    if (!co) throw E(403, 'Réservé aux entreprises'); const h2 = (await q(`select user_id,title from ext_hires where id=$1 and company_id=$2`, [id, me.id]))[0]; if (!h2) throw E(404, 'Collaborateur introuvable');
    await q(`insert into ext_reviews(hire_id,period,score,comment,needs) values($1,$2,$3,$4,$5)`, [id, str(b.period, 40), Math.min(100, Math.max(0, parseInt(b.score, 10) || 0)), str(b.comment, 1000), str(b.needs, 300)]); await note(h2.user_id, 'Nouvelle évaluation de performance reçue pour « ' + h2.title + ' ».'); return { ok: 1 };
  }
  if (a === 'xCareer') {
    need('candidate'); const hs = await q(`select needs from ext_reviews r join ext_hires h on h.id=r.hire_id where h.user_id=$1 order by r.id desc limit 3`, [me.id]), nd = [...new Set(hs.flatMap(r => String(r.needs || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)))].slice(0, 8);
    return { needs: nd, courses: nd.length ? await q(`select id,title,skill from ext_courses where lower(skill)=any($1) limit 10`, [nd]) : [] };
  }
  if (a === 'xNetSave') { need('org', 'super', 'admin'); if (KINDS.indexOf(b.kind) < 0 || !str(b.title, 150)) throw E(400, 'Type et titre obligatoires'); await q(`insert into ext_net(owner_id,kind,title,description,country,domain) values($1,$2,$3,$4,$5,$6)`, [me.id, b.kind, str(b.title, 150), str(b.description, 1500), str(b.country, 60), str(b.domain, 80)]); return { ok: 1 }; }
  if (a === 'xNet') { const t = '%' + str(b.text, 60).toLowerCase() + '%'; return { items: await q(`select n.id,n.kind,n.title,n.description,n.country,n.domain,u.org_name,n.owner_id=$1 mine from ext_net n join users u on u.id=n.owner_id where ($2='' or n.kind=$2) and lower(n.title||' '||coalesce(n.description,'')||' '||coalesce(n.domain,'')) like $3 order by n.id desc limit 100`, [me.id, str(b.kind, 20), t]) }; }
  if (a === 'xNetDel') { await q(`delete from ext_net where id=$1 and (owner_id=$2 or $3)`, [id, me.id, ad]); return { ok: 1 }; }
  if (a === 'xNetContact') { need('org'); const n = (await q(`select owner_id,title from ext_net where id=$1`, [id]))[0]; if (!n) throw E(404, 'Introuvable'); await note(n.owner_id, (me.org_name || me.name) + ' est intéressé par « ' + n.title + ' ». Contactez-le via la messagerie.'); return { ok: 1 }; }
  if (a === 'xLeader') return { items: await q(`select u.name,round(avg(r.score))::int avg,count(*)::int n from ext_results r join users u on u.id=r.user_id group by u.id,u.name having count(*)>=1 order by avg desc,n desc limit 20`) };
  if (a === 'xDash') {
    const c = async (t, w = 'true', p = []) => (await q(`select count(*)::int n from ${t} where ${w}`, p))[0].n;
    if (ad) return { kpi: { 'Candidats': await c('users', `role='candidate'`), 'Entreprises': await c('users', `role='org' and kind='company'`), 'Organisations': await c('users', `role='org' and coalesce(kind,'')<>'company'`), 'Formateurs': await c('users', `role='trainer'`), 'Évaluateurs': await c('users', `role='evaluator'`), 'Annonces': await c('opportunities'), 'Candidatures': await c('applications'), 'Recrutements': await c('ext_hires'), 'Tests passés': await c('ext_results'), 'Formations': await c('ext_courses'), 'Entretiens': await c('ext_interviews'), 'Réseau': await c('ext_net') } };
    if (R === 'candidate') return { kpi: { 'Candidatures': await c('applications', 'user_id=$1', [me.id]), 'Tests passés': await c('ext_results', 'user_id=$1', [me.id]), 'Formations suivies': await c('ext_enroll', 'user_id=$1', [me.id]), 'Entretiens': await c('ext_interviews i join applications a on a.id=i.app_id', 'a.user_id=$1', [me.id]) } };
    if (R === 'org') return { kpi: { 'Annonces': await c('opportunities', 'org_id=$1', [me.id]), 'Candidatures reçues': await c('applications a join opportunities p on p.id=a.opp_id', 'p.org_id=$1', [me.id]), 'Collaborateurs': await c('ext_hires', 'company_id=$1', [me.id]), 'Entretiens': await c('ext_interviews', 'company_id=$1', [me.id]), 'Mes offres réseau': await c('ext_net', 'owner_id=$1', [me.id]) } };
    return { kpi: { 'Formations': await c('ext_courses', 'trainer_id=$1', [me.id]), 'Tests créés': await c('ext_tests', 'owner_id=$1', [me.id]), 'Résultats reçus': await c('ext_results r join ext_tests t on t.id=r.test_id', 't.owner_id=$1', [me.id]), 'Apprenants': await c('ext_enroll e join ext_courses c on c.id=e.course_id', 'c.trainer_id=$1', [me.id]) } };
  }
  if (a === 'xConvPairs') { need('super'); const t = '%' + str(b.text, 60).toLowerCase() + '%', c = str(b.q, 80) ? '%' + str(b.q, 80) + '%' : '', u = parseInt(b.uid, 10) || 0; return { items: await q(`select x.a,x.b,ua.name na,ua.role ra,ub.name nb,ub.role rb,x.n,x.v,to_char(x.first,'YYYY-MM-DD') first,to_char(x.last,'YYYY-MM-DD HH24:MI') last from (select least(from_id,to_id) a,greatest(from_id,to_id) b,count(*)::int n,(count(*) filter (where body like '[[voice:%'))::int v,min(created_at) first,max(created_at) last from messages where ($2='' or body ilike $2) group by 1,2) x join users ua on ua.id=x.a join users ub on ub.id=x.b where lower(ua.name||' '||ub.name) like $1 and ($3=0 or x.a=$3 or x.b=$3) order by x.last desc limit 200`, [t, c, u]) }; }
  if (a === 'xConvOpen') { need('super'); const x = parseInt(b.a, 10), y = parseInt(b.b, 10); await h.audit('Consultation de conversation', 'utilisateurs ' + x + ' / ' + y); return { items: await q(`select m.id,m.from_id,u.name,m.body,m.read,to_char(m.created_at,'YYYY-MM-DD HH24:MI:SS') at from messages m join users u on u.id=m.from_id where (m.from_id=$1 and m.to_id=$2) or (m.from_id=$2 and m.to_id=$1) order by m.id limit 2000`, [x, y]) }; }
  if (a === 'xLog') { need('super', 'admin'); return { items: await q(`select id,actor,role,action,detail,to_char(at,'YYYY-MM-DD HH24:MI') at from ext_log order by id desc limit 500`) }; }
  if (a === 'xBackup') { need('super'); const o = {}; for (const t of ['ext_tests', 'ext_results', 'ext_courses', 'ext_enroll', 'ext_interviews', 'ext_hires', 'ext_reviews', 'ext_net', 'ext_notes', 'ext_obj', 'ext_log']) o[t] = await q(`select * from ${t} limit 20000`); return { data: o, at: new Date().toISOString() }; }
  if (a === 'xTestStart') { need('candidate'); await q(`insert into ext_starts(test_id,user_id) values($1,$2) on conflict(test_id,user_id) do update set at=now()`, [id, me.id]); return { ok: 1 }; }
  if (a === 'xIssuable') {
    need('trainer', 'evaluator', 'super');
    if (R === 'super') return { items: (await q(`select e.course_id cid,e.user_id uid,u.name,c.title,c.skill from ext_enroll e join ext_courses c on c.id=e.course_id join users u on u.id=e.user_id where e.progress=100 and c.skill is not null order by e.course_id desc limit 100`)).concat(await q(`select r.id rid,r.user_id uid,u.name,t.title,t.skill,r.score from ext_results r join ext_tests t on t.id=r.test_id join users u on u.id=r.user_id where r.score>=60 and t.skill is not null order by r.id desc limit 100`)) };
    return { items: R === 'trainer' ? await q(`select e.course_id cid,e.user_id uid,u.name,c.title,c.skill from ext_enroll e join ext_courses c on c.id=e.course_id join users u on u.id=e.user_id where c.trainer_id=$1 and e.progress=100 and c.skill is not null order by e.course_id desc limit 200`, [me.id]) : await q(`select r.id rid,r.user_id uid,u.name,t.title,t.skill,r.score from ext_results r join ext_tests t on t.id=r.test_id join users u on u.id=r.user_id where ($2 or t.owner_id=$1) and r.score>=60 and t.skill is not null order by r.id desc limit 200`, [me.id, R === 'super']) };
  }
  if (a === 'xIssue') {
    need('trainer', 'evaluator', 'super'); let uid, skill, score, level;
    if (R === 'trainer' || (R === 'super' && b.cid)) { const c = (await q(`select c.skill,c.level,e.user_id from ext_enroll e join ext_courses c on c.id=e.course_id where e.course_id=$1 and e.user_id=$2 and ($4 or c.trainer_id=$3) and e.progress=100`, [parseInt(b.cid, 10), parseInt(b.uid, 10), me.id, R === 'super']))[0]; if (!c) throw E(404, 'Non éligible'); uid = c.user_id; skill = c.skill; score = 100; level = c.level; }
    else { const r = (await q(`select r.user_id,r.score,t.skill from ext_results r join ext_tests t on t.id=r.test_id where r.id=$1 and ($3 or t.owner_id=$2) and r.score>=60`, [parseInt(b.rid, 10), me.id, R === 'super']))[0]; if (!r) throw E(404, 'Non éligible'); uid = r.user_id; skill = r.skill; score = r.score; level = lv(r.score); }
    const code = crypto.randomBytes(5).toString('hex').toUpperCase(); await q(`insert into certificates(user_id,skill,score,level,code) values($1,$2,$3,$4,$5)`, [uid, skill, score, level, code]); await note(uid, 'Attestation délivrée pour « ' + skill + ' » — code de vérification : ' + code); return { code };
  }
  if (a === 'xCharts') {
    const S = (t, r) => ({ t, l: r.map(x => x.l), v: r.map(x => x.n) }), mon = (tb, w, p = []) => q(`select to_char(date_trunc('month',${tb}.created_at),'MM/YY') l,count(*)::int n from ${tb} where ${w} and ${tb}.created_at>now()-interval '6 months' group by date_trunc('month',${tb}.created_at),1 order by date_trunc('month',${tb}.created_at)`, p), fun = (f, w, p = []) => q(`select a.stage l,count(*)::int n from ${f} where ${w} group by 1`, p);
    if (ad) return { series: [S('Inscriptions par mois', await mon('users', `role<>'super'`)), S('Annonces par mois', await mon('opportunities', 'true')), S('Entonnoir de recrutement', await fun('applications a', 'true'))] };
    if (R === 'org') return { series: [S('Annonces par mois', await mon('opportunities', 'org_id=$1', [me.id])), S('Entonnoir de recrutement', await fun('applications a join opportunities p on p.id=a.opp_id', 'p.org_id=$1', [me.id]))] };
    if (R === 'candidate') return { series: [S('Mes derniers scores (%)', (await q(`select to_char(created_at,'DD/MM') l,score n from ext_results where user_id=$1 order by id desc limit 8`, [me.id])).reverse())] };
    if (R === 'trainer') return { series: [S('Progression des apprenants', await q(`select case when progress=100 then 'Terminé' when progress>=50 then '50-99 %' else '0-49 %' end l,count(*)::int n from ext_enroll e join ext_courses c on c.id=e.course_id where c.trainer_id=$1 group by 1`, [me.id]))] };
    return { series: [S('Répartition des scores', await q(`select case when score<40 then '0-39' when score<60 then '40-59' when score<80 then '60-79' else '80-100' end l,count(*)::int n from ext_results r join ext_tests t on t.id=r.test_id where t.owner_id=$1 group by 1 order by 1`, [me.id]))] };
  }
  if (a === 'xFile') {
    if (!co) throw E(403, 'Réservé aux entreprises'); if (!(await q(`select 1 from applications a join opportunities p on p.id=a.opp_id where a.user_id=$1 and p.org_id=$2 limit 1`, [id, me.id])).length) throw E(403, 'Ce candidat n’a pas postulé chez vous.');
    return { u: (await q(`select name,country,phone from users where id=$1`, [id]))[0], skills: await q(`select name,level from skills where user_id=$1`, [id]), tests: await q(`select t.title,r.score,to_char(r.created_at,'YYYY-MM-DD') d from ext_results r join ext_tests t on t.id=r.test_id where r.user_id=$1 order by r.id desc limit 20`, [id]), apps: await q(`select p.title,a.stage from applications a join opportunities p on p.id=a.opp_id where a.user_id=$1 and p.org_id=$2`, [id, me.id]), docs: await q(`select distinct d.name from documents d join application_docs x on x.doc_id=d.id join applications a on a.id=x.app_id join opportunities p on p.id=a.opp_id where d.user_id=$1 and p.org_id=$2`, [id, me.id]), notes: await q(`select id,text,to_char(at,'YYYY-MM-DD') d from ext_notes where company_id=$1 and user_id=$2 order by id desc`, [me.id, id]) };
  }
  if (a === 'xNote') { if (!co) throw E(403, 'Réservé aux entreprises'); if (!str(b.text, 1000)) throw E(400, 'Note vide'); await q(`insert into ext_notes(company_id,user_id,text) values($1,$2,$3)`, [me.id, id, str(b.text, 1000)]); return { ok: 1 }; }
  if (a === 'xIvScore') { if (!co) throw E(403, 'Réservé aux entreprises'); await q(`update ext_interviews set score=$3,notes=$4,status='réalisé' where id=$1 and company_id=$2`, [id, me.id, Math.min(100, Math.max(0, parseInt(b.score, 10) || 0)), str(b.notes, 500)]); return { ok: 1 }; }
  if (a === 'xObjList') { need('candidate'); return { items: await q(`select id,title,to_char(due,'YYYY-MM-DD') due,done,(not done and due<current_date) late from ext_obj where user_id=$1 order by done,due nulls last,id desc`, [me.id]) }; }
  if (a === 'xObjSave') { need('candidate'); if (!str(b.title, 200)) throw E(400, 'Titre obligatoire'); await q(`insert into ext_obj(user_id,title,due) values($1,$2,$3)`, [me.id, str(b.title, 200), /^\d{4}-\d\d-\d\d$/.test(b.due || '') ? b.due : null]); return { ok: 1 }; }
  if (a === 'xObjDone') { need('candidate'); await q(`update ext_obj set done=not done where id=$1 and user_id=$2`, [id, me.id]); return { ok: 1 }; }
  if (a === 'xObjDel') { need('candidate'); await q(`delete from ext_obj where id=$1 and user_id=$2`, [id, me.id]); return { ok: 1 }; }
  if (a === 'xPostSave') {
    need('super'); const ok = ['recrutement', 'information', 'bourse', 'document', 'autre'], k = ok.includes(b.kind) ? b.kind : 'information', t = str(b.title, 160), img = String(b.image || ''), lk = str(b.link, 500), aud = (Array.isArray(b.aud) ? b.aud : []).filter(x => ['candidate', 'org', 'company'].includes(x));
    if (!t) throw E(400, 'Titre obligatoire.'); if (img && (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 300000)) throw E(400, 'Image invalide ou trop lourde.'); if (lk && !/^https?:\/\//i.test(lk)) throw E(400, 'Le lien doit commencer par http:// ou https://');
    const au = aud.length ? aud : ['candidate', 'org', 'company']; await q(`insert into ext_posts(author_id,kind,title,body,link,image,aud) values($1,$2,$3,$4,$5,$6,$7)`, [me.id, k, t, str(b.body, 3000), lk || null, img || null, au]);
    const txt = 'Nouvelle publication : ' + t; await q(`insert into notifications(user_id,text) select id,$1 from users where status='active' and acct=any($2)`, [txt, au]);
    const ids = await q(`select id from users where status='active' and acct=any($1) limit 300`, [au]); await Promise.all(ids.map(u => exports.push(q, u.id, txt).catch(() => { }))); return { ok: 1 };
  }
  if (a === 'xPostDel') { need('super'); await q(`delete from ext_posts where id=$1`, [id]); return { ok: 1 }; }
  if (a === 'xPosts') {
    const off = Math.max(0, parseInt(b.off, 10) || 0), ac = R === 'org' ? (co ? 'company' : 'org') : R;
    if (!(ad || ['candidate', 'org'].includes(R))) return { items: [], sa: null };
    const rows = await q(`select p.id,p.kind,p.title,p.body,p.link,p.image,p.aud,to_char(p.created_at,'YYYY-MM-DD HH24:MI') at from ext_posts p where ($1 or $2=any(p.aud)) order by p.id desc limit 11 offset $3`, [R === 'super', ac, off]);
    return { items: rows.slice(0, 10), more: rows.length > 10, sa: ((await q(`select id from users where role='super' order by id limit 1`))[0] || {}).id };
  }
  if (a === 'xPayList') { need('super'); return { items: await exports.payList(q) }; }
  if (a === 'xPayAdd') { need('super'); if (!str(b.method, 60) || !str(b.number, 100)) throw E(400, 'Moyen et numéro/identifiant obligatoires.'); await q(`insert into ext_pay(method,number,holder) values($1,$2,$3)`, [str(b.method, 60), str(b.number, 100), str(b.holder, 100)]); return { ok: 1 }; }
  if (a === 'xPayDel') { need('super'); await q(`delete from ext_pay where id=$1`, [id]); return { ok: 1 }; }
  if (a === 'xPurge') {
    need('super');
    const sc = String(b.scope || ''), T = { messages: ['messages', 'ext_voice'], notifications: ['notifications'], geo: ['ext_geo'], journal: ['audit', 'ext_log'] };
    const list = sc === 'all' ? [].concat(T.messages, T.notifications, T.geo, T.journal) : T[sc];
    if (!list) throw E(400, 'Choix invalide.');
    let n = 0; for (const t of list) { const r = await q(`with d as (delete from ${t} returning 1) select count(*)::int c from d`); n += (r[0] || {}).c || 0; }
    return { ok: true, deleted: n };
  }
  if (a === 'xDirectory') { const t = str(b.text, 60).toLowerCase(); if (t.trim().length < 2) return { items: [] }; return { items: await q(`select id,name,org_name,role,coalesce(acct,role) acct,country from users where status='active' and id<>$1 and ($2='' or lower(name||' '||coalesce(org_name,'')) like $3) order by lower(name) limit 30`, [me.id, t, '%' + t + '%']) }; }
  if (a === 'xAvatars') { const ids = (Array.isArray(b.ids) ? b.ids : []).map(x => parseInt(x, 10)).filter(x => x > 0).slice(0, 60); const m = {}; if (ids.length) for (const r of await q(`select user_id,data from ext_photos where user_id=any($1)`, [ids])) m[r.user_id] = r.data; return { map: m }; }
  if (a === 'xPhotoSet') { const d = String(b.data || ''); if (!/^data:image\/(jpeg|png|webp);base64,/.test(d) || d.length > 150000) throw E(400, 'Photo invalide ou trop lourde.'); await q(`insert into ext_photos(user_id,data) values($1,$2) on conflict(user_id) do update set data=$2,at=now()`, [me.id, d]); return { ok: 1 }; }
  if (a === 'xPhotoDel') { await q(`delete from ext_photos where user_id=$1`, [me.id]); return { ok: 1 }; }
  if (a === 'xVoiceSend') {
    const to = parseInt(b.to, 10), d = String(b.data || ''), dur = Math.min(90, Math.max(1, parseInt(b.dur, 10) || 1)); if (!/^data:audio\/(webm|ogg|mp4|mpeg|aac|x-m4a|wav)(;[^,]*)?;base64,/.test(d) || d.length > 700000) throw E(400, 'Message vocal invalide ou trop long.');
    const o = (await q(`select id from users where id=$1 and status='active' and id<>$2`, [to, me.id]))[0]; if (!o) throw E(404, 'Destinataire introuvable.');
    const v = (await q(`insert into ext_voice(from_id,to_id,data,dur) values($1,$2,$3,$4) returning id`, [me.id, to, d, dur]))[0].id; await q(`insert into messages(from_id,to_id,body) values($1,$2,$3)`, [me.id, to, '[[voice:' + v + ':' + dur + ']]']);
    try { await exports.push(q, to, me.name + ' vous a envoyé un message vocal.'); } catch (e) { } return { ok: 1 };
  }
  if (a === 'xVoice') { const r = (await q(`select data from ext_voice where id=$1 and (from_id=$2 or to_id=$2 or $3)`, [id, me.id, R === 'super']))[0]; if (!r) throw E(404, 'Message vocal introuvable.'); return { data: r.data }; }
  if (a === 'xUnread') return { n: (await q(`select count(*)::int n from messages where to_id=$1 and not read`, [me.id]))[0].n };
  if (a === 'xFlags') { need('super'); const f = await q(`select k,v from ext_flags`); return { flags: Object.fromEntries(['admin', 'trainer', 'evaluator'].map(k => [k, !!(f.find(x => x.k === k) || {}).v])) }; }
  if (a === 'xRoleFlag') { need('super'); if (!['admin', 'trainer', 'evaluator'].includes(b.role)) throw E(400, 'Rôle inconnu'); await q(`insert into ext_flags(k,v) values($1,$2) on conflict(k) do update set v=$2`, [b.role, !!b.on]); return { ok: 1 }; }
  if (a === 'xGeoPing') { if (R === 'super') return { ok: 1 }; const last = (await q(`select at from ext_geo where user_id=$1 order by id desc limit 1`, [me.id]))[0]; if (!last || Date.now() - new Date(last.at) > 240000) await exports.geo(q, me.id, b, 'ping'); return { ok: 1 }; }
  if (a === 'xGeoUsers') { need('super'); return { items: await q(`select distinct on (g.user_id) g.user_id id,u.name,coalesce(u.acct,u.role) acct,u.country,g.lat,g.lng,g.kind,to_char(g.at,'YYYY-MM-DD HH24:MI') at,(select count(*)::int from ext_geo z where z.user_id=g.user_id) n from ext_geo g join users u on u.id=g.user_id order by g.user_id,g.id desc`) }; }
  if (a === 'xGeoHist') { need('super'); await h.audit('Consultation de géolocalisation', 'utilisateur ' + id); return { items: await q(`select lat,lng,kind,to_char(at,'YYYY-MM-DD HH24:MI') at from ext_geo where user_id=$1 order by id desc limit 200`, [id]) }; }
  if (a === 'xUsers') { need('super'); const t = '%' + str(b.text, 60).toLowerCase() + '%'; return { items: await q(`select u.id,u.name,u.phone,u.role,coalesce(u.acct,u.role) acct,u.status,u.country,(select count(*)::int from ext_geo g where g.user_id=u.id) geos from users u where lower(u.name||' '||coalesce(u.phone,'')||' '||u.email) like $1 order by u.id desc limit 200`, [t]) }; }
  if (a === 'xUserOp') {
    need('super'); const u = (await q(`select id,name,phone,role,coalesce(acct,role) acct from users where id=$1`, [id]))[0]; if (!u || u.role === 'super') throw E(404, 'Utilisateur introuvable');
    if (b.op === 'activate' || b.op === 'suspend') await q(`update users set status=$2 where id=$1`, [id, b.op === 'activate' ? 'active' : 'suspended']);
    else if (b.op === 'delete' || b.op === 'reset') { try { await q(`delete from users where id=$1`, [id]); } catch (e) { throw E(409, 'Suppression impossible : des données sont encore liées à ce compte. Suspendez-le plutôt.'); } if (b.op === 'reset' && u.phone) { await q(`delete from account_requests where phone=$1 and role=$2`, [u.phone, u.acct]); await q(`delete from login_fail where ident=$1`, [u.phone]); } }
    else throw E(400, 'Opération inconnue');
    await h.audit('Compte ' + b.op, u.name + ' (' + (u.phone || '') + ' · ' + u.acct + ')'); return { ok: 1 };
  }
  if (a === 'xPushKey') return { key: process.env.VAPID_PUBLIC_KEY || null };
  if (a === 'xPushSub') { const k = b.keys || {}; if (!b.endpoint || !k.p256dh || !k.auth) throw E(400, 'Abonnement invalide'); await q(`insert into ext_push(user_id,endpoint,p256dh,auth) values($1,$2,$3,$4) on conflict(endpoint) do update set user_id=$1,p256dh=$3,auth=$4`, [me.id, str(b.endpoint, 600), k.p256dh, k.auth]); return { ok: 1 }; }
  if (a === 'xPushOff') { await q(`delete from ext_push where user_id=$1`, [me.id]); return { ok: 1 }; }
  if (a === 'xCharts2') {
    const S = (t, k, r) => ({ t, k, l: r.map(x => String(x.l)), v: r.map(x => +x.n) }), day = (tb, col, w = 'true', p = []) => q(`select to_char(d,'DD/MM') l,count(x.*)::int n from generate_series(current_date-6,current_date,'1 day') d left join ${tb} x on x.${col}::date=d::date and ${w} group by d order by d`, p);
    if (ad) return { series: [S('Comptes par type', 'donut', await q(`select coalesce(acct,role) l,count(*)::int n from users group by 1 order by 2 desc`)), S('Statut des comptes', 'donut', await q(`select status l,count(*)::int n from users group by 1`)), S('Utilisateurs par pays', 'hist', await q(`select coalesce(nullif(country,''),'—') l,count(*)::int n from users group by 1 order by 2 desc limit 8`)), S('Connexions par jour (7 j)', 'line', await day('ext_geo', 'at', `x.kind='login'`)), S('Messages par jour (7 j)', 'line', await day('messages', 'created_at'))] };
    if (R === 'org') return { series: [S('Candidatures par annonce', 'hist', await q(`select left(p.title,12) l,count(a.id)::int n from opportunities p left join applications a on a.opp_id=p.id where p.org_id=$1 group by p.id,p.title order by n desc limit 8`, [me.id])), S('Annonces par type', 'donut', await q(`select type l,count(*)::int n from opportunities where org_id=$1 group by 1`, [me.id])), S('Entretiens par statut', 'donut', await q(`select status l,count(*)::int n from ext_interviews where company_id=$1 group by 1`, [me.id])), S('Performance moyenne par période', 'line', await q(`select r.period l,round(avg(r.score))::int n from ext_reviews r join ext_hires h on h.id=r.hire_id where h.company_id=$1 and r.period is not null group by r.period order by min(r.id)`, [me.id]))] };
    if (R === 'candidate') return { series: [S('Mes compétences par niveau', 'hist', await q(`select 'Niv. '||level l,count(*)::int n from skills where user_id=$1 group by level order by level`, [me.id])), S('Mes candidatures par étape', 'donut', await q(`select stage l,count(*)::int n from applications where user_id=$1 group by 1`, [me.id])), S('Progression de mes formations (%)', 'hist', await q(`select left(c.title,10) l,e.progress n from ext_enroll e join ext_courses c on c.id=e.course_id where e.user_id=$1 limit 8`, [me.id])), S('Mes scores aux tests (%)', 'line', (await q(`select to_char(created_at,'DD/MM') l,score n from ext_results where user_id=$1 order by id desc limit 10`, [me.id])).reverse()), S('Mes objectifs', 'donut', await q(`select case when done then 'Terminés' when due<current_date then 'En retard' else 'En cours' end l,count(*)::int n from ext_obj where user_id=$1 group by 1`, [me.id]))] };
    if (R === 'trainer') return { series: [S('Apprenants par formation', 'hist', await q(`select left(c.title,10) l,count(e.user_id)::int n from ext_courses c left join ext_enroll e on e.course_id=c.id where c.trainer_id=$1 group by c.id,c.title order by n desc limit 8`, [me.id])), S('Progression moyenne (%)', 'hist', await q(`select left(c.title,10) l,round(avg(e.progress))::int n from ext_courses c join ext_enroll e on e.course_id=c.id where c.trainer_id=$1 group by c.id,c.title order by n desc limit 8`, [me.id]))] };
    return { series: [S('Tests par type', 'donut', await q(`select kind l,count(*)::int n from ext_tests where owner_id=$1 group by 1`, [me.id])), S('Score moyen par test (%)', 'hist', await q(`select left(t.title,10) l,round(avg(r.score))::int n from ext_tests t join ext_results r on r.test_id=t.id where t.owner_id=$1 group by t.id,t.title order by n desc limit 8`, [me.id])), S('Passages par jour (7 j)', 'line', await day('ext_results', 'created_at', `x.test_id in (select id from ext_tests where owner_id=$1)`, [me.id]))] };
  }
  throw E(400, 'Action inconnue');
};

exports.canTalk = async () => true;
exports.contacts = async (q, me) => {
  const f = 'id,name,role,org_name';
  if (me.role === 'admin') return q(`select ${f} from users where role<>'super' and status='active' and id<>$1 order by lower(name) limit 300`, [me.id]);
  if (me.role === 'trainer') return q(`select distinct u.id,u.name,u.role,u.org_name from ext_enroll e join ext_courses k on k.id=e.course_id join users u on u.id=e.user_id where k.trainer_id=$1 limit 300`, [me.id]);
  if (me.role === 'evaluator') return q(`select distinct u.id,u.name,u.role,u.org_name from ext_results x join ext_tests k on k.id=x.test_id join users u on u.id=x.user_id where k.owner_id=$1 limit 300`, [me.id]);
  if (me.role === 'candidate') return q(`select distinct u.id,u.name,u.role,u.org_name from users u where u.role='admin' or u.id in (select k.trainer_id from ext_enroll e join ext_courses k on k.id=e.course_id where e.user_id=$1) or u.id in (select k.owner_id from ext_results x join ext_tests k on k.id=x.test_id where x.user_id=$1 and k.owner_id in (select id from users where role='evaluator')) limit 100`, [me.id]);
  return [];
};
const W = /^(xPostSave|xPostDel|xPayAdd|xPayDel|xRoleFlag|xUserOp|xPushSub|xTestSave|xTestTake|xCourseSave|xEnroll|xProgress|xStage|xInterview|xIvScore|xReview|xNetSave|xNetDel|xNetContact|xAdminCreate|xNote|xIssue|xObjSave|xObjDone|xObjDel|xBackup)$/, PAGED = ['xTests', 'xCourses', 'xNet', 'xResults', 'xLog'];
exports.route = async (a, b, me, h) => {
  if (!/^x[A-Z]/.test(a)) return;
  if (W.test(a)) await h.q(`insert into ext_log(actor_id,actor,role,action,detail) values($1,$2,$3,$4,$5)`, [me.id, me.name, me.role, a, h.str(JSON.stringify({ id: b.id, title: b.title, stage: b.stage }), 300)]);
  const r = await route0(a, b, me, h);
  if (r && PAGED.includes(a) && Array.isArray(r.items)) { const o = Math.max(0, parseInt(b.off, 10) || 0); return { ...r, items: r.items.slice(o, o + 25), more: r.items.length > o + 25 }; }
  return r;
};

exports.flag = async (q, role) => !!((await q(`select v from ext_flags where k=$1`, [role]))[0] || {}).v;
exports.rolesPublic = async q => { const f = await q(`select k,v from ext_flags`); return { flags: Object.fromEntries(['admin', 'trainer', 'evaluator'].map(k => [k, !!(f.find(x => x.k === k) || {}).v])) }; };
exports.geo = (q, uid, g, kind) => { const lat = +g.lat, lng = +g.lng; if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new Error('Position invalide'); return q(`insert into ext_geo(user_id,lat,lng,acc,kind) values($1,$2,$3,$4,$5)`, [uid, lat, lng, isFinite(+g.acc) ? +g.acc : null, kind]); };
exports.push = async (q, uid, text) => {
  const pk = process.env.VAPID_PUBLIC_KEY, sk = process.env.VAPID_PRIVATE_KEY; if (!pk || !sk) return; let wp; try { wp = require('web-push'); } catch (e) { return; }
  wp.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:contact@delta-opportunities.app', pk, sk);
  const subs = await q(`select endpoint,p256dh,auth from ext_push where user_id=$1`, [uid]), body = JSON.stringify({ title: 'DELTA OPPORTUNITIES', body: String(text).slice(0, 140), url: '/' });
  await Promise.all(subs.map(x => wp.sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, body, { TTL: 86400 }).catch(async e => { if (e.statusCode === 404 || e.statusCode === 410) await q(`delete from ext_push where endpoint=$1`, [x.endpoint]); })));
};

exports.payList = q => q(`select id,method,number,holder from ext_pay order by id`);

let RC = null;
const FB = { USD: 1, EUR: .92, GBP: .79, CAD: 1.36, CHF: .88, CNY: 7.2, AED: 3.6725, NGN: 1550, GHS: 15, KES: 129, ETB: 120, TZS: 2600, RWF: 1400, ZAR: 18.5, MAD: 10, DZD: 135, TND: 3.1, EGP: 49, CDF: 2800, GNF: 8600 };
exports.rates = async () => {
  if (RC && Date.now() < RC.exp) return RC.v; let v = null;
  try { const c = new AbortController(), tm = setTimeout(() => c.abort(), 4000), r = await fetch('https://open.er-api.com/v6/latest/XAF', { signal: c.signal }); clearTimeout(tm); const j = await r.json(); if (j && j.result === 'success' && j.rates) v = { base: 'XAF', rates: j.rates, at: String(j.time_last_update_utc || ''), live: true }; } catch (e) { }
  if (!v) { const rt = { XAF: 1, XOF: 1 }; for (const k in FB) rt[k] = +(FB[k] / 565).toFixed(8); v = { base: 'XAF', rates: rt, at: '', live: false }; }
  RC = { v, exp: Date.now() + (v.live ? 216e5 : 6e5) }; return v;
};
