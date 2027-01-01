const crypto = require('crypto');
const { Pool } = require('pg');
const webpush = require('web-push');
const AUTH_PUSH_PUBLIC_KEY = String(process.env.VAPID_PUBLIC_KEY || '').trim().replace(/^[\"']|[\"']$/g, '').replace(/=+$/g, '');
const AUTH_PUSH_PRIVATE_KEY = String(process.env.VAPID_PRIVATE_KEY || '').trim().replace(/^[\"']|[\"']$/g, '').replace(/=+$/g, '');
let authPushConfigured = false;
if (AUTH_PUSH_PUBLIC_KEY && AUTH_PUSH_PRIVATE_KEY) {
    try { webpush.setVapidDetails('mailto:admin@pricing-server.com', AUTH_PUSH_PUBLIC_KEY, AUTH_PUSH_PRIVATE_KEY); authPushConfigured = true; }
    catch (error) { console.error('Auth push VAPID setup failed:', error.message); }
}

const pool = process.env.DATABASE_URL ? new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: true },
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
}) : null;
const OTP_SECRET = String(process.env.AUTH_OTP_SECRET || '');
const DEFAULT_PROFILE_PRIVACY = Object.freeze({ displayName: 'public', avatar: 'public', age: 'private', gender: 'private', bio: 'public', email: 'private', phone: 'private' });
const PROFILE_PRIVACY_FIELDS = Object.keys(DEFAULT_PROFILE_PRIVACY);
let dbReady = null;

async function initializeDatabase() {
    if (!pool) throw new Error('DATABASE_URL is not configured');
    await pool.query(
        'CREATE TABLE IF NOT EXISTS auth_users (' +
        'id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL UNIQUE, phone TEXT UNIQUE, ' +
        'password_hash TEXT, display_name TEXT, age SMALLINT, gender TEXT, bio TEXT, avatar_data TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());' +
        'ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS password_hash TEXT;' +
        'ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS display_name TEXT;' +
        'ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS age SMALLINT;' +
        'ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS gender TEXT;' +
        'ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS bio TEXT;' +
        'ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS avatar_data TEXT;' +
        'ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS cover_data TEXT;' +
        'ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS public_id UUID;' +
        'UPDATE auth_users SET public_id=gen_random_uuid() WHERE public_id IS NULL;' +
        'ALTER TABLE auth_users ALTER COLUMN public_id SET DEFAULT gen_random_uuid();' +
        'CREATE UNIQUE INDEX IF NOT EXISTS auth_users_public_id_uidx ON auth_users (public_id);' +
        'CREATE TABLE IF NOT EXISTS auth_friend_requests (id BIGSERIAL PRIMARY KEY, requester_id BIGINT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE, recipient_id BIGINT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT \'pending\' CHECK (status IN (\'pending\',\'accepted\',\'rejected\')), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), CONSTRAINT auth_friend_requests_no_self CHECK (requester_id <> recipient_id), CONSTRAINT auth_friend_requests_pair_unique UNIQUE (requester_id,recipient_id));' +
        'CREATE INDEX IF NOT EXISTS auth_friend_requests_recipient_idx ON auth_friend_requests (recipient_id,status,created_at DESC);' +
        'ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS privacy JSONB NOT NULL DEFAULT \'{"displayName":"public","avatar":"public","age":"private","gender":"private","bio":"public","email":"private","phone":"private"}\'::jsonb;' +
        'CREATE TABLE IF NOT EXISTS auth_otp_challenges (' +
        'id UUID PRIMARY KEY, email TEXT, target_hash TEXT NOT NULL, code_hash TEXT NOT NULL, ' +
        'request_ip TEXT NOT NULL DEFAULT \'\', attempts INTEGER NOT NULL DEFAULT 0, ' +
        'expires_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), used_at TIMESTAMPTZ);' +
        'ALTER TABLE auth_otp_challenges ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT \'register\';' +
        'CREATE INDEX IF NOT EXISTS auth_otp_target_created_idx ON auth_otp_challenges (target_hash, created_at DESC);' +
        'CREATE INDEX IF NOT EXISTS auth_otp_ip_created_idx ON auth_otp_challenges (request_ip, created_at DESC);' +
        'CREATE TABLE IF NOT EXISTS auth_sessions (' +
        'id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE, ' +
        'token_hash TEXT NOT NULL UNIQUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), ' +
        'expires_at TIMESTAMPTZ NOT NULL, last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), revoked_at TIMESTAMPTZ);' +
        'CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions (user_id, expires_at DESC);' +
        'CREATE TABLE IF NOT EXISTS auth_messages (id BIGSERIAL PRIMARY KEY, sender_id BIGINT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE, recipient_id BIGINT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE, body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), delivered_at TIMESTAMPTZ, read_at TIMESTAMPTZ, reply_to_id BIGINT REFERENCES auth_messages(id) ON DELETE SET NULL, CONSTRAINT auth_messages_no_self CHECK (sender_id <> recipient_id));' +
        'ALTER TABLE auth_messages ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;' +
        'ALTER TABLE auth_messages ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;' +
        'ALTER TABLE auth_messages ADD COLUMN IF NOT EXISTS reply_to_id BIGINT REFERENCES auth_messages(id) ON DELETE SET NULL;' +
        'CREATE INDEX IF NOT EXISTS auth_messages_pair_idx ON auth_messages (sender_id,recipient_id,id DESC);' +
        'CREATE INDEX IF NOT EXISTS auth_messages_recipient_idx ON auth_messages (recipient_id,sender_id,id DESC);' +
        'CREATE TABLE IF NOT EXISTS auth_push_subscriptions (id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE, endpoint TEXT NOT NULL UNIQUE, subscription JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());' +
        'CREATE INDEX IF NOT EXISTS auth_push_user_idx ON auth_push_subscriptions (user_id);' +
        'ALTER TABLE auth_push_subscriptions ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT \'ar\';' +
        'CREATE TABLE IF NOT EXISTS auth_friend_location_shares (user_id BIGINT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE, enabled BOOLEAN NOT NULL DEFAULT FALSE, expires_at TIMESTAMPTZ, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());' +
        'CREATE TABLE IF NOT EXISTS auth_friend_locations (user_id BIGINT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE, lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());'
    );
}
async function sendAuthPush(userId, notification) {
    if (!authPushConfigured || !pool) return;
    const result = await pool.query('SELECT endpoint,subscription,language FROM auth_push_subscriptions WHERE user_id=$1', [userId]);
    await Promise.all(result.rows.map(async row => {
        const lang = ['ar','en','tr','ru'].includes(row.language) ? row.language : 'ar';
        const localized = localizeAuthPush(notification, lang);
        const brandIcon='https://i.postimg.cc/wvrQMV5X/IMG-20250610-WA0000.png';
        const senderIcon=String(notification.icon||'');
        const payload = JSON.stringify({title:String(localized.title).slice(0,80),body:String(localized.body).slice(0,180),icon:/^(https:\/\/|data:image\/)/i.test(senderIcon)?senderIcon:brandIcon,badge:brandIcon,tag:String(notification.tag||'al-ittihad-account-notice').slice(0,120),renotify:notification.renotify!==false,type:notification.type||'account',data:{url:notification.url||'https://alittihad1977.github.io/pricing-server/asd.html'}});
        try { await webpush.sendNotification(row.subscription,payload); }
        catch (error) {
            console.error('Account push delivery failed:',error.statusCode||'',error.message);
            if(error.statusCode===404||error.statusCode===410) await pool.query('DELETE FROM auth_push_subscriptions WHERE endpoint=$1',[row.endpoint]).catch(()=>{});
        }
    }));
}
function localizeAuthPush(notification, language) {
    let title = String(notification.title || 'لوحة التسعير - الاتحاد');
    let body = String(notification.body || 'لديك إشعار جديد.');
    if (language === 'ar') return { title, body };
    const common = {
        en: { board: 'Al-Ittihad Pricing Board', generic: 'You have a new notification.', friendTitle: 'New Friend Request 👥', friendTail: ' sent you a friend request.' },
        tr: { board: 'Al-İttihad Fiyat Panosu', generic: 'Yeni bir bildiriminiz var.', friendTitle: 'Yeni Arkadaşlık İsteği 👥', friendTail: ' size arkadaşlık isteği gönderdi.' },
        ru: { board: 'Курсы валют — Аль-Иттихад', generic: 'У вас новое уведомление.', friendTitle: 'Новый запрос в друзья 👥', friendTail: ' отправил(а) вам запрос в друзья.' }
    }[language];
    if (!common) return { title, body };
    if (title === 'لوحة التسعير - الاتحاد') title = common.board;
    if (body === 'لديك إشعار جديد.') body = common.generic;
    if (title === 'طلب صداقة جديد 👥') {
        title = common.friendTitle;
        const suffix = ' أرسل لك طلب صداقة.';
        if (body.endsWith(suffix)) body = body.slice(0, -suffix.length) + common.friendTail;
    }
    return { title, body };
}
function ensureDatabase() {
    if (!dbReady) dbReady = initializeDatabase().catch(error => { dbReady = null; throw error; });
    return dbReady;
}
function hash(value) { return crypto.createHash('sha256').update(String(value)).digest('hex'); }
function hashOtp(id, code) {
    if (Buffer.byteLength(OTP_SECRET, 'utf8') < 32) throw new Error('AUTH_OTP_SECRET must contain at least 32 bytes');
    return crypto.createHmac('sha256', OTP_SECRET).update(id + ':' + code).digest('hex');
}
function safeEqual(a, b) {
    const x = Buffer.from(String(a)), y = Buffer.from(String(b));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function normalizeEmail(value) {
    const email = String(value || '').trim().toLowerCase();
    return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}
function normalizePhone(value) {
    let phone = String(value || '').trim().replace(/[\s().-]/g, '');
    if (phone.startsWith('00')) phone = '+' + phone.slice(2);
    return phone.startsWith('+') && /^\+[1-9]\d{7,14}$/.test(phone) ? phone : '';
}
function getClientIp(req) { return String(req.ip || '').slice(0, 100); }
function validPassword(value) { return typeof value === 'string' && value.length >= 8 && value.length <= 128; }
function passwordHash(password) {
    return new Promise((resolve, reject) => {
        const salt = crypto.randomBytes(16);
        crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
            (error, derived) => error ? reject(error) : resolve('scrypt$' + salt.toString('hex') + '$' + derived.toString('hex')));
    });
}
function verifyPassword(password, stored) {
    return new Promise(resolve => {
        const parts = String(stored || '').split('$');
        if (parts.length !== 3 || parts[0] !== 'scrypt') return resolve(false);
        const salt = Buffer.from(parts[1], 'hex'), expected = Buffer.from(parts[2], 'hex');
        crypto.scrypt(String(password), salt, expected.length, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
            (error, actual) => resolve(!error && safeEqual(actual, expected)));
    });
}
async function sendVerificationEmail(email, code, purpose) {
    const apiKey = String(process.env.RESEND_API_KEY || '').trim();
    const from = String(process.env.EMAIL_FROM || 'noreply@alivizo.com').trim();
    const fromName = String(process.env.EMAIL_FROM_NAME || 'شركة الاتحاد').trim();
    if (!apiKey) throw new Error('Resend API key is not configured');
    const subjects = { register: 'تأكيد إنشاء الحساب - لوحة التسعير', reset: 'إعادة تعيين كلمة المرور - لوحة التسعير' };
    const subject = subjects[purpose] || 'رمز التحقق - لوحة التسعير';
    const textContent = 'رمز التحقق الخاص بك هو: ' + code + '\n\nالرمز صالح لمدة 10 دقائق. لا تشاركه مع أي شخص.';
    const htmlContent = '<div dir="rtl" style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#102044">' +
        '<h2 style="color:#b58a16">شركة الاتحاد للصرافة والحوالات المالية</h2><p>' + subject + '</p>' +
        '<div style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;padding:18px;background:#f4f6fa;border-radius:12px">' +
        code + '</div><p>الرمز صالح لمدة 10 دقائق، ولا تشاركه مع أي شخص.</p></div>';
    const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({ from: fromName + ' <' + from + '>', to: [email], subject, text: textContent, html: htmlContent })
    });
    const raw = await response.text();
    let result = {};
    try { result = raw ? JSON.parse(raw) : {}; } catch (_) {}
    if (!response.ok) throw new Error(result.message || result.name || ('Resend HTTP ' + response.status));
}
function getBearer(req) {
    const match = String(req.headers.authorization || '').match(/^Bearer\s+([a-f0-9]{64})$/i);
    return match ? match[1] : '';
}
async function findSession(req) {
    const token = getBearer(req);
    if (!token) return null;
    const result = await pool.query(
        'SELECT u.id, u.public_id, u.email, u.phone, u.display_name, u.age, u.gender, u.bio, u.avatar_data, u.cover_data, u.privacy, u.created_at FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id ' +
        'WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>NOW() LIMIT 1', [hash(token)]);
    if (!result.rows.length) return null;
    pool.query('UPDATE auth_sessions SET last_used_at=NOW() WHERE token_hash=$1', [hash(token)]).catch(() => {});
    return result.rows[0];
}
function publicUser(user) {
    return { id: user.id, publicId: user.public_id || '', email: user.email, phone: user.phone || '', displayName: user.display_name || '', age: user.age == null ? '' : user.age, gender: user.gender || '', bio: user.bio || '', avatarData: user.avatar_data || '', coverData: user.cover_data || '', privacy: user.privacy && typeof user.privacy === 'object' ? user.privacy : { ...DEFAULT_PROFILE_PRIVACY }, createdAt: user.created_at };
}
async function createSession(client, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    await client.query('INSERT INTO auth_sessions (user_id,token_hash,expires_at) VALUES ($1,$2,NOW()+INTERVAL \'30 days\')',
        [userId, hash(token)]);
    return token;
}
async function issueCode(req, res, email, target, purpose) {
    const targetHash = hash(target), ip = getClientIp(req);
    const limits = await pool.query(
        'SELECT COUNT(*) FILTER (WHERE target_hash=$1)::int AS target_count, COUNT(*) FILTER (WHERE request_ip=$2)::int AS ip_count ' +
        'FROM auth_otp_challenges WHERE created_at>NOW()-INTERVAL \'15 minutes\'', [targetHash, ip]);
    if (Number(limits.rows[0]?.target_count || 0) >= 3 || Number(limits.rows[0]?.ip_count || 0) >= 10)
        return res.status(429).json({ success: false, error: 'طلبات كثيرة خلال وقت قصير. حاول بعد قليل.' });
    const id = crypto.randomUUID(), code = String(crypto.randomInt(100000, 1000000));
    await pool.query(
        'INSERT INTO auth_otp_challenges (id,email,target_hash,code_hash,request_ip,expires_at,purpose) ' +
        'VALUES ($1,$2,$3,$4,$5,NOW()+INTERVAL \'10 minutes\',$6)',
        [id, email, targetHash, hashOtp(id, code), ip, purpose]);
    try { await sendVerificationEmail(email, code, purpose); }
    catch (error) {
        await pool.query('DELETE FROM auth_otp_challenges WHERE id=$1', [id]);
        console.error('Auth email delivery failed:', error.message);
        return res.status(503).json({ success: false, error: 'تعذر إرسال رمز التحقق حالياً. حاول لاحقاً.' });
    }
    return res.json({ success: true, challengeId: id, message: 'أرسلنا رمز التحقق إلى بريدك الإلكتروني.' });
}
async function consumeCode(client, challengeId, code, purpose) {
    const result = await client.query(
        'SELECT * FROM auth_otp_challenges WHERE id=$1 AND purpose=$2 AND used_at IS NULL AND expires_at>NOW() FOR UPDATE',
        [challengeId, purpose]);
    const challenge = result.rows[0];
    if (!challenge || Number(challenge.attempts) >= 5) return { error: 'رمز التحقق غير صحيح أو منتهي الصلاحية.' };
    if (!safeEqual(challenge.code_hash, hashOtp(challengeId, code))) {
        await client.query('UPDATE auth_otp_challenges SET attempts=attempts+1 WHERE id=$1', [challengeId]);
        return { error: 'رمز التحقق غير صحيح أو منتهي الصلاحية.' };
    }
    await client.query('UPDATE auth_otp_challenges SET used_at=NOW() WHERE id=$1', [challengeId]);
    return { email: challenge.email };
}
function validChallenge(id, code) {
    return /^[0-9a-f-]{36}$/i.test(String(id || '')) && /^\d{6}$/.test(String(code || ''));
}

