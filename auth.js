const crypto = require('crypto');
const { Pool } = require('pg');

const DATABASE_URL = process.env.DATABASE_URL || '';
const OTP_SECRET = String(process.env.AUTH_OTP_SECRET || '');
const pool = DATABASE_URL ? new Pool({
    connectionString: DATABASE_URL,
    ssl: { rejectUnauthorized: true },
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
}) : null;

let dbReady = null;

async function initializeDatabase() {
    if (!pool) throw new Error('DATABASE_URL is not configured');
    await pool.query(
        'CREATE TABLE IF NOT EXISTS auth_users (' +
        'id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL UNIQUE, phone TEXT UNIQUE, ' +
        'created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());' +
        'CREATE TABLE IF NOT EXISTS auth_otp_challenges (' +
        'id UUID PRIMARY KEY, email TEXT, target_hash TEXT NOT NULL, code_hash TEXT NOT NULL, ' +
        'request_ip TEXT NOT NULL DEFAULT \'\', attempts INTEGER NOT NULL DEFAULT 0, ' +
        'expires_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), used_at TIMESTAMPTZ);' +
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

function hash(value) {
    return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function hashOtp(id, code) {
    if (Buffer.byteLength(OTP_SECRET, 'utf8') < 32) {
        throw new Error('AUTH_OTP_SECRET must contain at least 32 bytes');
    }
    return crypto.createHmac('sha256', OTP_SECRET)
        .update(id + ':' + code).digest('hex');
}

function safeEqual(a, b) {
    const left = Buffer.from(String(a));
    const right = Buffer.from(String(b));
    return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function normalizeEmail(value) {
    const email = String(value || '').trim().toLowerCase();
    return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

function normalizePhone(value) {
    let phone = String(value || '').trim().replace(/[\s().-]/g, '');
    if (phone.startsWith('00')) phone = '+' + phone.slice(2);
    if (!phone.startsWith('+') || !/^\+[1-9]\d{7,14}$/.test(phone)) return '';
    return phone;
}

function getClientIp(req) {
    return String(req.ip || '').slice(0, 100);
}

async function sendVerificationEmail(email, code) {
    const apiKey = String(process.env.BREVO_API_KEY || '').trim();
    const from = String(process.env.EMAIL_FROM || '').trim();
    const fromName = String(process.env.EMAIL_FROM_NAME || 'شركة الاتحاد').trim();

    if (!apiKey || !from) {
        throw new Error('Brevo API credentials or verified sender are not configured');
    }

    const subject = 'رمز التحقق - لوحة التسعير';
    const textContent = 'رمز التحقق الخاص بك هو: ' + code +
        '\\n\\nالرمز صالح لمدة 10 دقائق. لا تشاركه مع أي شخص.';
    const htmlContent = '<div dir="rtl" style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#102044">' +
        '<h2 style="color:#b58a16">شركة الاتحاد للصرافة والحوالات المالية</h2>' +
        '<p>رمز التحقق الخاص بك لتسجيل الدخول إلى لوحة التسعير:</p>' +
        '<div style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;padding:18px;background:#f4f6fa;border-radius:12px">' +
        code + '</div><p>الرمز صالح لمدة 10 دقائق، ولا تشاركه مع أي شخص.</p>' +
        '<p style="color:#68738a;font-size:13px">إذا لم تطلب هذا الرمز، يمكنك تجاهل الرسالة.</p></div>';

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
            'accept': 'application/json',
            'api-key': apiKey,
            'content-type': 'application/json'
        },
        body: JSON.stringify({
            sender: { name: fromName, email: from },
            to: [{ email }],
            subject,
            textContent,
            htmlContent
        })
    });

    const raw = await response.text();
    let result = {};
    try { result = raw ? JSON.parse(raw) : {}; } catch (_) {}
    if (!response.ok) {
        const detail = result.message || result.code || ('HTTP ' + response.status);
        throw new Error('Brevo email API failed: ' + detail);
    }
}

function getBearer(req) {
    const match = String(req.headers.authorization || '').match(/^Bearer\s+([a-f0-9]{64})$/i);
    return match ? match[1] : '';
}

async function findSession(req) {
    const token = getBearer(req);
    if (!token) return null;
    const result = await pool.query(
        'SELECT u.id, u.email, u.phone, u.created_at FROM auth_sessions s ' +
        'JOIN auth_users u ON u.id = s.user_id ' +
        'WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW() LIMIT 1',
        [hash(token)]
    );
    if (!result.rows.length) return null;
    pool.query('UPDATE auth_sessions SET last_used_at = NOW() WHERE token_hash = $1', [hash(token)]).catch(() => {});
    return result.rows[0];
}

function publicUser(user) {
    return { id: user.id, email: user.email, phone: user.phone || '', createdAt: user.created_at };
}

function installAuth(app) {
    app.post('/auth/request-code', async (req, res) => {
        try {
            await ensureDatabase();
            const identifier = String(req.body?.identifier || '').trim();
            if (!identifier || identifier.length > 254) {
                return res.status(400).json({ success: false, error: 'أدخل البريد الإلكتروني أو رقم الهاتف.' });
            }

            const isEmail = identifier.includes('@');
            const email = isEmail ? normalizeEmail(identifier) : '';
            const phone = isEmail ? '' : normalizePhone(identifier);
            if (isEmail && !email) return res.status(400).json({ success: false, error: 'صيغة البريد الإلكتروني غير صحيحة.' });
            if (!isEmail && !phone) return res.status(400).json({ success: false, error: 'اكتب رقم الهاتف بالصيغة الدولية مثل +963 أو +90.' });

            let destinationEmail = email;
            if (!isEmail) {
                const found = await pool.query('SELECT email FROM auth_users WHERE phone = $1 LIMIT 1', [phone]);
                destinationEmail = found.rows[0]?.email || null;
            }

            if (destinationEmail && (!process.env.BREVO_API_KEY || !process.env.EMAIL_FROM)) {
                return res.status(503).json({ success: false, error: 'خدمة إرسال البريد غير مهيأة حالياً.' });
            }

            const targetHash = hash((isEmail ? 'email:' + email : 'phone:' + phone));
            const ip = getClientIp(req);
            const limits = await pool.query(
                'SELECT COUNT(*) FILTER (WHERE target_hash = $1)::int AS target_count, ' +
                'COUNT(*) FILTER (WHERE request_ip = $2)::int AS ip_count ' +
                'FROM auth_otp_challenges WHERE created_at > NOW() - INTERVAL \'15 minutes\'',
                [targetHash, ip]
            );
            if (Number(limits.rows[0]?.target_count || 0) >= 3 || Number(limits.rows[0]?.ip_count || 0) >= 10) {
                return res.status(429).json({ success: false, error: 'طلبات كثيرة خلال وقت قصير. حاول بعد قليل.' });
            }

            const challengeId = crypto.randomUUID();
            const code = destinationEmail ? String(crypto.randomInt(100000, 1000000)) : '000000';
            await pool.query(
                'INSERT INTO auth_otp_challenges (id, email, target_hash, code_hash, request_ip, expires_at) ' +
                'VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL \'10 minutes\')',
                [challengeId, destinationEmail, targetHash, hashOtp(challengeId, code), ip]
            );

            if (destinationEmail) {
                try {
                    await sendVerificationEmail(destinationEmail, code);
                } catch (mailError) {
                    await pool.query('DELETE FROM auth_otp_challenges WHERE id = $1', [challengeId]);
                    console.error('Auth email delivery failed:', mailError.message);
                    return res.status(503).json({ success: false, error: 'تعذر إرسال رمز التحقق حالياً. تأكد من إعدادات البريد وحاول لاحقاً.' });
                }
            }

            return res.json({
                success: true,
                challengeId,
                message: 'إذا كان البريد مرتبطاً بحساب أو صالحاً للتسجيل، فسيصلك رمز التحقق خلال لحظات.'
            });
        } catch (error) {
            console.error('Auth request-code error:', error.message);
            return res.status(503).json({ success: false, error: 'خدمة الحسابات غير متاحة حالياً.' });
        }
    });

    app.post('/auth/verify-code', async (req, res) => {
        const challengeId = String(req.body?.challengeId || '');
        const code = String(req.body?.code || '').trim();
        if (!/^[0-9a-f-]{36}$/i.test(challengeId) || !/^\d{6}$/.test(code)) {
            return res.status(400).json({ success: false, error: 'رمز التحقق غير صحيح أو منتهي الصلاحية.' });
        }

        let client;
        try {
            await ensureDatabase();
            client = await pool.connect();
            await client.query('BEGIN');
            const challengeResult = await client.query(
                'SELECT * FROM auth_otp_challenges WHERE id = $1 AND used_at IS NULL AND expires_at > NOW() FOR UPDATE',
                [challengeId]
            );
            const challenge = challengeResult.rows[0];
            if (!challenge || !challenge.email || Number(challenge.attempts) >= 5) {
                await client.query('ROLLBACK');
                return res.status(400).json({ success: false, error: 'رمز التحقق غير صحيح أو منتهي الصلاحية.' });
            }

            if (!safeEqual(challenge.code_hash, hashOtp(challengeId, code))) {
                await client.query('UPDATE auth_otp_challenges SET attempts = attempts + 1 WHERE id = $1', [challengeId]);
                await client.query('COMMIT');
                return res.status(400).json({ success: false, error: 'رمز التحقق غير صحيح أو منتهي الصلاحية.' });
            }

            await client.query('UPDATE auth_otp_challenges SET used_at = NOW() WHERE id = $1', [challengeId]);
            const userResult = await client.query(
                'INSERT INTO auth_users (email) VALUES ($1) ' +
                'ON CONFLICT (email) DO UPDATE SET updated_at = NOW() ' +
                'RETURNING id, email, phone, created_at',
                [challenge.email]
            );
            const user = userResult.rows[0];
            const token = crypto.randomBytes(32).toString('hex');
            await client.query(
                'INSERT INTO auth_sessions (user_id, token_hash, expires_at) ' +
                'VALUES ($1, $2, NOW() + ($3 * INTERVAL \'1 day\'))',
                [user.id, hash(token), 30]
            );
            await client.query('COMMIT');
            return res.json({ success: true, token, user: publicUser(user) });
        } catch (error) {
            if (client) { try { await client.query('ROLLBACK'); } catch (_) {} }
            console.error('Auth verify-code error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر التحقق حالياً. حاول مرة أخرى.' });
        } finally {
            if (client) client.release();
        }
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
            const rawPhone = String(req.body?.phone || '').trim();
            const phone = rawPhone ? normalizePhone(rawPhone) : null;
            if (rawPhone && !phone) {
                return res.status(400).json({ success: false, error: 'اكتب رقم الهاتف بالصيغة الدولية مثل +963 أو +90.' });
            }
            const result = await pool.query(
                'UPDATE auth_users SET phone = $1, updated_at = NOW() WHERE id = $2 ' +
                'RETURNING id, email, phone, created_at',
                [phone, user.id]
            );
            return res.json({ success: true, user: publicUser(result.rows[0]) });
        } catch (error) {
            if (error.code === '23505') return res.status(409).json({ success: false, error: 'رقم الهاتف مرتبط بحساب آخر.' });
            console.error('Auth profile error:', error.message);
            return res.status(503).json({ success: false, error: 'تعذر حفظ الملف الشخصي.' });
        }
    });

    app.post('/auth/logout', async (req, res) => {
        try {
            await ensureDatabase();
            const token = getBearer(req);
            if (token) {
                await pool.query(
                    'UPDATE auth_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
                    [hash(token)]
                );
            }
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
