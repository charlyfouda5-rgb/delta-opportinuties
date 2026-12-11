/* DELTA OPPORTUNITIES — API unique (Vercel + Neon). Les tables et le super administrateur sont créés automatiquement au premier appel. */
const { neon } = require('@neondatabase/serverless');
const crypto = require('crypto');
const EXT = require('./ext');
const sql = neon(process.env.DATABASE_URL || '');
const q = (t, p = []) => sql.query(t, p);
const E = (code, msg) => Object.assign(new Error(msg), { code });
const TYPES = ['emploi','stage','bourse','formation','concours','entrepreneuriat','financement','appel_projets','appel_offres','recherche','volontariat','freelance','mentorat','echange'];
const MODES = ['presentiel','distance','teletravail','hybride'];
const OC = "o.id,o.org_id,o.type,o.title,o.description,o.country,o.city,o.domain,o.mode,o.level,o.skills,o.conditions,to_char(o.deadline,'YYYY-MM-DD') deadline,o.link,o.pay,o.docs,o.status,o.created_at,u.org_name,u.verified";
const hash = pw => { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(pw, s, 64).toString('hex'); };
const same = (pw, h) => { const [s, k] = String(h).split(':'); const x = crypto.scryptSync(pw, s, 64); const y = Buffer.from(k || '', 'hex'); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const secret = () => { const s = process.env.SESSION_SECRET || ''; if (s.length < 32) throw E(500, 'SESSION_SECRET (32 caractères minimum) manquant'); return s; };
const sign = p => { const b = Buffer.from(JSON.stringify(p)).toString('base64url'); return b + '.' + crypto.createHmac('sha256', secret()).update(b).digest('base64url'); };
function verify(t) {
  if (!t || t.indexOf('.') < 0) return null; const [b, s] = t.split('.'); const x = crypto.createHmac('sha256', secret()).update(b).digest('base64url');
  if (s.length !== x.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(x))) return null;
  try { const p = JSON.parse(Buffer.from(b, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch (e) { return null; }
}
let ready;
async function init() {
  await q(`create table if not exists users(id serial primary key,email text unique not null,name text not null,role text not null check(role in('super','org','candidate')),pw text not null,status text not null default 'active',org_name text,country text,verified boolean not null default false,created_at timestamptz default now())`);
  await q(`alter table users add column if not exists phone text`);
  await q(`alter table users add column if not exists last_seen timestamptz`);
  await q(`create table if not exists account_requests(id bigserial primary key,name text not null,phone text not null,role text not null check(role in('org','candidate')),pw_hash text not null,payment_method text not null check(payment_method in('Orange Money','MTN Mobile Money')),payment_phone text not null,selfie_data text not null,payment_amount int not null default 500,payment_status text not null default 'declared',status text not null default 'pending' check(status in('pending','accepted','rejected')),decision_message text,created_at timestamptz not null default now(),decided_at timestamptz)`);
  await q(`alter table account_requests add column if not exists country text`);
  await q(`create table if not exists opportunities(id serial primary key,org_id int not null references users(id) on delete cascade,type text not null,title text not null,description text not null,country text,city text,domain text,mode text,level text,skills jsonb not null default '[]',conditions text,deadline date,link text,pay text,docs text,status text not null default 'published',created_at timestamptz default now())`);
  await q(`create table if not exists skills(user_id int references users(id) on delete cascade,name text not null,level int not null check(level between 1 and 4),primary key(user_id,name))`);
  await q(`create table if not exists profiles(user_id int primary key references users(id) on delete cascade,doc jsonb not null default '{}')`);
  await q(`create table if not exists favorites(user_id int references users(id) on delete cascade,opp_id int references opportunities(id) on delete cascade,primary key(user_id,opp_id))`);
  await q(`create table if not exists goals(user_id int references users(id) on delete cascade,opp_id int references opportunities(id) on delete cascade,primary key(user_id,opp_id))`);
  await q(`create table if not exists applications(id serial primary key,user_id int not null references users(id) on delete cascade,opp_id int not null references opportunities(id) on delete cascade,status text not null default 'envoyee',note text,created_at timestamptz default now(),unique(user_id,opp_id))`);
  await q(`create table if not exists notifications(id serial primary key,user_id int not null references users(id) on delete cascade,text text not null,read boolean not null default false,created_at timestamptz default now())`);
  await q(`create table if not exists modules(id serial primary key,skill text not null,level int not null default 1,kind text not null default 'cours',title text not null,body text not null,url text,sol text,created_at timestamptz default now())`);
  await q(`create table if not exists questions(id serial primary key,skill text not null,level int not null default 1,q text not null,choices jsonb not null,answer int not null)`);
  await q(`create table if not exists progress(user_id int references users(id) on delete cascade,module_id int references modules(id) on delete cascade,primary key(user_id,module_id))`);
  await q(`create table if not exists assessments(id serial primary key,user_id int not null references users(id) on delete cascade,skill text not null,score int not null,level int not null,correct int not null,total int not null,created_at timestamptz default now())`);
  await q(`create table if not exists certificates(id serial primary key,user_id int not null references users(id) on delete cascade,skill text not null,score int not null,level int not null,code text unique not null,issued_at timestamptz default now())`);
  for (const t of ['users', 'opportunities', 'modules', 'questions']) await q(`alter table ${t} add column if not exists demo boolean not null default false`);
  await q(`create index if not exists opp_idx on opportunities(status,type,country)`);
  await q(`alter table users add column if not exists expires_at timestamptz`);
  await q(`alter table users add column if not exists must_change boolean not null default false`);
  await q(`create table if not exists settings(k text primary key,v text not null)`);
  await q(`create table if not exists login_fail(ident text primary key,n int not null default 0,until timestamptz)`);
  await q(`create table if not exists audit(id bigserial primary key,actor_id int,actor text,action text not null,detail text,at timestamptz not null default now())`);
  await q(`create table if not exists messages(id bigserial primary key,from_id int not null references users(id) on delete cascade,to_id int not null references users(id) on delete cascade,body text not null,read boolean not null default false,created_at timestamptz not null default now())`);
  await q(`create index if not exists msg_to_idx on messages(to_id,read)`);
  await q(`create index if not exists msg_pair_idx on messages(from_id,to_id)`);
  await q(`create table if not exists reports(id bigserial primary key,opp_id int not null references opportunities(id) on delete cascade,user_id int not null references users(id) on delete cascade,reason text not null,status text not null default 'open',created_at timestamptz not null default now())`);
  await q(`create unique index if not exists reports_one_open on reports(opp_id,user_id) where status='open'`);
  await q(`create table if not exists opp_views(opp_id int not null references opportunities(id) on delete cascade,user_id int not null references users(id) on delete cascade,primary key(opp_id,user_id))`);
  await q(`create table if not exists alerts(id serial primary key,user_id int not null references users(id) on delete cascade,kw text,type text,country text,created_at timestamptz not null default now())`);
  await q(`create table if not exists documents(id serial primary key,user_id int not null references users(id) on delete cascade,name text not null,mime text not null,size int not null,data text not null,created_at timestamptz not null default now())`);
  await q(`create table if not exists application_docs(app_id int not null references applications(id) on delete cascade,doc_id int not null references documents(id) on delete cascade,primary key(app_id,doc_id))`);
  await q(`create table if not exists pw_requests(id bigserial primary key,user_id int not null references users(id) on delete cascade,status text not null default 'pending',created_at timestamptz not null default now())`);
  const em = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase(), pw = process.env.SUPER_ADMIN_PASSWORD || '';
  if (!em || pw.length < 8) throw E(500, 'Définissez SUPER_ADMIN_EMAIL et SUPER_ADMIN_PASSWORD (8 caractères min.) dans Vercel');
  await q(`insert into users(email,name,role,pw,verified) values($1,'Super administrateur','super',$2,true) on conflict(email) do nothing`, [em, hash(pw)]);
  await EXT.init(q);
}

const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const pub = u => ({ id: u.id, email: u.email, phone: u.phone || null, name: u.name, role: u.role, kind: u.kind || null, status: u.status, org_name: u.org_name, country: u.country, verified: u.verified, must_change: !!u.must_change, expires_at: u.expires_at || null, expired: !!(u.role !== 'super' && u.expires_at && new Date(u.expires_at) < new Date()) });
const note = async (uid, t) => { await q(`insert into notifications(user_id,text) values($1,$2)`, [uid, t]); try { await EXT.push(q, uid, t); } catch (e) { } };
const noteSupers = async t => { for (const s of await q(`select id from users where role='super'`)) await note(s.id, t); };
const getSet = async () => { const o = Object.fromEntries((await q(`select k,v from settings`)).map(x => [x.k, x.v])); return { orange: o.orange != null ? o.orange : (process.env.ORANGE_MONEY_RECEIVER || ''), mtn: o.mtn != null ? o.mtn : (process.env.MTN_MONEY_RECEIVER || ''), validity: o.validity != null ? parseInt(o.validity, 10) : 12 }; };
const tempPw = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; return Array.from(crypto.randomBytes(10), x => A[x % A.length]).join(''); };
const DOCT = { 'application/pdf': 1, 'image/png': 1, 'image/jpeg': 1, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 1 };
const normIdent = v => { const r = str(v, 200).toLowerCase(); return r.includes('@') ? r : r.replace(/[\s().-]/g, ''); };

const payMethods = async () => { const s = await getSet(); return [{ method: 'Orange Money', number: s.orange }, { method: 'MTN Mobile Money', number: s.mtn }].filter(x => x.number).concat(await EXT.payList(q)); };

async function route(a, b, me) {
  if (a === 'ping') return { ok: true };
  if (a === 'xRates') return EXT.rates();
  if (a === 'xPayMethods') return { items: await payMethods() };
  if (a === 'xRolesPublic') return EXT.rolesPublic(q);
  if (a === 'paymentInfo') { const s = await getSet(); return { amount: 500, orangeNumber: s.orange, mtnNumber: s.mtn }; }
  if (a === 'pwForgot') {
    const ident = normIdent(b.ident), u = (await q(`select id,name from users where (lower(email)=$1 or phone=$1) and role<>'super' limit 1`, [ident]))[0];
    if (u && !(await q(`select 1 from pw_requests where user_id=$1 and status='pending'`, [u.id])).length) { await q(`insert into pw_requests(user_id) values($1)`, [u.id]); await noteSupers('Mot de passe oublié : ' + u.name + ' demande une réinitialisation.'); }
    return { ok: true, message: 'Si ce compte existe, le super administrateur a été prévenu. Il vous communiquera un mot de passe temporaire.' };
  }
  if (a === 'requestStatus') { const phone = str(b.phone, 32).replace(/[\s().-]/g, ''); const r = (await q(`select status,decision_message,pw_hash from account_requests where phone=$1 order by created_at desc limit 1`, [phone]))[0]; if (!r || !b.password || !same(String(b.password), r.pw_hash)) throw E(404, 'Demande introuvable : vérifiez le numéro et le mot de passe.'); return { status: r.status, message: r.decision_message || '' }; }
  if (a === 'register') {
    const role = ['org', 'company', 'trainer', 'evaluator'].includes(b.role) ? b.role : 'candidate', name = str(b.name, 120), phone = str(b.phone, 32).replace(/[\s().-]/g, ''), method = b.paymentMethod === 'MTN Mobile Money' ? 'MTN Mobile Money' : 'Orange Money';
    const photo = String(b.selfie || '');
    if (!name) throw E(400, 'Nom complet obligatoire.');
    if (String(b.password || '').length < 8) throw E(400, 'Mot de passe : 8 caractères minimum.');
    if (b.password !== b.passwordConfirm) throw E(400, 'La confirmation du mot de passe ne correspond pas.');
    if (!/^\+?[0-9]{8,15}$/.test(phone)) throw E(400, 'Numéro Mobile Money invalide.');
    if (!['Orange Money','MTN Mobile Money'].includes(method)) throw E(400, 'Choisissez Orange Money ou MTN Mobile Money.');
    if (!/^data:image\/(jpeg|jpg|png);base64,/.test(photo) || photo.length > 300000) throw E(400, 'Selfie obligatoire (photo JPEG/PNG de taille raisonnable).');
    if (['trainer', 'evaluator'].includes(role) && !(await EXT.flag(q, role))) throw E(403, 'Ce type de compte n’est pas encore ouvert par le super administrateur.');
    if ((await q(`select 1 from users where phone=$1 and acct=$2 limit 1`, [phone, role])).length) { await noteSupers('Doublon signalé : ' + name + ' (' + phone + ') tente de créer un second compte « ' + role + ' » avec le même numéro.'); throw E(409, 'Ce numéro possède déjà un compte de ce type. Le super administrateur a été prévenu. Vous pouvez avoir un compte d’un autre type avec le même numéro.'); }
    const pending = await q(`select id from account_requests where phone=$1 and role=$2 and status='pending' limit 1`, [phone, role]);
    if (pending.length) throw E(409, 'Une demande de ce type est déjà en attente pour ce numéro.');
    await q(`insert into account_requests(name,phone,role,pw_hash,payment_method,payment_phone,selfie_data,payment_amount,payment_status,status,country) values($1,$2,$3,$4,$5,$6,$7,500,'declared','pending',$8)`, [name, phone, role, hash(b.password), method, phone, photo, str(b.country, 80) || null]);
    const sa = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
    if (sa) { const adm = await q(`select id from users where email=$1`, [sa]); if (adm[0]) await q(`insert into notifications(user_id,text) values($1,$2)`, [adm[0].id, 'Nouvelle demande de création de compte de ' + name + ' (' + phone + '). Paiement de 500 FCFA à vérifier.']); }
    return { ok: true, message: 'Votre demande est soumise au traitement du super administrateur. Veuillez vous connecter ultérieurement.' };
  }
  if (a === 'approvalAck') {
    const ident = normIdent(b.phone || b.email), r = await q(`select * from users where (lower(email)=$1 or phone=$1) and ($2='' or acct=$2) order by id`, [ident, ['admin', 'org', 'company', 'candidate', 'trainer', 'evaluator'].includes(b.role) ? b.role : '']), u = r.find(x => same(String(b.password || ''), x.pw));
    if (!u || !u.phone) throw E(401, 'Identifiants incorrects.');
    await q(`update account_requests set ack=true where phone=$1 and role=$2 and status='accepted'`, [u.phone, u.acct]);
    const ap = (await q(`select payment_amount amount from account_requests where phone=$1 and role=$2 and status='accepted' order by id desc limit 1`, [u.phone, u.acct]))[0] || {};
    return { ok: true, name: u.name, acct: u.acct, status: u.status, amount: ap.amount, months: u.expires_at ? Math.max(1, Math.round((new Date(u.expires_at) - Date.now()) / 2592e6)) : null };
  }
  if (a === 'login') {
    const ident = normIdent(b.email || b.phone);
    const lk = (await q(`select n,until from login_fail where ident=$1`, [ident]))[0];
    if (lk && lk.until) { const ms = new Date(lk.until) - Date.now(); if (ms > 0) throw E(429, 'Trop de tentatives échouées. Réessayez dans ' + Math.ceil(ms / 60000) + ' minute(s) ou demandez au super administrateur de débloquer votre compte.'); await q(`delete from login_fail where ident=$1`, [ident]); }
    const r = await q(`select * from users where (lower(email)=$1 or phone=$1) and ($2='' or acct=$2) order by id`, [ident, ['super', 'admin', 'org', 'company', 'candidate', 'trainer', 'evaluator'].includes(b.role) ? b.role : '']); const u = r.find(x => same(String(b.password || ''), x.pw)) || r[0];
    if (!u || !same(String(b.password || ''), u.pw)) {
      const rr = await q(`select status,decision_message,pw_hash from account_requests where phone=$1 order by created_at desc limit 1`, [ident]);
      if (rr[0] && b.password && same(String(b.password), rr[0].pw_hash)) {
        const m = rr[0].status === 'pending' ? 'Votre demande est soumise au traitement du super administrateur. Veuillez vous connecter ultérieurement.' : rr[0].status === 'rejected' ? 'Votre demande a été refusée. Vous pouvez recommencer la procédure de création de compte.' : 'Demande introuvable.';
        throw E(403, m + (rr[0].decision_message ? ' Motif : ' + rr[0].decision_message : ''));
      }
      await q(`insert into login_fail(ident,n) values($1,1) on conflict(ident) do update set n=login_fail.n+1,until=case when login_fail.n+1>=5 then now()+interval '15 minutes' else null end`, [ident]);
      throw E(401, 'Identifiants incorrects.');
    }
    if (u.status === 'pending') throw E(403, 'Votre compte est en attente de validation par le super administrateur.');
    if (u.status === 'suspended') throw E(403, 'Compte suspendu.');
    if (u.phone) { const ap = (await q(`select payment_amount amount from account_requests where phone=$1 and role=$2 and status='accepted' and not ack order by id desc limit 1`, [u.phone, u.acct]))[0]; if (ap) return { approval: { amount: ap.amount, name: u.name, country: u.country, methods: await payMethods() } }; }
    if (u.role !== 'super') { const g = b.geo; if (!g || !isFinite(+g.lat) || !isFinite(+g.lng)) throw E(403, 'GEO_REQUIRED'); await EXT.geo(q, u.id, g, 'login'); }
    if (b.newEmail && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.newEmail)) && String(u.email).endsWith('@phone.delta.invalid')) { try { await q(`update users set email=$2 where id=$1`, [u.id, String(b.newEmail).toLowerCase().slice(0, 150)]); u.email = String(b.newEmail).toLowerCase(); } catch (e) { throw E(409, 'Cette adresse e-mail est déjà utilisée.'); } }
    await q(`delete from login_fail where ident=$1`, [ident]);
    if (u.role === 'super') await q(`insert into audit(actor_id,actor,action) values($1,$2,'Connexion')`, [u.id, u.name]);
    return { token: sign({ id: u.id, exp: Date.now() + 7 * 864e5 }), user: pub(u) };
  }
  if (a === 'certVerify') { const r = await q(`select c.skill,c.score,c.level,to_char(c.issued_at,'YYYY-MM-DD') issued,u.name from certificates c join users u on u.id=c.user_id where c.code=$1`, [str(b.code, 20).toUpperCase()]); if (!r[0]) throw E(404, 'Aucune attestation avec ce code'); return { cert: r[0] }; }
  if (!me) throw E(401, 'Connexion requise');
  const need = (...roles) => { if (roles.indexOf(me.role) < 0) throw E(403, 'Action non autorisée'); };
  const oid = () => parseInt(b.id, 10);
  const audit = (act, detail) => q(`insert into audit(actor_id,actor,action,detail) values($1,$2,$3,$4)`, [me.id, me.name, act, str(detail, 500)]);
  if (me.role !== 'super' && me.expires_at && new Date(me.expires_at) < new Date() && ['me', 'notifs', 'notifRead', 'contacts', 'convList', 'convGet', 'msgSend', 'changePw'].indexOf(a) < 0) throw E(403, 'Votre compte a expiré. Écrivez au super administrateur pour le renouveler.');
  if (me.role === 'admin' && (/^(users|pendingCount|accountRequests|adminOpps|oppStatus|reports|auditList|account[A-Z]\w*|user[A-Z]\w*|report[A-Z]\w*|opp[A-Z]\w*)$/.test(a))) me = Object.assign({}, me, { role: 'super' });
  if (a === 'me') return { user: pub(me) };
  { const X = await EXT.route(a, b, me, { q, str, E, note, audit }); if (X !== undefined) return X; }

  if (a === 'list') {
    const w = ["o.status='published'", "(o.deadline is null or o.deadline>=current_date)"], p = [];
    const add = (c, v) => { p.push(v); w.push(c.replace('?', '$' + p.length)); };
    if (TYPES.indexOf(b.type) >= 0) add('o.type=?', b.type);
    if (MODES.indexOf(b.mode) >= 0) add('o.mode=?', b.mode);
    if (str(b.country, 80)) add('lower(o.country)=lower(?)', str(b.country, 80));
    if (str(b.city, 80)) add('lower(o.city)=lower(?)', str(b.city, 80));
    if (str(b.domain, 80)) add("o.domain ilike ?", '%' + str(b.domain, 80) + '%');
    if (/^\d{4}-\d{2}-\d{2}$/.test(str(b.before, 10))) add('o.deadline<=?', b.before);
    if (str(b.text, 80)) add("(o.title||' '||o.description||' '||coalesce(o.domain,'')||' '||o.skills::text) ilike ?", '%' + str(b.text, 80) + '%');
    return { items: await q(`select ${OC} from opportunities o join users u on u.id=o.org_id where ${w.join(' and ')} order by o.created_at desc limit 100`, p) };
  }
  if (a === 'getSkills') return { items: await q(`select name,level from skills where user_id=$1 order by name`, [me.id]) };
  if (a === 'setSkills') {
    need('candidate'); const m = {};
    (Array.isArray(b.items) ? b.items : []).slice(0, 60).forEach(s => { const n = str(s.name, 60), l = parseInt(s.level, 10); if (n && l >= 1 && l <= 4) m[n.toLowerCase()] = [n, l]; });
    const v = Object.values(m); await q(`delete from skills where user_id=$1`, [me.id]);
    if (v.length) await q(`insert into skills(user_id,name,level) select $1,unnest($2::text[]),unnest($3::int[])`, [me.id, v.map(x => x[0]), v.map(x => x[1])]);
    return { ok: true };
  }

  if (a === 'myOpps') { need('org'); return { items: await q(`select ${OC},(select count(*)::int from opp_views v where v.opp_id=o.id) vues,(select count(*)::int from applications x where x.opp_id=o.id) cands,(select count(*)::int from favorites f where f.opp_id=o.id) favs from opportunities o join users u on u.id=o.org_id where o.org_id=$1 order by o.created_at desc`, [me.id]) }; }
  if (a === 'view') { need('candidate'); await q(`insert into opp_views(opp_id,user_id) select id,$2::int from opportunities where id=$1 on conflict do nothing`, [oid(), me.id]); return { ok: true }; }
  if (a === 'saveOpp') {
    need('org'); if (me.status !== 'active') throw E(403, 'Votre organisation doit d’abord être validée par DELTA');
    const type = b.type, title = str(b.title, 200), desc = str(b.description, 6000);
    if (TYPES.indexOf(type) < 0) throw E(400, 'Type invalide'); if (!title || !desc) throw E(400, 'Titre et description obligatoires');
    const link = str(b.link, 500); if (link && !/^https?:\/\/\S+$/i.test(link)) throw E(400, 'Le lien doit commencer par http:// ou https://');
    const dl = str(b.deadline, 10) || null; if (dl && !/^\d{4}-\d{2}-\d{2}$/.test(dl)) throw E(400, 'Date limite invalide');
    const sk = (Array.isArray(b.skills) ? b.skills : []).slice(0, 20).map(s => ({ n: str(s.n, 80), l: Math.min(4, Math.max(1, parseInt(s.l, 10) || 1)), k: str(s.k, 80) || undefined })).filter(s => s.n);
    const mode = MODES.indexOf(b.mode) >= 0 ? b.mode : null;
    const f = [type, title, desc, str(b.country, 80), str(b.city, 80), str(b.domain, 80), mode, str(b.level, 120), JSON.stringify(sk), str(b.conditions, 4000), dl, link, str(b.pay, 160), str(b.docs, 1000)];
    if (b.id) { const r = await q(`update opportunities set type=$1,title=$2,description=$3,country=$4,city=$5,domain=$6,mode=$7,level=$8,skills=$9,conditions=$10,deadline=$11,link=$12,pay=$13,docs=$14 where id=$15 and org_id=$16 returning id`, [...f, parseInt(b.id, 10), me.id]); if (!r.length) throw E(404, 'Annonce introuvable'); return { ok: true }; }
    await q(`insert into opportunities(type,title,description,country,city,domain,mode,level,skills,conditions,deadline,link,pay,docs,org_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`, [...f, me.id]);
    try { await q(`insert into notifications(user_id,text) select distinct al.user_id,$5::text from alerts al join users u on u.id=al.user_id where u.status='active' and (al.type is null or al.type=$1::text) and (al.country is null or lower(al.country)=lower($2::text)) and (al.kw is null or $3::text ilike '%'||al.kw||'%') and u.id<>$4`, [type, str(b.country, 80), [title, desc, str(b.domain, 80), JSON.stringify(sk)].join(' '), me.id, 'Nouvelle opportunité correspondant à votre alerte : « ' + title + ' »']); } catch (e) { console.error('alertes', e.message); }
    return { ok: true };
  }
  if (a === 'delOpp') { need('org', 'super'); if (me.role === 'super') await audit('Annonce supprimée', 'annonce n°' + oid()); await q(me.role === 'super' ? `delete from opportunities where id=$1` : `delete from opportunities where id=$1 and org_id=${me.id}`, [parseInt(b.id, 10)]); return { ok: true }; }

  if (a === 'users') { need('super'); return { items: await q(`select u.id,u.email,u.phone,u.name,u.role,u.status,u.org_name,u.country,u.verified,u.created_at,u.expires_at,(u.expires_at is not null and u.expires_at<now()) expired,exists(select 1 from login_fail f where f.until>now() and (f.ident=lower(u.email) or f.ident=u.phone)) locked from users u order by u.created_at desc limit 500`) }; }
  if (a === 'pendingCount') { need('super'); const r = await Promise.all([q(`select count(*)::int n from account_requests where status='pending'`), q(`select count(*)::int n from pw_requests where status='pending'`), q(`select count(*)::int n from reports where status='open'`)]); return { n: r[0][0].n + r[1][0].n, r: r[2][0].n }; }
  if (a === 'accountRequests') { need('super'); return { items: await q(`select id,name,phone,role,payment_method,payment_phone,payment_amount,payment_status,status,decision_message,selfie_data,country,created_at from account_requests where status='pending' order by created_at asc limit 200`), pw: await q(`select r.id,u.id user_id,u.name,u.role,coalesce(u.phone,u.email) ident,to_char(r.created_at,'YYYY-MM-DD HH24:MI') at from pw_requests r join users u on u.id=r.user_id where r.status='pending' order by r.created_at asc limit 200`) }; }
  if (a === 'decideAccountRequest') {
    need('super'); const id = parseInt(b.id, 10), decision = b.decision === 'accept' ? 'accept' : 'reject';
    const rr = await q(`select * from account_requests where id=$1 and status='pending'`, [id]); const r = rr[0];
    if (!r) throw E(404, 'Demande introuvable ou déjà traitée.');
    const reason = str(b.message, 500);
    if (decision === 'reject') {
      await q(`update account_requests set status='rejected',decision_message=$1,decided_at=now() where id=$2`, [reason || 'Demande refusée par le super administrateur.', id]);
      await audit('Demande refusée', r.name + ' (' + r.phone + ')'); return { ok: true };
    }
    // L'acceptation confirme que le super administrateur a contrôlé le paiement de 500 FCFA hors plateforme.
    const exists = await q(`select id from users where phone=$1 and acct=$2`, [r.phone, r.role]);
    if (exists.length) throw E(409, 'Un compte de ce type utilise déjà ce numéro.');
    const email = r.phone + '.' + r.role + '@phone.delta.invalid';
    const orgName = (r.role === 'org' || r.role === 'company') ? r.name : null;
    const months = (await getSet()).validity || 0;
    await q(`insert into users(email,phone,name,role,pw,status,org_name,country,verified,expires_at,acct,kind) values($1,$2,$3,$4,$5,'active',$6,$7,$8,case when $9::int>0 then now()+make_interval(months=>$9::int) else null end,$10::text,case when $10::text='company' then 'company' end)`, [email, r.phone, r.name, r.role === 'company' ? 'org' : r.role, r.pw_hash, orgName, r.country || null, r.role === 'org' || r.role === 'company', months, r.role]);
    await q(`update account_requests set status='accepted',payment_status='verified',decision_message=$1,decided_at=now(),payment_amount=$3 where id=$2`, [reason || 'Demande acceptée.', id, Math.max(0, Math.min(100000000, parseInt(b.amount, 10) || 0))]);
    await audit('Demande acceptée', r.name + ' (' + r.phone + ')'); return { ok: true };
  }
  if (a === 'userSet') {
    need('super'); const id = parseInt(b.id, 10); if (id === me.id) throw E(400, 'Action impossible sur votre propre compte');
    const t = (await q(`select * from users where id=$1 and role<>'super'`, [id]))[0]; if (!t) throw E(404, 'Compte introuvable');
    if (b.action === 'validate') { await q(`update users set status='active',verified=true where id=$1`, [id]); await note(id, 'Votre organisation a été validée par DELTA : vous pouvez publier vos annonces.'); await audit('Organisation validée', t.name); }
    else if (b.action === 'suspend') { await q(`update users set status='suspended' where id=$1`, [id]); await audit('Compte suspendu', t.name); }
    else if (b.action === 'restore') { await q(`update users set status='active' where id=$1`, [id]); await audit('Compte réactivé', t.name); }
    else if (b.action === 'unlock') { await q(`delete from login_fail where ident in ($1,$2)`, [String(t.email).toLowerCase(), t.phone || '']); await audit('Compte débloqué', t.name); }
    else if (b.action === 'resetPw') { const temp = tempPw(); await q(`update users set pw=$1,must_change=true where id=$2`, [hash(temp), id]); await q(`update pw_requests set status='done' where user_id=$1 and status='pending'`, [id]); await q(`delete from login_fail where ident in ($1,$2)`, [String(t.email).toLowerCase(), t.phone || '']); await audit('Mot de passe réinitialisé', t.name); return { ok: true, temp }; }
    else if (b.action === 'renew') {
      const m = parseInt(b.months, 10); if (!(m >= 0 && m <= 120)) throw E(400, 'Durée invalide (0 à 120 mois ; 0 = illimité).');
      if (m === 0) { await q(`update users set expires_at=null where id=$1`, [id]); await note(id, 'Votre compte n’a plus de date d’expiration.'); await audit('Validité illimitée', t.name); return { ok: true }; }
      const r = await q(`update users set expires_at=greatest(coalesce(expires_at,now()),now())+make_interval(months=>$1::int) where id=$2 returning to_char(expires_at,'YYYY-MM-DD') d`, [m, id]);
      await note(id, 'Votre compte a été renouvelé jusqu’au ' + r[0].d + '.'); await audit('Compte renouvelé', t.name + ' : +' + m + ' mois'); return { ok: true };
    } else throw E(400, 'Action inconnue');
    return { ok: true };
  }
  if (a === 'dashboard') {
    need('super'); const c = str(b.country, 80) || null, one = async (t, p = [c]) => (await q(t, p))[0].n;
    const UF = `($1::text is null or lower(country)=lower($1))`, OF = `($1::text is null or lower(o.country)=lower($1))`;
    const [cand, orgs, pend, pub, hid, apps, certs, rev, revAll, tests, mods, quest, exp, rep] = await Promise.all([
      one(`select count(*)::int n from users where role='candidate' and status='active' and ${UF}`),
      one(`select count(*)::int n from users where role='org' and status='active' and ${UF}`),
      one(`select count(*)::int n from account_requests where status='pending' and ${UF}`),
      one(`select count(*)::int n from opportunities o where o.status='published' and ${OF}`),
      one(`select count(*)::int n from opportunities o where o.status='hidden' and ${OF}`),
      one(`select count(*)::int n from applications a join opportunities o on o.id=a.opp_id where ${OF}`),
      one(`select count(*)::int n from certificates ce join users u on u.id=ce.user_id where ($1::text is null or lower(u.country)=lower($1))`),
      one(`select coalesce(sum(payment_amount),0)::int n from account_requests where status='accepted' and decided_at>=date_trunc('month',now()) and ${UF}`),
      one(`select coalesce(sum(payment_amount),0)::int n from account_requests where status='accepted' and ${UF}`),
      one(`select count(*)::int n from assessments`, []), one(`select count(*)::int n from modules`, []), one(`select count(*)::int n from questions`, []),
      one(`select count(*)::int n from users where role<>'super' and expires_at is not null and expires_at<now() and ${UF}`),
      one(`select count(*)::int n from reports where status='open'`, [])]);
    const byType = await q(`select o.type k,count(*)::int n from opportunities o where o.status='published' and ${OF} group by o.type order by n desc`, [c]);
    const oppCountry = await q(`select coalesce(nullif(country,''),'Non précisé') k,count(*)::int n from opportunities where status='published' group by 1 order by n desc limit 8`);
    const userCountry = await q(`select coalesce(nullif(country,''),'Non précisé') k,count(*)::int n from users where role<>'super' and status='active' group by 1 order by n desc limit 8`);
    const countries = (await q(`select distinct country k from (select country from opportunities union select country from users union select country from account_requests) x where country is not null and country<>'' order by 1`)).map(x => x.k);
    const recent = await q(`select k,t,to_char(at,'YYYY-MM-DD HH24:MI') at from (
      select 'request' k, 'Demande de compte : '||name||' ('||case when role='org' then 'organisation' else 'candidat' end||')' t, created_at at from account_requests
      union all select 'application', u.name||' a postulé à « '||o.title||' »', a.created_at from applications a join users u on u.id=a.user_id join opportunities o on o.id=a.opp_id
      union all select 'opportunity', 'Annonce publiée : '||title, created_at from opportunities
      union all select 'certificate', 'Attestation délivrée : '||skill||' ('||score||' %)', issued_at from certificates
      union all select 'user', 'Compte activé : '||name, created_at from users where role<>'super') x order by x.at desc limit 12`);
    const online = await q(`select role,count(*)::int n from users where last_seen>now()-interval '5 minutes' group by role`);
    return { country: c, countries, cand, orgs, pend, pub, hid, apps, certs, rev, revAll, tests, mods, quest, exp, rep, byType, oppCountry, userCountry, recent, online };
  }
  if (a === 'adminOpps') { need('super'); return { items: await q(`select ${OC} from opportunities o join users u on u.id=o.org_id order by o.created_at desc limit 300`) }; }
  if (a === 'oppStatus') { need('super'); await audit(b.status === 'hidden' ? 'Annonce masquée' : 'Annonce republiée', 'annonce n°' + oid()); await q(`update opportunities set status=$1 where id=$2`, [b.status === 'hidden' ? 'hidden' : 'published', parseInt(b.id, 10)]); return { ok: true }; }
  if (a === 'stats') {
    need('super'); const u = await q(`select role,count(*)::int n from users group by role`), o = await q(`select status,count(*)::int n from opportunities group by status`);
    return { users: u, opps: o };
  }

  const LVL = x => x < 40 ? 1 : x < 65 ? 2 : x < 85 ? 3 : 4;
  if (a === 'notifs') { const it = await q(`select id,text,read,to_char(created_at,'YYYY-MM-DD HH24:MI') at from notifications where user_id=$1 order by id desc limit 50`, [me.id]); return { items: it, unread: it.filter(x => !x.read).length, msgs: (await q(`select count(*)::int n from messages where to_id=$1 and not read`, [me.id]))[0].n }; }
  if (a === 'notifRead') { await q(`update notifications set read=true where user_id=$1`, [me.id]); return { ok: true }; }
  if (a === 'modules') return { items: await q(`select id,skill,level,kind,title,body,url,sol from modules order by lower(skill),level,id`) };
  if (a === 'recommend') {
    const names = (Array.isArray(b.skills) ? b.skills : []).slice(0, 10).map(x => str(x, 60)).filter(Boolean), rec = {};
    for (const n of names) rec[n] = { modules: await q(`select id,level,kind,title from modules where lower(skill)=lower($1) order by level,id`, [n]), formations: await q(`select o.id,o.title,o.country,u.org_name from opportunities o join users u on u.id=o.org_id where o.type='formation' and o.status='published' and (o.deadline is null or o.deadline>=current_date) and (o.title||' '||o.description||' '||o.skills::text) ilike $1 order by o.created_at desc limit 3`, ['%' + n + '%']) };
    return { rec };
  }
  if (a === 'profile') {
    need('candidate');
    const r = await Promise.all([
      q(`select doc from profiles where user_id=$1`, [me.id]), q(`select name,level from skills where user_id=$1 order by name`, [me.id]),
      q(`select distinct on (lower(skill)) skill,score,level,to_char(created_at,'YYYY-MM-DD') at from assessments where user_id=$1 order by lower(skill),created_at desc`, [me.id]),
      q(`select id,skill,score,level,code,to_char(issued_at,'YYYY-MM-DD') issued from certificates where user_id=$1 order by issued_at desc`, [me.id]),
      q(`select module_id from progress where user_id=$1`, [me.id]), q(`select opp_id from favorites where user_id=$1`, [me.id]),
      q(`select opp_id,status from applications where user_id=$1`, [me.id]), q(`select opp_id from goals where user_id=$1`, [me.id]),
      q(`select id,name,mime,size,to_char(created_at,'YYYY-MM-DD') at from documents where user_id=$1 order by id desc`, [me.id])]);
    return { docs: r[8], profile: (r[0][0] && r[0][0].doc) || {}, skills: r[1], tests: r[2], certs: r[3], done: r[4].map(x => x.module_id), favs: r[5].map(x => x.opp_id), apps: Object.fromEntries(r[6].map(x => [x.opp_id, x.status])), goals: r[7].map(x => x.opp_id) };
  }
  if (a === 'setProfile') {
    need('candidate'); const d = b.profile || {}, arr = (x, n, f) => (Array.isArray(x) ? x : []).slice(0, n).map(f).filter(Boolean);
    const doc = { edu: arr(d.edu, 20, e => str(e.t, 120) && { t: str(e.t, 120), s: str(e.s, 120), y: str(e.y, 20) }), exp: arr(d.exp, 30, e => str(e.t, 120) && { t: str(e.t, 120), o: str(e.o, 120), d: str(e.d, 60) }), lang: arr(d.lang, 15, e => str(e.n, 40) && { n: str(e.n, 40), l: Math.min(4, Math.max(1, parseInt(e.l, 10) || 1)) }), soft: arr(d.soft, 20, e => str(e, 60) || null) };
    await q(`insert into profiles(user_id,doc) values($1,$2) on conflict(user_id) do update set doc=$2`, [me.id, JSON.stringify(doc)]); return { ok: true };
  }
  if (a === 'favToggle' || a === 'goalToggle') {
    need('candidate'); const t = a === 'favToggle' ? 'favorites' : 'goals', r = await q(`delete from ${t} where user_id=$1 and opp_id=$2 returning 1`, [me.id, oid()]);
    if (!r.length) await q(`insert into ${t}(user_id,opp_id) select $1,id from opportunities where id=$2 on conflict do nothing`, [me.id, oid()]); return { on: !r.length };
  }
  if (a === 'favList' || a === 'goalList') { need('candidate'); return { items: await q(`select ${OC} from ${a === 'favList' ? 'favorites' : 'goals'} f join opportunities o on o.id=f.opp_id join users u on u.id=o.org_id where f.user_id=$1 and o.status='published' order by o.created_at desc`, [me.id]) }; }
  if (a === 'apply') {
    need('candidate'); const o = (await q(`select id,org_id,title from opportunities where id=$1 and status='published' and (deadline is null or deadline>=current_date)`, [oid()]))[0];
    if (!o) throw E(404, 'Annonce indisponible ou date limite dépassée');
    let appId; try { appId = (await q(`insert into applications(user_id,opp_id,note) values($1,$2,$3) returning id`, [me.id, o.id, str(b.note, 6000)]))[0].id; } catch (e) { if (e.code === '23505') throw E(409, 'Vous avez déjà postulé à cette annonce'); throw e; }
    const ids = (Array.isArray(b.docs) ? b.docs : []).map(x => parseInt(x, 10)).filter(x => x > 0).slice(0, 5);
    if (ids.length) await q(`insert into application_docs(app_id,doc_id) select $1::int,id from documents where user_id=$2 and id=any($3::int[])`, [appId, me.id, '{' + ids.join(',') + '}']);
    await note(o.org_id, 'Nouvelle candidature de ' + me.name + ' pour « ' + o.title + ' »'); return { ok: true };
  }
  if (a === 'myApps') { need('candidate'); return { items: await q(`select to_char(a.created_at,'YYYY-MM-DD') applied,a.status app_status,${OC} from applications a join opportunities o on o.id=a.opp_id join users u on u.id=o.org_id where a.user_id=$1 order by a.created_at desc`, [me.id]) }; }
  if (a === 'orgApps') {
    need('org');
    return { items: await q(`select a.id,a.user_id,a.status,a.note,to_char(a.created_at,'YYYY-MM-DD') applied,o.title,o.skills,u.name,u.email,u.country,coalesce(p.doc,'{}') doc,
      (select coalesce(json_agg(json_build_object('name',s.name,'level',s.level)),'[]') from skills s where s.user_id=u.id) sk,
      (select coalesce(json_agg(json_build_object('id',d.id,'name',d.name,'size',d.size,'mime',d.mime)),'[]') from application_docs ad join documents d on d.id=ad.doc_id where ad.app_id=a.id) docs,
      (select coalesce(json_agg(json_build_object('skill',t.skill,'level',t.level,'score',t.score)),'[]') from (select distinct on (lower(skill)) skill,level,score from assessments where user_id=u.id order by lower(skill),created_at desc) t) ts
      from applications a join opportunities o on o.id=a.opp_id join users u on u.id=a.user_id left join profiles p on p.user_id=u.id where o.org_id=$1 order by a.created_at desc`, [me.id]) };
  }
  if (a === 'appStatus') {
    need('org'); if (['envoyee', 'en_cours', 'entretien', 'retenue', 'refusee'].indexOf(b.status) < 0) throw E(400, 'Statut invalide');
    const r = await q(`update applications a set status=$1 from opportunities o where a.id=$2 and o.id=a.opp_id and o.org_id=$3 returning a.user_id,o.title`, [b.status, oid(), me.id]); if (!r.length) throw E(404, 'Candidature introuvable');
    await note(r[0].user_id, 'Votre candidature pour « ' + r[0].title + ' » a changé de statut.'); return { ok: true };
  }
  if (a === 'modDone') { need('candidate'); await q(`insert into progress(user_id,module_id) select $1,id from modules where id=$2 on conflict do nothing`, [me.id, oid()]); return { ok: true }; }
  if (a === 'testStart') {
    need('candidate'); const r = await q(`select id,level,q,choices from questions where lower(skill)=lower($1) order by random() limit 10`, [str(b.skill, 60)]);
    if (r.length < 5) throw E(400, 'Pas assez de questions pour évaluer cette compétence (minimum 5). Le contenu est ajouté par DELTA.'); return { items: r };
  }
  if (a === 'testSubmit') {
    need('candidate'); const sk = str(b.skill, 60), ans = b.answers || {}, ids = Object.keys(ans).map(Number).filter(Number.isInteger);
    const qs = ids.length >= 5 ? await q(`select id,level,answer from questions where lower(skill)=lower($1) and id=any($2::int[])`, [sk, '{' + ids.join(',') + '}']) : [];
    if (qs.length < 5) throw E(400, 'Test invalide : répondez à toutes les questions');
    let tot = 0, pts = 0, ok = 0; qs.forEach(x => { tot += x.level; if (Number(ans[x.id]) === x.answer) { pts += x.level; ok++; } });
    const score = Math.round(100 * pts / tot), level = LVL(score); let cert = null;
    await q(`insert into assessments(user_id,skill,score,level,correct,total) values($1,$2,$3,$4,$5,$6)`, [me.id, sk, score, level, ok, qs.length]);
    if (level >= 3) cert = (await q(`insert into certificates(user_id,skill,score,level,code) values($1,$2,$3,$4,$5) returning id,code`, [me.id, sk, score, level, crypto.randomBytes(5).toString('hex').toUpperCase()]))[0];
    return { score, level, correct: ok, total: qs.length, cert };
  }

  if (a === 'contentList') { need('super'); return { modules: await q(`select * from modules order by lower(skill),level,id`), questions: await q(`select * from questions order by lower(skill),level,id`) }; }
  if (a === 'modSave') {
    need('super'); const url = str(b.url, 500), lv = Math.min(4, Math.max(1, parseInt(b.level, 10) || 1));
    if (!str(b.skill, 60) || !str(b.title, 160) || !str(b.body, 8000)) throw E(400, 'Compétence, titre et contenu obligatoires'); if (url && !/^https?:\/\/\S+$/i.test(url)) throw E(400, 'Lien invalide');
    await q(`insert into modules(skill,level,kind,title,body,url,sol) values($1,$2,$3,$4,$5,$6,$7)`, [str(b.skill, 60), lv, b.kind === 'exercice' ? 'exercice' : 'cours', str(b.title, 160), str(b.body, 8000), url, str(b.sol, 4000)]); await audit('Contenu ajouté', str(b.title, 160)); return { ok: true };
  }
  if (a === 'qSave') {
    need('super'); const ch = (Array.isArray(b.choices) ? b.choices : []).map(c => str(c, 200)), an = parseInt(b.answer, 10);
    if (!str(b.skill, 60) || !str(b.q, 500) || ch.filter(Boolean).length < 2 || !(an >= 0 && an < ch.length && ch[an])) throw E(400, 'Question, au moins 2 choix et une bonne réponse valide obligatoires');
    await q(`insert into questions(skill,level,q,choices,answer) values($1,$2,$3,$4,$5)`, [str(b.skill, 60), Math.min(4, Math.max(1, parseInt(b.level, 10) || 1)), str(b.q, 500), JSON.stringify(ch), an]); return { ok: true };
  }
  if (a === 'contentDel') { need('super'); await audit('Contenu supprimé', (b.kind === 'q' ? 'question n°' : 'cours n°') + oid()); await q(b.kind === 'q' ? `delete from questions where id=$1` : `delete from modules where id=$1`, [oid()]); return { ok: true }; }

  // ---------- mot de passe ----------
  if (a === 'changePw') {
    const cur = String(b.current || ''), nx = String(b.next || '');
    if (!same(cur, me.pw)) throw E(400, 'Mot de passe actuel incorrect.');
    if (nx.length < 8) throw E(400, 'Nouveau mot de passe : 8 caractères minimum.');
    if (nx !== String(b.confirm || '')) throw E(400, 'La confirmation du mot de passe ne correspond pas.');
    if (nx === cur) throw E(400, 'Le nouveau mot de passe doit être différent de l’ancien.');
    await q(`update users set pw=$1,must_change=false where id=$2`, [hash(nx), me.id]); return { ok: true };
  }
  // ---------- paramètres (super administrateur) ----------
  if (a === 'settings') { need('super'); return await getSet(); }
  if (a === 'settingsSave') {
    need('super'); const or = str(b.orange, 32).replace(/[\s().-]/g, ''), mt = str(b.mtn, 32).replace(/[\s().-]/g, ''), v = parseInt(b.validity, 10);
    if (or && !/^\+?[0-9]{8,15}$/.test(or)) throw E(400, 'Numéro Orange Money invalide.'); if (mt && !/^\+?[0-9]{8,15}$/.test(mt)) throw E(400, 'Numéro MTN Mobile Money invalide.');
    if (!(v >= 0 && v <= 120)) throw E(400, 'Durée de validité invalide (0 à 120 mois ; 0 = illimitée).');
    for (const [k, x] of [['orange', or], ['mtn', mt], ['validity', String(v)]]) await q(`insert into settings(k,v) values($1,$2) on conflict(k) do update set v=excluded.v`, [k, x]);
    await audit('Paramètres modifiés', 'Orange ' + or + ' · MTN ' + mt + ' · validité ' + v + ' mois'); return { ok: true };
  }
  // ---------- journal ----------
  if (a === 'auditList') { need('super'); return { items: await q(`select id,actor,action,detail,to_char(at,'YYYY-MM-DD HH24:MI:SS') at from audit order by id desc limit 300`) }; }
  // ---------- messagerie interne ----------
  const talk = async oidv => {
    const o = (await q(`select id,name,role,org_name,status from users where id=$1`, [oidv]))[0]; if (!o || o.id === me.id || o.status === 'suspended') return null;
    if (me.role === 'super' || o.role === 'super') return o;
    if (await EXT.canTalk(q, me, o)) return o;
    const org = me.role === 'org' ? me.id : o.id, cand = me.role === 'org' ? o.id : me.id; if (me.role === o.role) return null;
    return (await q(`select 1 from applications a join opportunities p on p.id=a.opp_id where a.user_id=$1 and p.org_id=$2 limit 1`, [cand, org])).length ? o : null;
  };
  if (a === 'contacts') {
    const adm = await q(`select id,name,role,org_name from users where role='super' and id<>$1 order by id limit 3`, [me.id]);
    if (me.role === 'super') return { items: await q(`select id,name,role,org_name,coalesce(phone,email) ident from users where role<>'super' and status<>'suspended' order by lower(name) limit 500`) };
    const rows = me.role === 'org'
      ? await q(`select distinct u.id,u.name,u.role,u.org_name from applications a join opportunities p on p.id=a.opp_id join users u on u.id=a.user_id where p.org_id=$1 order by u.name limit 300`, [me.id])
      : await q(`select distinct u.id,u.name,u.role,u.org_name from applications a join opportunities p on p.id=a.opp_id join users u on u.id=p.org_id where a.user_id=$1 order by u.name limit 300`, [me.id]);
    return { items: adm.concat(rows, await EXT.contacts(q, me)) };
  }
  if (a === 'convList') {
    return { items: await q(`select u.id,u.name,u.role,u.org_name,m.body,to_char(m.created_at,'YYYY-MM-DD HH24:MI') at,m.from_id,(select count(*)::int from messages x where x.from_id=u.id and x.to_id=$1 and not x.read) unread
      from (select distinct on (case when from_id=$1 then to_id else from_id end) from_id,to_id,body,created_at,case when from_id=$1 then to_id else from_id end peer from messages where from_id=$1 or to_id=$1 order by case when from_id=$1 then to_id else from_id end,created_at desc) m
      join users u on u.id=m.peer order by m.created_at desc limit 200`, [me.id]) };
  }
  if (a === 'convGet') {
    const w = parseInt(b.with, 10), p = (await q(`select id,name,role,org_name from users where id=$1`, [w]))[0]; if (!p) throw E(404, 'Contact introuvable');
    const items = await q(`select id,from_id,body,to_char(created_at,'YYYY-MM-DD HH24:MI') at from messages where (from_id=$1 and to_id=$2) or (from_id=$2 and to_id=$1) order by id desc limit 100`, [me.id, w]);
    await q(`update messages set read=true where to_id=$1 and from_id=$2 and not read`, [me.id, w]); return { peer: p, items: items.reverse() };
  }
  if (a === 'msgSend') {
    const body = str(b.body, 2000); if (!body) throw E(400, 'Écrivez un message.');
    if (!(await talk(parseInt(b.to, 10)))) throw E(403, 'Vous ne pouvez pas écrire à ce destinataire.');
    if ((await q(`select count(*)::int n from messages where from_id=$1 and created_at>now()-interval '1 minute'`, [me.id]))[0].n >= 20) throw E(429, 'Trop de messages envoyés. Patientez une minute.');
    await q(`insert into messages(from_id,to_id,body) values($1,$2,$3)`, [me.id, parseInt(b.to, 10), body]); try { await EXT.push(q, parseInt(b.to, 10), me.name + ' vous a écrit un message.'); } catch (e) { } return { ok: true };
  }
  // ---------- signalements d'annonces ----------
  if (a === 'report') {
    need('candidate'); const reason = str(b.reason, 500); if (reason.length < 5) throw E(400, 'Expliquez brièvement le problème (5 caractères minimum).');
    const o = (await q(`select id,title from opportunities where id=$1`, [oid()]))[0]; if (!o) throw E(404, 'Annonce introuvable');
    try { await q(`insert into reports(opp_id,user_id,reason) values($1,$2,$3)`, [o.id, me.id, reason]); } catch (e) { if (e.code === '23505') throw E(409, 'Vous avez déjà signalé cette annonce.'); throw e; }
    await noteSupers('Signalement d’annonce : « ' + o.title + ' »'); return { ok: true };
  }
  if (a === 'reports') { need('super'); return { items: await q(`select r.id,r.reason,to_char(r.created_at,'YYYY-MM-DD HH24:MI') at,o.id opp_id,o.title,o.status opp_status,uo.org_name,uo.name org_user,ur.name reporter from reports r join opportunities o on o.id=r.opp_id join users uo on uo.id=o.org_id join users ur on ur.id=r.user_id where r.status='open' order by r.created_at asc limit 200`) }; }
  if (a === 'reportDecide') {
    need('super'); const r = (await q(`select r.id,r.opp_id,o.title,o.org_id from reports r join opportunities o on o.id=r.opp_id where r.id=$1 and r.status='open'`, [oid()]))[0]; if (!r) throw E(404, 'Signalement introuvable ou déjà traité.');
    if (b.decision === 'hide') { await q(`update opportunities set status='hidden' where id=$1`, [r.opp_id]); await q(`update reports set status='closed' where opp_id=$1 and status='open'`, [r.opp_id]); await note(r.org_id, 'Votre annonce « ' + r.title + ' » a été masquée suite à un signalement. Contactez le super administrateur.'); await audit('Annonce masquée (signalement)', r.title); }
    else { await q(`update reports set status='closed' where id=$1`, [r.id]); await audit('Signalement classé sans suite', r.title); }
    return { ok: true };
  }
  // ---------- alertes du candidat ----------
  if (a === 'alertList') { need('candidate'); return { items: await q(`select id,kw,type,country from alerts where user_id=$1 order by id desc`, [me.id]) }; }
  if (a === 'alertSave') {
    need('candidate'); const kw = str(b.kw, 80) || null, type = TYPES.indexOf(b.type) >= 0 ? b.type : null, country = str(b.country, 80) || null;
    if (!kw && !type && !country) throw E(400, 'Renseignez au moins un critère : mot-clé, type ou pays.');
    if ((await q(`select count(*)::int n from alerts where user_id=$1`, [me.id]))[0].n >= 10) throw E(400, 'Maximum 10 alertes.');
    await q(`insert into alerts(user_id,kw,type,country) values($1,$2,$3,$4)`, [me.id, kw, type, country]); return { ok: true };
  }
  if (a === 'alertDel') { need('candidate'); await q(`delete from alerts where id=$1 and user_id=$2`, [oid(), me.id]); return { ok: true }; }
  // ---------- documents (CV, diplômes…) ----------
  if (a === 'docUpload') {
    need('candidate'); const name = str(b.name, 120).replace(/[\\/:*?"<>|]/g, '_'), mime = String(b.mime || ''), data = String(b.data || '');
    if (!name || !DOCT[mime]) throw E(400, 'Formats acceptés : PDF, PNG, JPEG ou Word (.docx).');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw E(400, 'Fichier illisible.');
    const size = Math.floor(data.length * 3 / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0); if (size > 1000000) throw E(400, 'Fichier trop volumineux (1 Mo maximum).');
    if ((await q(`select count(*)::int n from documents where user_id=$1`, [me.id]))[0].n >= 10) throw E(400, 'Maximum 10 documents. Supprimez-en un avant d’en ajouter.');
    await q(`insert into documents(user_id,name,mime,size,data) values($1,$2,$3,$4,$5)`, [me.id, name, mime, size, data]); return { ok: true };
  }
  if (a === 'docDel') { need('candidate'); await q(`delete from documents where id=$1 and user_id=$2`, [oid(), me.id]); return { ok: true }; }
  if (a === 'docGet') {
    const d = (await q(me.role === 'org'
      ? `select d.name,d.mime,d.data from documents d join application_docs ad on ad.doc_id=d.id join applications a on a.id=ad.app_id join opportunities o on o.id=a.opp_id where d.id=$1 and o.org_id=$2 limit 1`
      : `select name,mime,data from documents where id=$1 and user_id=$2`, [oid(), me.id]))[0];
    if (!d) throw E(404, 'Document introuvable ou accès refusé.'); return { doc: d };
  }
  // ---------- exports ----------
  if (a === 'export') {
    need('super', 'org'); const w = String(b.what || '');
    const S = {
      users: { me: 'super', labels: ['Nom', 'Rôle', 'Contact', 'Pays', 'Statut', 'Vérifié', 'Créé le', 'Expire le'], keys: ['name', 'role', 'contact', 'country', 'status', 'verified', 'created', 'expires'], sql: `select name,role,coalesce(phone,email) contact,country,status,case when verified then 'oui' else 'non' end verified,to_char(created_at,'YYYY-MM-DD') created,coalesce(to_char(expires_at,'YYYY-MM-DD'),'illimité') expires from users where role<>'super' order by created_at desc` },
      revenue: { me: 'super', labels: ['Nom', 'Rôle', 'Téléphone', 'Moyen de paiement', 'Montant (FCFA)', 'Pays', 'Date de décision'], keys: ['name', 'role', 'phone', 'method', 'amount', 'country', 'decided'], total: 'amount', sql: `select name,role,phone,payment_method method,payment_amount amount,coalesce(country,'') country,to_char(decided_at,'YYYY-MM-DD') decided from account_requests where status='accepted' order by decided_at desc` },
      opps: { me: 'super', labels: ['Titre', 'Type', 'Organisation', 'Pays', 'Ville', 'Statut', 'Date limite', 'Publiée le'], keys: ['title', 'type', 'org', 'country', 'city', 'status', 'deadline', 'created'], sql: `select o.title,o.type,u.name org,coalesce(o.country,'') country,coalesce(o.city,'') city,o.status,coalesce(to_char(o.deadline,'YYYY-MM-DD'),'') deadline,to_char(o.created_at,'YYYY-MM-DD') created from opportunities o join users u on u.id=o.org_id order by o.created_at desc` },
      apps: { me: 'super', labels: ['Candidat', 'Annonce', 'Organisation', 'Statut', 'Date'], keys: ['cand', 'title', 'org', 'status', 'at'], sql: `select c.name cand,o.title,u.name org,a.status,to_char(a.created_at,'YYYY-MM-DD') at from applications a join users c on c.id=a.user_id join opportunities o on o.id=a.opp_id join users u on u.id=o.org_id order by a.created_at desc` },
      myapps: { me: 'org', labels: ['Candidat', 'Annonce', 'Statut', 'Date'], keys: ['cand', 'title', 'status', 'at'], sql: `select c.name cand,o.title,a.status,to_char(a.created_at,'YYYY-MM-DD') at from applications a join users c on c.id=a.user_id join opportunities o on o.id=a.opp_id where o.org_id=$1 order by a.created_at desc`, p: [me.id] } };
    if (w === 'backup') {
      need('super'); const t = {}; for (const [k, s] of [['users', `select id,email,phone,name,role,status,org_name,country,verified,created_at,expires_at from users`], ['opportunities', `select id,org_id,type,title,description,country,city,domain,mode,level,skills,conditions,deadline,link,pay,docs,status,created_at from opportunities`], ['applications', `select id,user_id,opp_id,status,note,created_at from applications`], ['account_requests', `select id,name,phone,role,payment_method,payment_amount,payment_status,status,country,created_at,decided_at from account_requests`], ['certificates', `select id,user_id,skill,score,level,code,issued_at from certificates`], ['modules', `select id,skill,level,kind,title,body,url,sol from modules`], ['questions', `select id,skill,level,q,choices,answer from questions`]]) t[k] = await q(s);
      await audit('Sauvegarde exportée', 'JSON'); return { backup: t, at: new Date().toISOString() };
    }
    const s = S[w]; if (!s || s.me !== me.role) throw E(400, 'Export inconnu');
    const rows = (await q(s.sql, s.p || [])).map(r => s.keys.map(k => r[k] == null ? '' : r[k]));
    if (s.total) rows.push(s.keys.map((k, i) => k === s.total ? rows.reduce((x, r) => x + Number(r[i] || 0), 0) : i === 0 ? 'TOTAL' : ''));
    if (me.role === 'super') await audit('Export de données', w); return { labels: s.labels, rows };
  }
  throw E(400, 'Action inconnue');
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST uniquement' });
  try {
    ready = ready || init().catch(e => { ready = null; throw e; }); await ready;
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const tok = verify(((req.headers.authorization || '').replace(/^Bearer\s+/i, '')));
    let me = null; if (tok) { const r = await q(`select * from users where id=$1`, [tok.id]); me = r[0] && r[0].status !== 'suspended' ? r[0] : null; if (me) await q(`update users set last_seen=now() where id=$1 and (last_seen is null or last_seen<now()-interval '1 minute')`, [me.id]); }
    res.status(200).json(await route(b.a, b, me));
  } catch (e) { const c = e.code >= 400 && e.code < 600 ? e.code : 500; if (c === 500) console.error(e); res.status(c).json({ error: c === 500 ? (e.message && /SESSION_SECRET|SUPER_ADMIN/.test(e.message) ? e.message : 'Erreur serveur') : e.message }); }
};