function installAuth(app) {
    app.post('/auth/request-code', async (req, res) => {
        try {
            await ensureDatabase();
            const purpose = String(req.body?.purpose || 'register');
            if (!['register', 'reset'].includes(purpose))
                return res.status(400).json({ success: false, error: 'طلب غير صالح.' });
            const identifier = String(req.body?.identifier || '').trim();
            const isEmail = identifier.includes('@');
            if (purpose === 'register' && !isEmail)
                return res.status(400).json({ success: false, error: 'إنشاء الحساب يحتاج إلى بريد إلكتروني.' });
            const email = isEmail ? normalizeEmail(identifier) : '';
            const phone = isEmail ? '' : normalizePhone(identifier);
            if ((isEmail && !email) || (!isEmail && !phone))
                return res.status(400).json({ success: false, error: 'تحقق من البريد الإلكتروني أو رقم الهاتف.' });
            let destination = email;
            if (purpose === 'reset' && !isEmail) {
                const found = await pool.query('SELECT email FROM auth_users WHERE phone=$1 LIMIT 1', [phone]);
                destination = found.rows[0]?.email || '';
            }
            if (purpose === 'reset') {
                const found = await pool.query('SELECT password_hash FROM auth_users WHERE email=$1 LIMIT 1', [destination]);
                if (!found.rows.length)
                    return res.status(404).json({ success: false, error: 'لم نعثر على حساب بكلمة مرور بهذا البريد أو الرقم.' });
            } else {
                const found = await pool.query('SELECT password_hash FROM auth_users WHERE email=$1 LIMIT 1', [destination]);
                if (found.rows[0]?.password_hash)
                    return res.status(409).json({ success: false, error: 'هذا البريد لديه حساب بالفعل. اختر تسجيل الدخول أو نسيت كلمة المرور.' });
            }
            return await issueCode(req, res, destination, (isEmail ? 'email:' + destination : 'phone:' + phone), purpose);
        } catch (error) {
            console.error('Auth request-code error:', error.message);
            return res.status(503).json({ success: false, error: 'خدمة الحسابات غير متاحة حالياً.' });
        }
    });

    app.post('/auth/register', async (req, res) => {
        const { challengeId, code, password } = req.body || {};
        if (!validChallenge(challengeId, code) || !validPassword(password))
            return res.status(400).json({ success: false, error: 'أدخل رمزاً صحيحاً وكلمة مرور من 8 أحرف على الأقل.' });
        let client;
        try {
            await ensureDatabase();
            const encoded = await passwordHash(password);
            client = await pool.connect(); await client.query('BEGIN');
            const verified = await consumeCode(client, challengeId, code, 'register');
            if (verified.error) { await client.query('ROLLBACK'); return res.status(400).json({ success: false, error: verified.error }); }
            const result = await client.query(
                'INSERT INTO auth_users (email,password_hash) VALUES ($1,$2) ' +
                'ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash,updated_at=NOW() ' +
                'WHERE auth_users.password_hash IS NULL RETURNING id,public_id,email,phone,display_name,age,gender,bio,avatar_data,created_at',
                [verified.email, encoded]);
            if (!result.rows.length) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, error: 'هذا البريد لديه حساب بالفعل. سجّل الدخول.' }); }
            const user = result.rows[0], token = await createSession(client, user.id);
            await client.query('COMMIT');
            return res.json({ success: true, token, user: publicUser(user) });
        } catch (error) {
            if (client) { try { await client.query('ROLLBACK'); } catch (_) {} }
            console.error('Auth register error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر إنشاء الحساب حالياً.' });
        } finally { if (client) client.release(); }
    });

    app.post('/auth/login', async (req, res) => {
        try {
            await ensureDatabase();
            const identifier = String(req.body?.identifier || '').trim(), password = String(req.body?.password || '');
            if (!identifier || !password) return res.status(400).json({ success: false, error: 'أدخل البريد أو رقم الهاتف وكلمة المرور.' });
            const email = identifier.includes('@') ? normalizeEmail(identifier) : '';
            const phone = email ? '' : normalizePhone(identifier);
            if (!email && !phone) return res.status(400).json({ success: false, error: 'صيغة البريد أو الهاتف غير صحيحة.' });
            const found = await pool.query('SELECT id,public_id,email,phone,password_hash,display_name,age,gender,bio,avatar_data,created_at FROM auth_users WHERE ' + (email ? 'email=$1' : 'phone=$1') + ' LIMIT 1', [email || phone]);
            const user = found.rows[0];
            if (!user || !user.password_hash || !(await verifyPassword(password, user.password_hash)))
                return res.status(401).json({ success: false, error: 'بيانات الدخول غير صحيحة.' });
            const client = await pool.connect();
            try {
                await client.query('BEGIN');
                const token = await createSession(client, user.id);
                await client.query('COMMIT');
                return res.json({ success: true, token, user: publicUser(user) });
            } catch (error) { await client.query('ROLLBACK'); throw error; }
            finally { client.release(); }
        } catch (error) {
            console.error('Auth login error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تسجيل الدخول حالياً.' });
        }
    });

    app.post('/auth/reset-password', async (req, res) => {
        const { challengeId, code, password } = req.body || {};
        if (!validChallenge(challengeId, code) || !validPassword(password))
            return res.status(400).json({ success: false, error: 'أدخل رمزاً صحيحاً وكلمة مرور من 8 أحرف على الأقل.' });
        let client;
        try {
            await ensureDatabase();
            const encoded = await passwordHash(password);
            client = await pool.connect(); await client.query('BEGIN');
            const verified = await consumeCode(client, challengeId, code, 'reset');
            if (verified.error) { await client.query('ROLLBACK'); return res.status(400).json({ success: false, error: verified.error }); }
            const result = await client.query(
                'UPDATE auth_users SET password_hash=$1,updated_at=NOW() WHERE email=$2 RETURNING id,public_id,email,phone,display_name,age,gender,bio,avatar_data,created_at',
                [encoded, verified.email]);
            if (!result.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, error: 'الحساب غير موجود.' }); }
            const user = result.rows[0], token = await createSession(client, user.id);
            await client.query('COMMIT');
            return res.json({ success: true, token, user: publicUser(user) });
        } catch (error) {
            if (client) { try { await client.query('ROLLBACK'); } catch (_) {} }
            console.error('Auth reset-password error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تغيير كلمة المرور حالياً.' });
        } finally { if (client) client.release(); }
    });

    app.get('/auth/me', async (req, res) => {
        try {
            await ensureDatabase();
            const user = await findSession(req);
            if (!user) return res.status(401).json({ success: false, error: 'انتهت الجلسة. سجّل الدخول مجدداً.' });
            return res.json({ success: true, user: publicUser(user) });
        } catch (error) {
            console.error('Auth me error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تحميل الملف الشخصي.' });
        }
    });

    app.get('/auth/push/public-key', (req, res) => {
        if (!authPushConfigured || !AUTH_PUSH_PUBLIC_KEY) return res.status(503).json({ success: false, error: 'خدمة الإشعارات غير متاحة حالياً.' });
        return res.json({ publicKey: AUTH_PUSH_PUBLIC_KEY });
    });

    app.post('/auth/push/subscribe', async (req, res) => {
        try {
            await ensureDatabase(); const viewer=await findSession(req);
            if(!viewer)return res.status(401).json({success:false,error:'سجّل الدخول أولاً.'});
            const sub=req.body;
            if(!sub||typeof sub.endpoint!=='string'||!sub.endpoint.startsWith('https://')||sub.endpoint.length>2048||!sub.keys||typeof sub.keys.p256dh!=='string'||typeof sub.keys.auth!=='string'||sub.keys.p256dh.length>512||sub.keys.auth.length>512)return res.status(400).json({success:false,error:'بيانات اشتراك الإشعارات غير صالحة.'});
            const language=['ar','en','tr','ru'].includes(sub.language)?sub.language:'ar';
            await pool.query('INSERT INTO auth_push_subscriptions (user_id,endpoint,subscription,language) VALUES ($1,$2,$3::jsonb,$4) ON CONFLICT (endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,subscription=EXCLUDED.subscription,language=EXCLUDED.language,updated_at=NOW()',[viewer.id,sub.endpoint,JSON.stringify(sub),language]);
            return res.json({success:true,message:'تم تفعيل إشعارات الحساب على هذا الجهاز.'});
        } catch(error) { console.error('Auth push subscribe error:',error.message); return res.status(503).json({success:false,error:'تعذر تفعيل إشعارات الحساب حالياً.'}); }
    });

    app.delete('/auth/push/subscribe', async (req, res) => {
        try {
            await ensureDatabase(); const viewer=await findSession(req);
            if(!viewer)return res.status(401).json({success:false,error:'سجّل الدخول أولاً.'});
            const endpoint=String(req.body?.endpoint||'');
            if(!endpoint.startsWith('https://')||endpoint.length>2048)return res.status(400).json({success:false,error:'عنوان الاشتراك غير صالح.'});
            await pool.query('DELETE FROM auth_push_subscriptions WHERE user_id=$1 AND endpoint=$2',[viewer.id,endpoint]);
            return res.json({success:true});
        } catch(error) { console.error('Auth push unsubscribe error:',error.message); return res.status(503).json({success:false,error:'تعذر إيقاف إشعارات الحساب حالياً.'}); }
    });

    app.post('/auth/profile', async (req, res) => {
        try {
            await ensureDatabase();
            const user = await findSession(req);
            if (!user) return res.status(401).json({ success: false, error: 'انتهت الجلسة. سجّل الدخول مجدداً.' });
            let privacy = user.privacy && typeof user.privacy === 'object' ? user.privacy : { ...DEFAULT_PROFILE_PRIVACY };
            if (Object.prototype.hasOwnProperty.call(req.body || {}, 'privacy')) {
                const incoming = req.body.privacy;
                if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming))
                    return res.status(400).json({ success: false, error: 'إعدادات الخصوصية غير صالحة.' });
                const allowed = ['public', 'friends', 'private'];
                for (const field of PROFILE_PRIVACY_FIELDS) {
                    if (!allowed.includes(incoming[field]))
                        return res.status(400).json({ success: false, error: 'اختر خصوصية صحيحة لكل معلومة.' });
                }
                privacy = Object.fromEntries(PROFILE_PRIVACY_FIELDS.map(field => [field, incoming[field]]));
            }
            const rawPhone = String(req.body?.phone || '').trim(), phone = rawPhone ? normalizePhone(rawPhone) : null;
            if (rawPhone && !phone) return res.status(400).json({ success: false, error: 'اكتب رقم الهاتف بالصيغة الدولية مثل +963 أو +90.' });
            const displayName = String(req.body?.displayName || '').trim().slice(0, 50);
            const bio = String(req.body?.bio || '').trim().slice(0, 160);
            const rawAge = String(req.body?.age ?? '').trim(), age = rawAge ? Number(rawAge) : null;
            if (rawAge && (!Number.isInteger(age) || age < 13 || age > 120)) return res.status(400).json({ success: false, error: 'العمر يجب أن يكون بين 13 و120 سنة.' });
            const gender = String(req.body?.gender || '');
            if (gender && !['male', 'female', 'prefer_not_say'].includes(gender)) return res.status(400).json({ success: false, error: 'اختر قيمة صحيحة للجنس.' });
            let avatarData, coverData;
            if (Object.prototype.hasOwnProperty.call(req.body || {}, 'coverData')) {
                coverData = String(req.body.coverData || '');
                if (coverData) {
                    const match = coverData.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
                    if (!match) return res.status(400).json({ success: false, error: 'صورة الغلاف يجب أن تكون JPG أو PNG أو WEBP.' });
                    const bytes = Buffer.from(match[2], 'base64');
                    if (!bytes.length || bytes.length > 1200 * 1024) return res.status(413).json({ success: false, error: 'حجم صورة الغلاف كبير. اختر صورة أصغر.' });
                    coverData = 'data:image/' + match[1].toLowerCase() + ';base64,' + bytes.toString('base64');
                }
            }
            if (Object.prototype.hasOwnProperty.call(req.body || {}, 'avatarData')) {
                avatarData = String(req.body.avatarData || '');
                if (avatarData) {
                    const match = avatarData.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
                    if (!match) return res.status(400).json({ success: false, error: 'الصورة يجب أن تكون JPG أو PNG أو WEBP.' });
                    const bytes = Buffer.from(match[2], 'base64');
                    if (!bytes.length || bytes.length > 350 * 1024) return res.status(413).json({ success: false, error: 'حجم الصورة كبير. اختر صورة أصغر.' });
                    avatarData = 'data:image/' + match[1].toLowerCase() + ';base64,' + bytes.toString('base64');
                }
            }
            const result = await pool.query(
                'UPDATE auth_users SET phone=$1,display_name=$2,age=$3,gender=$4,bio=$5,' +
                'avatar_data=COALESCE($6,avatar_data),cover_data=COALESCE($7,cover_data),privacy=$8::jsonb,updated_at=NOW() WHERE id=$9 ' +
                'RETURNING id,public_id,email,phone,display_name,age,gender,bio,avatar_data,cover_data,privacy,created_at',
                [phone, displayName || null, age, gender || null, bio || null, avatarData === undefined ? null : (avatarData || null), coverData === undefined ? null : (coverData || null), JSON.stringify(privacy), user.id]
            );
            return res.json({ success: true, user: publicUser(result.rows[0]) });
        } catch (error) {
            if (error.code === '23505') return res.status(409).json({ success: false, error: 'رقم الهاتف مرتبط بحساب آخر.' });
            console.error('Auth profile error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر حفظ الملف الشخصي.' });
        }
    });

    app.get('/auth/public-profile/:publicId', async (req, res) => {
        try {
            await ensureDatabase();
            const publicId = String(req.params.publicId || '').trim();
            if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(publicId))
                return res.status(400).json({ success: false, error: 'رابط الملف الشخصي غير صالح.' });
            const found = await pool.query(
                'SELECT id,public_id,email,phone,display_name,age,gender,bio,avatar_data,privacy,created_at FROM auth_users WHERE public_id=$1 LIMIT 1',
                [publicId]);
            const target = found.rows[0];
            if (!target) return res.status(404).json({ success: false, error: 'هذا الحساب غير موجود.' });
            const viewer = await findSession(req);
            const isSelf = !!viewer && String(viewer.id) === String(target.id);
            let relationship = isSelf ? 'self' : 'none';
            let isFriend = false;
            if (viewer && !isSelf) {
                const rel = await pool.query(
                    'SELECT requester_id,recipient_id,status FROM auth_friend_requests WHERE (requester_id=$1 AND recipient_id=$2) OR (requester_id=$2 AND recipient_id=$1) ORDER BY CASE WHEN status=\'accepted\' THEN 0 WHEN status=\'pending\' THEN 1 ELSE 2 END LIMIT 1',
                    [viewer.id, target.id]);
                if (rel.rows[0]) {
                    const row = rel.rows[0];
                    if (row.status === 'accepted') { relationship = 'friends'; isFriend = true; }
                    else if (row.status === 'pending') relationship = String(row.requester_id) === String(viewer.id) ? 'request_sent' : 'request_received';
                }
            }
            const privacy = target.privacy && typeof target.privacy === 'object' ? target.privacy : DEFAULT_PROFILE_PRIVACY;
            const visible = field => isSelf || privacy[field] === 'public' || (privacy[field] === 'friends' && isFriend);
            const count = await pool.query(
                'SELECT COUNT(*)::int AS count FROM auth_friend_requests WHERE status=\'accepted\' AND (requester_id=$1 OR recipient_id=$1)', [target.id]);
            return res.json({ success: true, profile: {
                publicId: target.public_id,
                displayName: visible('displayName') ? (target.display_name || 'مستخدم لوحة التسعير') : 'مستخدم لوحة التسعير',
                age: visible('age') && target.age != null ? target.age : '',
                gender: visible('gender') ? (target.gender || '') : '',
                bio: visible('bio') ? (target.bio || '') : '',
                avatarData: visible('avatar') ? (target.avatar_data || '') : '',
                email: visible('email') ? target.email : '',
                phone: visible('phone') ? (target.phone || '') : '',
                friendsCount: Number(count.rows[0]?.count || 0),
                relationship,
                isSelf
            }});
        } catch (error) {
            console.error('Auth public-profile error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تحميل الملف الشخصي.' });
        }
    });

    app.post('/auth/friend-requests/:publicId', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً لإضافة صديق.' });
            const publicId = String(req.params.publicId || '').trim();
            if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(publicId))
                return res.status(400).json({ success: false, error: 'رمز الحساب غير صالح.' });
            const target = await pool.query('SELECT id FROM auth_users WHERE public_id=$1 LIMIT 1', [publicId]);
            if (!target.rows[0]) return res.status(404).json({ success: false, error: 'هذا الحساب غير موجود.' });
            const targetId = target.rows[0].id;
            if (String(targetId) === String(viewer.id)) return res.status(400).json({ success: false, error: 'لا يمكنك إضافة حسابك كصديق.' });
            const existing = await pool.query(
                'SELECT id,requester_id,recipient_id,status FROM auth_friend_requests WHERE (requester_id=$1 AND recipient_id=$2) OR (requester_id=$2 AND recipient_id=$1) ORDER BY CASE WHEN status=\'accepted\' THEN 0 WHEN status=\'pending\' THEN 1 ELSE 2 END LIMIT 1',
                [viewer.id, targetId]);
            if (existing.rows[0]) {
                const row = existing.rows[0];
                if (row.status === 'accepted') return res.json({ success: true, relationship: 'friends', message: 'أنتما صديقان بالفعل.' });
                if (row.status === 'pending') return res.json({ success: true, relationship: String(row.requester_id) === String(viewer.id) ? 'request_sent' : 'request_received', message: String(row.requester_id) === String(viewer.id) ? 'طلب الصداقة مرسل مسبقاً.' : 'هذا الشخص أرسل لك طلب صداقة بالفعل.' });
            }
            const inserted = await pool.query(
                'INSERT INTO auth_friend_requests (requester_id,recipient_id,status) VALUES ($1,$2,\'pending\') ON CONFLICT (requester_id,recipient_id) DO UPDATE SET status=\'pending\',updated_at=NOW() WHERE auth_friend_requests.status=\'rejected\' RETURNING id',
                [viewer.id, targetId]);
            if (!inserted.rows.length) return res.status(409).json({ success: false, error: 'يوجد طلب صداقة سابق.' });
            const sender=await pool.query('SELECT display_name,privacy FROM auth_users WHERE id=$1 LIMIT 1',[viewer.id]);
            const senderName=sender.rows[0]?.privacy?.displayName==='public'?(sender.rows[0]?.display_name||'مستخدم جديد'):'أحد المستخدمين';
            sendAuthPush(targetId,{title:'طلب صداقة جديد 👥',body:senderName+' أرسل لك طلب صداقة.',tag:'al-ittihad-friend-'+inserted.rows[0].id}).catch(error=>console.error('Friend request push error:',error.message));
            return res.json({ success: true, relationship: 'request_sent', message: 'تم إرسال طلب الصداقة.' });
        } catch (error) {
            console.error('Auth friend request error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر إرسال طلب الصداقة حالياً.' });
        }
    });

    app.get('/auth/friend-requests', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً.' });
            const result = await pool.query(
                'SELECT r.id,r.created_at,u.public_id,u.display_name,u.privacy FROM auth_friend_requests r JOIN auth_users u ON u.id=r.requester_id WHERE r.recipient_id=$1 AND r.status=\'pending\' ORDER BY r.created_at DESC LIMIT 100',
                [viewer.id]);
            return res.json({ success: true, requests: result.rows.map(row => ({ id: row.id, publicId: row.public_id, displayName: row.privacy?.displayName === 'public' ? (row.display_name || 'مستخدم لوحة التسعير') : 'مستخدم لوحة التسعير', createdAt: row.created_at })) });
        } catch (error) {
            console.error('Auth friend requests list error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تحميل طلبات الصداقة.' });
        }
    });

    app.post('/auth/friend-requests/:requestId/respond', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً.' });
            const requestId = Number(req.params.requestId), action = String(req.body?.action || '');
            if (!Number.isSafeInteger(requestId) || requestId <= 0 || !['accept', 'reject'].includes(action))
                return res.status(400).json({ success: false, error: 'طلب غير صالح.' });
            const status = action === 'accept' ? 'accepted' : 'rejected';
            const result = await pool.query(
                'UPDATE auth_friend_requests SET status=$1,updated_at=NOW() WHERE id=$2 AND recipient_id=$3 AND status=\'pending\' RETURNING id',
                [status, requestId, viewer.id]);
            if (!result.rows.length) return res.status(404).json({ success: false, error: 'طلب الصداقة غير موجود أو تمت معالجته.' });
            return res.json({ success: true, relationship: status === 'accepted' ? 'friends' : 'none', message: status === 'accepted' ? 'تم قبول طلب الصداقة.' : 'تم رفض طلب الصداقة.' });
        } catch (error) {
            console.error('Auth friend request response error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تحديث طلب الصداقة.' });
        }
    });

    app.get('/auth/friends', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً.' });
            const result = await pool.query(
                'SELECT u.public_id,u.display_name,u.privacy FROM auth_friend_requests r JOIN auth_users u ON u.id=CASE WHEN r.requester_id=$1 THEN r.recipient_id ELSE r.requester_id END WHERE r.status=\'accepted\' AND (r.requester_id=$1 OR r.recipient_id=$1) ORDER BY u.display_name NULLS LAST LIMIT 200',
                [viewer.id]);
            return res.json({ success: true, friends: result.rows.map(row => ({ publicId: row.public_id, displayName: row.privacy?.displayName === 'private' ? 'مستخدم لوحة التسعير' : (row.display_name || 'مستخدم لوحة التسعير') })) });
        } catch (error) {
            console.error('Auth friends list error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تحميل قائمة الأصدقاء.' });
        }
    });


    app.delete('/auth/friends/:publicId', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً.' });
            const publicId = String(req.params.publicId || '').trim();
            if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(publicId))
                return res.status(400).json({ success: false, error: 'رمز الحساب غير صالح.' });
            const target = await pool.query('SELECT id FROM auth_users WHERE public_id=$1 LIMIT 1', [publicId]);
            if (!target.rows[0]) return res.status(404).json({ success: false, error: 'الحساب غير موجود.' });
            if (String(target.rows[0].id) === String(viewer.id))
                return res.status(400).json({ success: false, error: 'لا يمكنك إلغاء الصداقة مع حسابك.' });
            const removed = await pool.query(
                'DELETE FROM auth_friend_requests WHERE status=\'accepted\' AND ((requester_id=$1 AND recipient_id=$2) OR (requester_id=$2 AND recipient_id=$1)) RETURNING id',
                [viewer.id, target.rows[0].id]);
            if (!removed.rows.length) return res.status(404).json({ success: false, error: 'الصداقة غير موجودة أو أُلغيت مسبقاً.' });
            return res.json({ success: true, message: 'تم إلغاء الصداقة.' });
        } catch (error) {
            console.error('Auth unfriend error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر إلغاء الصداقة حالياً.' });
        }
    });


    app.get('/auth/conversations', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً.' });
            const result = await pool.query(
                'SELECT u.public_id,u.display_name,u.avatar_data,u.privacy,last.body AS last_message,last.created_at AS latest_at,COALESCE(unread.count,0)::int AS unread_count,' +
                '(SELECT EXISTS(SELECT 1 FROM auth_sessions s WHERE s.user_id=u.id AND s.revoked_at IS NULL AND s.expires_at>NOW() AND s.last_used_at>NOW()-INTERVAL \'60 seconds\')) AS is_online,' + '(SELECT MAX(s.last_used_at) FROM auth_sessions s WHERE s.user_id=u.id) AS last_seen_at ' +
                'FROM auth_friend_requests f ' +
                'JOIN auth_users u ON u.id=CASE WHEN f.requester_id=$1 THEN f.recipient_id ELSE f.requester_id END ' +
                'LEFT JOIN LATERAL (SELECT m.body,m.created_at FROM auth_messages m WHERE (m.sender_id=$1 AND m.recipient_id=u.id) OR (m.sender_id=u.id AND m.recipient_id=$1) ORDER BY m.id DESC LIMIT 1) last ON TRUE ' +
                'LEFT JOIN LATERAL (SELECT COUNT(*)::int AS count FROM auth_messages m WHERE m.sender_id=u.id AND m.recipient_id=$1 AND m.read_at IS NULL) unread ON TRUE ' +
                'WHERE f.status=\'accepted\' AND (f.requester_id=$1 OR f.recipient_id=$1) ' +
                'ORDER BY last.created_at DESC NULLS LAST,u.display_name NULLS LAST LIMIT 200',
                [viewer.id]);
            return res.json({ success: true, conversations: result.rows.map(row => ({ publicId: row.public_id, displayName: row.privacy?.displayName === 'private' ? 'مستخدم لوحة التسعير' : (row.display_name || 'مستخدم لوحة التسعير'), avatarData: (row.privacy?.avatar === 'public' || row.privacy?.avatar === 'friends') ? (row.avatar_data || '') : '', isOnline: !!row.is_online, lastSeenAt: row.last_seen_at, lastMessage: row.last_message || '', latestAt: row.latest_at, unreadCount: Number(row.unread_count || 0) })) });
        } catch (error) {
            console.error('Auth conversations list error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تحميل المحادثات حالياً.' });
        }
    });

    app.get('/auth/notifications', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً.' });
            // The signed-in recipient's app has polled notifications: mark incoming messages delivered, but not read.
            await pool.query('UPDATE auth_messages SET delivered_at=NOW() WHERE recipient_id=$1 AND delivered_at IS NULL AND read_at IS NULL', [viewer.id]);
            const [messages, requests] = await Promise.all([
                pool.query(
                    'SELECT u.public_id,u.display_name,u.privacy,COUNT(*)::int AS count,MAX(m.created_at) AS latest_at FROM auth_messages m JOIN auth_users u ON u.id=m.sender_id JOIN auth_friend_requests f ON f.status=\'accepted\' AND ((f.requester_id=m.sender_id AND f.recipient_id=m.recipient_id) OR (f.requester_id=m.recipient_id AND f.recipient_id=m.sender_id)) WHERE m.recipient_id=$1 AND m.read_at IS NULL GROUP BY u.id,u.public_id,u.display_name,u.privacy ORDER BY MAX(m.created_at) DESC LIMIT 100',
                    [viewer.id]),
                pool.query(
                    'SELECT r.id,u.public_id,u.display_name,u.privacy,r.created_at AS latest_at FROM auth_friend_requests r JOIN auth_users u ON u.id=r.requester_id WHERE r.recipient_id=$1 AND r.status=\'pending\' ORDER BY r.created_at DESC LIMIT 100',
                    [viewer.id])
            ]);
            const items = messages.rows.map(row => ({
                type: 'chat', publicId: row.public_id,
                displayName: row.privacy?.displayName === 'private' ? 'أحد أصدقائك' : (row.display_name || 'صديق'),
                count: Number(row.count || 0), latestAt: row.latest_at
            })).concat(requests.rows.map(row => ({
                type: 'friend', requestId: Number(row.id), publicId: row.public_id,
                displayName: row.privacy?.displayName === 'public' ? (row.display_name || 'مستخدم جديد') : 'مستخدم لوحة التسعير',
                count: 1, latestAt: row.latest_at
            }))).sort((a,b) => new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime());
            const unreadCount = items.reduce((sum,item) => sum + (item.type === 'chat' ? item.count : 1), 0);
            return res.json({ success: true, unreadCount, items });
        } catch (error) {
            console.error('Auth notifications summary error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تحميل الإشعارات حالياً.' });
        }
    });

    app.get('/auth/chat/:publicId', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً.' });
            const publicId = String(req.params.publicId || '').trim();
            if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(publicId))
                return res.status(400).json({ success: false, error: 'رمز الحساب غير صالح.' });
            const target = await pool.query('SELECT id,public_id,display_name,avatar_data,privacy,(SELECT EXISTS(SELECT 1 FROM auth_sessions s WHERE s.user_id=auth_users.id AND s.revoked_at IS NULL AND s.expires_at>NOW() AND s.last_used_at>NOW()-INTERVAL \'60 seconds\')) AS is_online,(SELECT MAX(s.last_used_at) FROM auth_sessions s WHERE s.user_id=auth_users.id) AS last_seen_at FROM auth_users WHERE public_id=$1 LIMIT 1', [publicId]);
            if (!target.rows[0]) return res.status(404).json({ success: false, error: 'الحساب غير موجود.' });
            const peer = target.rows[0];
            if (String(peer.id) === String(viewer.id)) return res.status(400).json({ success: false, error: 'لا يمكن فتح دردشة مع حسابك.' });
            const friendship = await pool.query(
                'SELECT 1 FROM auth_friend_requests WHERE status=\'accepted\' AND ((requester_id=$1 AND recipient_id=$2) OR (requester_id=$2 AND recipient_id=$1)) LIMIT 1',
                [viewer.id, peer.id]);
            if (!friendship.rows.length) return res.status(403).json({ success: false, error: 'الدردشة متاحة للأصدقاء فقط.' });
            const after = Math.max(0, Math.min(Number.parseInt(req.query.after || '0', 10) || 0, Number.MAX_SAFE_INTEGER));
            await pool.query('UPDATE auth_messages SET delivered_at=NOW() WHERE sender_id=$1 AND recipient_id=$2 AND delivered_at IS NULL', [peer.id, viewer.id]);
            const result = after
                ? await pool.query(
                    'SELECT m.id,m.sender_id,m.body,m.created_at,m.delivered_at,m.read_at,m.reply_to_id,s.public_id AS sender_public_id,rm.body AS reply_body,rm.sender_id AS reply_sender_id FROM auth_messages m JOIN auth_users s ON s.id=m.sender_id LEFT JOIN auth_messages rm ON rm.id=m.reply_to_id WHERE ((m.sender_id=$1 AND m.recipient_id=$2) OR (m.sender_id=$2 AND m.recipient_id=$1)) AND m.id>$3 ORDER BY m.id ASC LIMIT 100',
                    [viewer.id, peer.id, after])
                : await pool.query(
                    'SELECT * FROM (SELECT m.id,m.sender_id,m.body,m.created_at,m.delivered_at,m.read_at,m.reply_to_id,s.public_id AS sender_public_id,rm.body AS reply_body,rm.sender_id AS reply_sender_id FROM auth_messages m JOIN auth_users s ON s.id=m.sender_id LEFT JOIN auth_messages rm ON rm.id=m.reply_to_id WHERE (m.sender_id=$1 AND m.recipient_id=$2) OR (m.sender_id=$2 AND m.recipient_id=$1) ORDER BY m.id DESC LIMIT 100) recent ORDER BY id ASC',
                    [viewer.id, peer.id]);
            await pool.query(
                'UPDATE auth_messages SET read_at=NOW() WHERE sender_id=$1 AND recipient_id=$2 AND read_at IS NULL',
                [peer.id, viewer.id]);
            const readResult = await pool.query(
                'SELECT id FROM auth_messages WHERE sender_id=$1 AND recipient_id=$2 AND read_at IS NOT NULL ORDER BY id DESC LIMIT 100',
                [viewer.id, peer.id]);
            const deliveredResult = await pool.query(
                'SELECT id FROM auth_messages WHERE sender_id=$1 AND recipient_id=$2 AND delivered_at IS NOT NULL ORDER BY id DESC LIMIT 100',
                [viewer.id, peer.id]);
            await pool.query('UPDATE auth_messages SET read_at=NOW() WHERE sender_id=$1 AND recipient_id=$2 AND read_at IS NULL', [peer.id, viewer.id]);
            return res.json({
                success: true,
                peer: { publicId: peer.public_id, displayName: peer.privacy?.displayName === 'private' ? 'مستخدم لوحة التسعير' : (peer.display_name || 'مستخدم لوحة التسعير'), isOnline: !!peer.is_online, avatarData: (peer.privacy?.avatar === 'public' || peer.privacy?.avatar === 'friends') ? (peer.avatar_data || '') : '' },
                readMessageIds: readResult.rows.map(row => Number(row.id)),
                deliveredMessageIds: deliveredResult.rows.map(row => Number(row.id)),
                messages: result.rows.map(row => ({ id: Number(row.id), text: row.body, senderPublicId: row.sender_public_id, mine: String(row.sender_id) === String(viewer.id), createdAt: row.created_at, delivered: !!row.delivered_at, read: !!row.read_at, replyTo: row.reply_to_id ? { id: Number(row.reply_to_id), text: row.reply_body || '', mine: String(row.reply_sender_id) === String(viewer.id) } : null }))
            });
        } catch (error) {
            console.error('Auth chat read error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تحميل المحادثة حالياً.' });
        }
    });

    app.post('/auth/chat/:publicId', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً.' });
            const publicId = String(req.params.publicId || '').trim();
            if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(publicId))
                return res.status(400).json({ success: false, error: 'رمز الحساب غير صالح.' });
            const body = String(req.body?.text || '').trim();
            const replyToId = req.body?.replyToId == null ? null : Number.parseInt(req.body.replyToId, 10);
            if (!body || body.length > 2000) return res.status(400).json({ success: false, error: 'الرسالة مطلوبة ويجب ألا تتجاوز 2000 حرف.' });
            const target = await pool.query('SELECT id FROM auth_users WHERE public_id=$1 LIMIT 1', [publicId]);
            if (!target.rows[0]) return res.status(404).json({ success: false, error: 'الحساب غير موجود.' });
            const peerId = target.rows[0].id;
            if (String(peerId) === String(viewer.id)) return res.status(400).json({ success: false, error: 'لا يمكنك مراسلة نفسك.' });
            const friendship = await pool.query(
                'SELECT 1 FROM auth_friend_requests WHERE status=\'accepted\' AND ((requester_id=$1 AND recipient_id=$2) OR (requester_id=$2 AND recipient_id=$1)) LIMIT 1',
                [viewer.id, peerId]);
            if (!friendship.rows.length) return res.status(403).json({ success: false, error: 'لا يمكن إرسال رسالة إلا إلى صديق.' });
            let replyToMessage = null;
            if (replyToId !== null) {
                if (!Number.isSafeInteger(replyToId) || replyToId <= 0) return res.status(400).json({ success: false, error: 'الرسالة المراد الرد عليها غير صالحة.' });
                const replyResult = await pool.query('SELECT id,body,sender_id,recipient_id FROM auth_messages WHERE id=$1 LIMIT 1', [replyToId]);
                const original = replyResult.rows[0];
                if (!original || !((String(original.sender_id)===String(viewer.id)&&String(original.recipient_id)===String(peerId))||(String(original.sender_id)===String(peerId)&&String(original.recipient_id)===String(viewer.id)))) return res.status(400).json({ success: false, error: 'لا يمكن الرد على هذه الرسالة.' });
                replyToMessage = original;
            }
            const rate = await pool.query(
                'SELECT COUNT(*)::int AS count FROM auth_messages WHERE sender_id=$1 AND created_at>NOW()-INTERVAL \'1 minute\'', [viewer.id]);
            if (Number(rate.rows[0]?.count || 0) >= 60) return res.status(429).json({ success: false, error: 'أرسلت رسائل كثيرة، انتظر دقيقة ثم حاول مجدداً.' });
            const inserted = await pool.query(
                'INSERT INTO auth_messages (sender_id,recipient_id,body,reply_to_id) VALUES ($1,$2,$3,$4) RETURNING id,created_at',
                [viewer.id, peerId, body, replyToId]);
            const sender=await pool.query('SELECT public_id,display_name,avatar_data,privacy FROM auth_users WHERE id=$1 LIMIT 1',[viewer.id]);
            const senderName=sender.rows[0]?.privacy?.displayName==='public'?(sender.rows[0]?.display_name||'صديقك'):'أحد أصدقائك';
            const unread=await pool.query('SELECT COUNT(*)::int AS count FROM auth_messages WHERE sender_id=$1 AND recipient_id=$2 AND read_at IS NULL',[viewer.id,peerId]);
            const unreadCount=Math.max(1,Number(unread.rows[0]?.count||0));
            const avatar=sender.rows[0]?.privacy?.avatar==='public'?String(sender.rows[0]?.avatar_data||''):'';
            const avatarIcon=/^https:\/\//i.test(avatar)?avatar:(avatar.startsWith('data:image/')&&avatar.length<=1400?avatar:'');
            const preview=body.length>140?body.slice(0,137)+'…':body;
            sendAuthPush(peerId,{title:senderName+' 💬',body:preview+(unreadCount>1?' · '+unreadCount+' رسائل جديدة':''),icon:avatarIcon,tag:'al-ittihad-chat-'+peerId+'-'+viewer.id,type:'chat',renotify:true,url:'https://alittihad1977.github.io/pricing-server/asd.html?chat='+encodeURIComponent(sender.rows[0]?.public_id||'')}).catch(error=>console.error('Chat push error:',error.message));
            return res.json({ success: true, message: { id: Number(inserted.rows[0].id), text: body, mine: true, delivered: false, read: false, replyTo: replyToMessage ? { id: Number(replyToMessage.id), text: replyToMessage.body, mine: String(replyToMessage.sender_id) === String(viewer.id) } : null, createdAt: inserted.rows[0].created_at } });
        } catch (error) {
            console.error('Auth chat send error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر إرسال الرسالة حالياً.' });
        }
    });

    app.post('/auth/change-password', async (req, res) => {
        try {
            await ensureDatabase();
            const user = await findSession(req);
            if (!user) return res.status(401).json({ success: false, error: 'انتهت الجلسة. سجّل الدخول مجدداً.' });
            const oldPassword = String(req.body?.oldPassword || ''), newPassword = String(req.body?.newPassword || '');
            if (!validPassword(newPassword)) return res.status(400).json({ success: false, error: 'كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.' });
            const found = await pool.query('SELECT password_hash FROM auth_users WHERE id=$1', [user.id]);
            if (!found.rows[0]) return res.status(404).json({ success: false, error: 'الحساب غير موجود.' });
            if (found.rows[0].password_hash && !(await verifyPassword(oldPassword, found.rows[0].password_hash)))
                return res.status(400).json({ success: false, error: 'كلمة المرور الحالية غير صحيحة.' });
            if (!found.rows[0].password_hash && oldPassword)
                return res.status(400).json({ success: false, error: 'اترك خانة كلمة المرور الحالية فارغة لأنها أول مرة.' });
            const encoded = await passwordHash(newPassword);
            await pool.query('UPDATE auth_users SET password_hash=$1,updated_at=NOW() WHERE id=$2', [encoded, user.id]);
            return res.json({ success: true });
        } catch (error) {
            console.error('Auth change-password error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تغيير كلمة المرور حالياً.' });
        }
    });

    app.post('/auth/logout', async (req, res) => {
        try {
            await ensureDatabase();
            const token = getBearer(req);
            if (token) await pool.query('UPDATE auth_sessions SET revoked_at=NOW() WHERE token_hash=$1 AND revoked_at IS NULL', [hash(token)]);
            return res.json({ success: true });
        } catch (error) {
            console.error('Auth logout error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تسجيل الخروج من الخادم.' });
        }
    });

    ensureDatabase().then(() => console.log('Auth database is ready'))
        .catch(error => console.error('Auth database initialization failed:', error.message));

    // Friends map: explicit opt-in; only accepted friends can read the latest shared point.
    app.get('/auth/map/friends', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول لعرض خريطة الأصدقاء.' });
            const own = await pool.query('SELECT enabled,expires_at FROM auth_friend_location_shares WHERE user_id=$1 LIMIT 1', [viewer.id]);
            const ownRow = own.rows[0];
            const ownActive = !!(ownRow && ownRow.enabled && (!ownRow.expires_at || new Date(ownRow.expires_at).getTime() > Date.now()));
            if (ownRow?.enabled && !ownActive) {
                await pool.query('UPDATE auth_friend_location_shares SET enabled=FALSE,updated_at=NOW() WHERE user_id=$1', [viewer.id]);
                await pool.query('DELETE FROM auth_friend_locations WHERE user_id=$1', [viewer.id]);
            }
            const result = await pool.query(
                'SELECT u.public_id,u.display_name,u.avatar_data,u.privacy,l.lat,l.lng,l.updated_at ' +
                'FROM auth_friend_requests f JOIN auth_users u ON u.id=CASE WHEN f.requester_id=$1 THEN f.recipient_id ELSE f.requester_id END ' +
                'JOIN auth_friend_location_shares s ON s.user_id=u.id AND s.enabled=TRUE AND (s.expires_at IS NULL OR s.expires_at>NOW()) ' +
                'JOIN auth_friend_locations l ON l.user_id=u.id ' +
                'WHERE f.status=\'accepted\' AND (f.requester_id=$1 OR f.recipient_id=$1) ORDER BY l.updated_at DESC LIMIT 200', [viewer.id]);
            return res.json({ success: true, sharing: ownActive, expiresAt: ownActive ? ownRow.expires_at : null,
                friends: result.rows.map(row => ({ publicId: row.public_id,
                    displayName: row.privacy?.displayName === 'private' ? 'صديق' : (row.display_name || 'صديق'),
                    avatarData: ['public','friends'].includes(row.privacy?.avatar) ? (row.avatar_data || '') : '',
                    lat: Number(row.lat), lng: Number(row.lng), updatedAt: row.updated_at })) });
        } catch (error) {
            console.error('Friends map GET error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تحميل خريطة الأصدقاء حالياً.' });
        }
    });

    app.post('/auth/map/share', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً.' });
            if (req.body?.enabled !== true) {
                await pool.query('DELETE FROM auth_friend_locations WHERE user_id=$1', [viewer.id]);
                await pool.query('DELETE FROM auth_friend_location_shares WHERE user_id=$1', [viewer.id]);
                return res.json({ success: true, sharing: false, message: 'تم إيقاف مشاركة موقعك وحذف آخر موقع محفوظ.' });
            }
            const duration = Number(req.body?.durationMinutes);
            if (![15,60,0].includes(duration)) return res.status(400).json({ success: false, error: 'مدة المشاركة غير صالحة.' });
            const saved = await pool.query(
                'INSERT INTO auth_friend_location_shares (user_id,enabled,expires_at,updated_at) VALUES ($1,TRUE,$2,NOW()) ' +
                'ON CONFLICT (user_id) DO UPDATE SET enabled=TRUE,expires_at=EXCLUDED.expires_at,updated_at=NOW() RETURNING expires_at',
                [viewer.id, duration ? new Date(Date.now()+duration*60000) : null]);
            await pool.query('DELETE FROM auth_friend_locations WHERE user_id=$1', [viewer.id]);
            return res.json({ success: true, sharing: true, expiresAt: saved.rows[0].expires_at, message: 'تم تفعيل مشاركة الموقع مع أصدقائك المقبولين.' });
        } catch (error) {
            console.error('Friends map share error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تغيير إعداد مشاركة الموقع.' });
        }
    });

    app.post('/auth/map/location', async (req, res) => {
        try {
            await ensureDatabase();
            const viewer = await findSession(req);
            if (!viewer) return res.status(401).json({ success: false, error: 'سجّل الدخول أولاً.' });
            const lat = Number(req.body?.lat), lng = Number(req.body?.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180)
                return res.status(400).json({ success: false, error: 'إحداثيات الموقع غير صالحة.' });
            const allowed = await pool.query('SELECT 1 FROM auth_friend_location_shares WHERE user_id=$1 AND enabled=TRUE AND (expires_at IS NULL OR expires_at>NOW()) LIMIT 1', [viewer.id]);
            if (!allowed.rows.length) return res.status(403).json({ success: false, error: 'فعّل مشاركة موقعك أولاً.' });
            await pool.query('INSERT INTO auth_friend_locations (user_id,lat,lng,updated_at) VALUES ($1,$2,$3,NOW()) ON CONFLICT (user_id) DO UPDATE SET lat=EXCLUDED.lat,lng=EXCLUDED.lng,updated_at=NOW()', [viewer.id,lat,lng]);
            return res.json({ success: true, updatedAt: new Date().toISOString() });
        } catch (error) {
            console.error('Friends map location error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر تحديث موقعك.' });
        }
    });

}
module.exports = installAuth;
