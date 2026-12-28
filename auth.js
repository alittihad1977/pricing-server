const crypto = require('crypto');
const { Pool } = require('pg');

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
        'CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions (user_id, expires_at DESC);'
    );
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
        'SELECT u.id, u.email, u.phone, u.display_name, u.age, u.gender, u.bio, u.avatar_data, u.cover_data, u.privacy, u.created_at FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id ' +
        'WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>NOW() LIMIT 1', [hash(token)]);
    if (!result.rows.length) return null;
    pool.query('UPDATE auth_sessions SET last_used_at=NOW() WHERE token_hash=$1', [hash(token)]).catch(() => {});
    return result.rows[0];
}
function publicUser(user) {
    return { id: user.id, email: user.email, phone: user.phone || '', displayName: user.display_name || '', age: user.age == null ? '' : user.age, gender: user.gender || '', bio: user.bio || '', avatarData: user.avatar_data || '', coverData: user.cover_data || '', privacy: user.privacy && typeof user.privacy === 'object' ? user.privacy : { ...DEFAULT_PROFILE_PRIVACY }, createdAt: user.created_at };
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
                'WHERE auth_users.password_hash IS NULL RETURNING id,email,phone,display_name,age,gender,bio,avatar_data,created_at',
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
            const found = await pool.query('SELECT id,email,phone,password_hash,display_name,age,gender,bio,avatar_data,created_at FROM auth_users WHERE ' + (email ? 'email=$1' : 'phone=$1') + ' LIMIT 1', [email || phone]);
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
                'UPDATE auth_users SET password_hash=$1,updated_at=NOW() WHERE email=$2 RETURNING id,email,phone,display_name,age,gender,bio,avatar_data,created_at',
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
                    const match = coverData.match(/^data:image\\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
                    if (!match) return res.status(400).json({ success: false, error: 'صورة الغلاف يجب أن تكون JPG أو PNG أو WEBP.' });
                    const bytes = Buffer.from(match[2], 'base64');
                    if (!bytes.length || bytes.length > 350 * 1024) return res.status(413).json({ success: false, error: 'حجم صورة الغلاف كبير. اختر صورة أصغر.' });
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
                'RETURNING id,email,phone,display_name,age,gender,bio,avatar_data,cover_data,privacy,created_at',
                [phone, displayName || null, age, gender || null, bio || null, avatarData === undefined ? null : (avatarData || null), coverData === undefined ? null : (coverData || null), JSON.stringify(privacy), user.id]
            );
            return res.json({ success: true, user: publicUser(result.rows[0]) });
        } catch (error) {
            if (error.code === '23505') return res.status(409).json({ success: false, error: 'رقم الهاتف مرتبط بحساب آخر.' });
            console.error('Auth profile error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر حفظ الملف الشخصي.' });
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
}
module.exports = installAuth;
