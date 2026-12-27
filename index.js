const TelegramBot = require('node-telegram-bot-api');
const express = require('express');
const cors = require('cors');
const Parser = require('rss-parser');
const webpush = require('web-push');
const crypto = require('crypto');

const app = express();

// Render runs behind one trusted proxy; use Express's sanitized client IP for auth rate limits.
app.set('trust proxy', 1);

app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '150mb' }));
app.use(express.text({ type: '*/*' }));

// Optional account system (public pricing endpoints remain available without login).
const installAuth = require('./auth');
installAuth(app);

/* =====================================================
   Telegram
   ===================================================== */

const token = process.env.TELEGRAM_BOT_TOKEN;

if (!token) {
    console.error('TELEGRAM_BOT_TOKEN is missing');
    process.exit(1);
}

const bot = new TelegramBot(token, {
    // Preview instances must not poll with the production bot token.
    polling: process.env.DISABLE_TELEGRAM_BOT !== 'true'
});

/* =====================================================
   RSS
   ===================================================== */

const parser = new Parser();

/* =====================================================
   آخر رسالة أسعار
   ===================================================== */

const PRICE_STORE_REPO = 'alittihad1977/pricing-server';
const PRICE_STORE_BRANCH = 'pricing-data';
const PRICE_STORE_PATH = 'latest-prices.json';
const PRICE_STORE_TOKEN = process.env.GITHUB_TOKEN || '';

let lastMessage = '';
let lastMessageUpdatedAt = null;
let priceHistory = [];
let priceWriteQueue = Promise.resolve();

async function priceStoreRequest(method, body) {
    if (!PRICE_STORE_TOKEN) throw new Error('GITHUB_TOKEN is missing for price persistence');
    const url = `https://api.github.com/repos/${PRICE_STORE_REPO}/contents/${PRICE_STORE_PATH}?ref=${PRICE_STORE_BRANCH}`;
    const response = await fetch(url, {
        method,
        headers: {
            Authorization: `Bearer ${PRICE_STORE_TOKEN}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'Al-Ittihad-Pricing-Server'
        },
        body: body ? JSON.stringify(body) : undefined
    });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch (_) {}
    if (!response.ok) {
        const error = new Error(data.message || `GitHub HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }
    return data;
}

async function loadPersistedPrices() {
    try {
        const data = await priceStoreRequest('GET');
        const decoded = Buffer.from(String(data.content || '').replace(/\s/g, ''), 'base64').toString('utf8');
        const saved = JSON.parse(decoded);
        if (saved && typeof saved.message === 'string' && saved.message.trim()) {
            lastMessage = saved.message;
            const parsedDate = new Date(saved.updatedAt);
            lastMessageUpdatedAt = Number.isNaN(parsedDate.getTime()) ? null : parsedDate.toISOString();
            priceHistory = Array.isArray(saved.history)
                ? saved.history.filter(item => item && typeof item.message === 'string' && item.updatedAt)
                : [];
            if (!priceHistory.length) {
                priceHistory = [{ message: saved.message, updatedAt: saved.updatedAt || new Date().toISOString() }];
            }
            console.log('تم تحميل آخر أسعار وسجل التحديثات من التخزين الدائم:', priceHistory.length);
        } else {
            console.log('لا توجد أسعار محفوظة حالياً؛ اللوحة ستنتظر رسالة أسعار جديدة');
        }
    } catch (error) {
        console.error('تعذر تحميل الأسعار المحفوظة:', error.message);
    }
}

const priceStoreReady = loadPersistedPrices();

function persistPriceMessage(message, updatedAt) {
    const write = async () => {
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                const current = await priceStoreRequest('GET');
                const saved = JSON.parse(Buffer.from(String(current.content || '').replace(/\s/g, ''), 'base64').toString('utf8') || '{}');
                const history = Array.isArray(saved.history) ? [...saved.history] : [];

                if (saved.message && saved.updatedAt &&
                    (!history.length || history[history.length - 1].message !== saved.message)) {
                    history.push({ message: saved.message, updatedAt: saved.updatedAt });
                }

                if (!history.length && saved.message) {
                    history.push({ message: saved.message, updatedAt: saved.updatedAt || updatedAt });
                }

                if (!history.length || history[history.length - 1].message !== message) {
                    history.push({ message, updatedAt });
                }

                const trimmedHistory = history.slice(-1000);
                const content = Buffer.from(JSON.stringify({
                    version: 2,
                    message,
                    updatedAt,
                    history: trimmedHistory
                }, null, 2), 'utf8').toString('base64');

                await priceStoreRequest('PUT', {
                    message: 'Save latest exchange prices and market history',
                    content,
                    sha: current.sha,
                    branch: PRICE_STORE_BRANCH
                });
                priceHistory = trimmedHistory;
                return;
            } catch (error) {
                if ((error.status === 409 || error.status === 422) && attempt < 3) continue;
                throw error;
            }
        }
    };
    priceWriteQueue = priceWriteQueue.then(write, write);
    return priceWriteQueue;
}

async function acceptPriceMessage(message) {
    await priceStoreReady;
    const updatedAt = new Date().toISOString();
    lastMessage = message;
    lastMessageUpdatedAt = updatedAt;
    await persistPriceMessage(message, updatedAt);
    return updatedAt;
}

/* =====================================================
   رابط لوحة الأسعار
   ===================================================== */

const PRICING_PAGE =
    'https://alittihad1977.github.io/pricing-server/asd.html';

/* =====================================================
   👥 الأجهزة المتصلة
   ===================================================== */

const onlineUsers = new Map();

const ONLINE_TIMEOUT = 60 * 1000;

app.get('/online', (req, res) => {

    res.setHeader(
        'Access-Control-Allow-Origin',
        '*'
    );

    res.setHeader(
        'Cache-Control',
        'no-store, no-cache, must-revalidate'
    );

    const userId =
        String(req.query.id || '').trim();

    if (!userId) {

        return res.status(400).json({
            success: false,
            error: 'User ID is required'
        });

    }

    onlineUsers.set(
        userId,
        Date.now()
    );

    const now =
        Date.now();

    for (
        const [id, lastSeen]
        of onlineUsers.entries()
    ) {

        if (
            now - lastSeen >
            ONLINE_TIMEOUT
        ) {

            onlineUsers.delete(id);

        }

    }

    res.json({
        success: true,
        online: onlineUsers.size
    });

});

setInterval(() => {

    const now =
        Date.now();

    for (
        const [id, lastSeen]
        of onlineUsers.entries()
    ) {

        if (
            now - lastSeen >
            ONLINE_TIMEOUT
        ) {

            onlineUsers.delete(id);

        }

    }

}, 30 * 1000);


/* =====================================================
   🔔 VAPID
   ===================================================== */

const VAPID_PUBLIC_KEY =
    (process.env.VAPID_PUBLIC_KEY || '')
        .trim()
        .replace(/^["']|["']$/g, '')
        .replace(/=+$/g, '');

const VAPID_PRIVATE_KEY =
    (process.env.VAPID_PRIVATE_KEY || '')
        .trim()
        .replace(/^["']|["']$/g, '')
        .replace(/=+$/g, '');

console.log(
    'VAPID_PUBLIC_KEY:',
    VAPID_PUBLIC_KEY
        ? 'موجود ✅'
        : 'غير موجود ❌'
);

console.log(
    'VAPID_PRIVATE_KEY:',
    VAPID_PRIVATE_KEY
        ? 'موجود ✅'
        : 'غير موجود ❌'
);

if (
    VAPID_PUBLIC_KEY &&
    VAPID_PRIVATE_KEY
) {

    try {

        webpush.setVapidDetails(
            'mailto:admin@pricing-server.com',
            VAPID_PUBLIC_KEY,
            VAPID_PRIVATE_KEY
        );

        console.log(
            'Web Push جاهز 🔔'
        );

    } catch (error) {

        console.error(
            'VAPID Error:',
            error.message
        );

    }

}


/* =====================================================
   الأجهزة المسجلة
   ===================================================== */

const PUSH_STORE_URL = (process.env.PUSH_STORE_URL || '').replace(/\/+$/, '');
const PUSH_STORE_TOKEN = process.env.PUSH_STORE_TOKEN || '';

let subscriptions = [];
let subscriptionsLoaded = false;
let subscriptionsLoadPromise = null;

async function pushStoreRequest(path, method = 'GET', body) {
    if (!PUSH_STORE_URL || !PUSH_STORE_TOKEN) throw new Error('Push storage is not configured');
    const response = await fetch(PUSH_STORE_URL + path, {
        method,
        headers: {
            Authorization: `Bearer ${PUSH_STORE_TOKEN}`,
            ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined
    });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch (_) {}
    if (!response.ok) {
        const error = new Error(data.error || `Push storage HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }
    return data;
}

async function loadPersistedSubscriptions() {
    try {
        const data = await pushStoreRequest('/subscriptions');
        subscriptions = Array.isArray(data.subscriptions) ? data.subscriptions.filter(item =>
            item && typeof item.endpoint === 'string' && item.endpoint.startsWith('https://') &&
            item.keys && typeof item.keys.p256dh === 'string' && typeof item.keys.auth === 'string'
        ) : [];
        subscriptionsLoaded = true;
        console.log('تم تحميل اشتراكات الإشعارات من التخزين الدائم:', subscriptions.length);
    } catch (error) {
        console.error('تعذر تحميل اشتراكات الإشعارات:', error.message);
    }
}

async function ensureSubscriptionsLoaded() {
    if (subscriptionsLoaded) return;
    if (!subscriptionsLoadPromise) {
        subscriptionsLoadPromise = loadPersistedSubscriptions().finally(() => {
            subscriptionsLoadPromise = null;
        });
    }
    await subscriptionsLoadPromise;
}

async function removePersistedSubscription(subscription) {
    if (!subscription || !subscription.endpoint) return;
    const id = crypto.createHash('sha256').update(subscription.endpoint).digest('hex');
    await pushStoreRequest('/subscriptions/' + id, 'DELETE');
}

/* =====================================================
   إرسال الإشعار
   ===================================================== */
async function sendPushNotification(message, testMode = false, customNotification = null) {
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
        console.error('لا يمكن إرسال الإشعار: مفاتيح VAPID غير موجودة');
        return { total: 0, sent: 0, failed: 0, error: 'VAPID keys unavailable' };
    }
    await ensureSubscriptionsLoaded();
    if (subscriptions.length === 0) {
        console.log('لا توجد أجهزة مسجلة للإشعارات');
        return { total: 0, sent: 0, failed: 0, error: 'No subscribed devices' };
    }
    const notificationData = {
        title: customNotification?.title || (testMode ? 'اختبار إشعارات شركة الاتحاد' : 'شركة الاتحاد 💰'),
        body: customNotification?.body || (testMode ? 'إذا وصلك هذا الإشعار فالنظام يعمل بنجاح 🔔' : 'تم تحديث أسعار الصرف 🔔'),
        icon: 'https://i.postimg.cc/wvrQMV5X/IMG-20250610-WA0000.png',
        badge: 'https://i.postimg.cc/wvrQMV5X/IMG-20250610-WA0000.png',
        tag: customNotification?.tag || (customNotification ? 'al-ittihad-admin-notice' : (testMode ? 'al-ittihad-push-test' : 'al-ittihad-prices')),
        renotify: true,
        requireInteraction: false,
        data: { url: customNotification?.url || PRICING_PAGE }
    };
    const payload = JSON.stringify(notificationData);
    let sent = 0;
    let failed = 0;
    const recipients = customNotification?.prayerKey
        ? subscriptions.filter(subscription =>
            !subscription.prayerAlerts ||
            subscription.prayerAlerts[customNotification.prayerKey] !== false
        )
        : [...subscriptions];
    const total = recipients.length;
    for (const subscription of recipients) {
        try {
            await webpush.sendNotification(subscription, payload);
            sent++;
            console.log('تم إرسال الإشعار بنجاح 🔔');
        } catch (error) {
            failed++;
            console.error('Push Error:', error.statusCode, error.message);
            if (error.statusCode === 404 || error.statusCode === 410) {
                subscriptions = subscriptions.filter(item => item.endpoint !== subscription.endpoint);
                try {
                    await removePersistedSubscription(subscription);
                    console.log('تم حذف اشتراك جهاز منتهي أو غير صالح');
                } catch (storageError) {
                    console.error('تعذر حذف الاشتراك المنتهي من التخزين:', storageError.message);
                }
            }
        }
    }
    console.log('نتيجة الإشعار:', { total, sent, failed });
    return { total, sent, failed };
}

/* =====================================================
   تنبيهات أذان الصلوات الخمس - حلب
   تعمل من الخادم حتى لو التطبيق مغلق
   ===================================================== */

const PRAYER_TIMEZONE = 'Asia/Damascus';
const PRAYER_API_LOCATION = { latitude: 36.2021, longitude: 37.1343 };
const PRAYER_PUSH_NAMES = [
    ['Fajr', 'الفجر'],
    ['Dhuhr', 'الظهر'],
    ['Asr', 'العصر'],
    ['Maghrib', 'المغرب'],
    ['Isha', 'العشاء']
];
let prayerPushSchedule = [];
let prayerPushLoadedAt = 0;
let prayerPushLoading = false;
let prayerPushChecking = false;
const prayerPushSent = new Set();

function prayerLocalDate(offsetDays = 0) {
    const date = new Date(Date.now() + offsetDays * 86400000);
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: PRAYER_TIMEZONE, day: '2-digit', month: '2-digit', year: 'numeric'
    }).formatToParts(date);
    const values = {};
    parts.forEach(part => { values[part.type] = part.value; });
    return {
        apiDate: values.day + '-' + values.month + '-' + values.year,
        isoDate: values.year + '-' + values.month + '-' + values.day
    };
}

function prayerLocalTimestamp(isoDate, timeText) {
    const match = String(timeText || '').match(/(\d{1,2}):(\d{2})/);
    if (!match) return null;
    return new Date(isoDate + 'T' + match[1].padStart(2, '0') + ':' +
        match[2] + ':00+03:00').getTime();
}

async function refreshPrayerPushSchedule() {
    if (prayerPushLoading) return;
    prayerPushLoading = true;
    try {
        const days = [prayerLocalDate(0), prayerLocalDate(1)];
        const fetched = await Promise.all(days.map(async day => {
            const url = 'https://api.aladhan.com/v1/timings/' + day.apiDate +
                '?latitude=' + PRAYER_API_LOCATION.latitude +
                '&longitude=' + PRAYER_API_LOCATION.longitude + '&method=3&school=0';
            const response = await fetch(url, { headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error('Aladhan HTTP ' + response.status);
            const payload = await response.json();
            if (payload.code !== 200 || !payload.data?.timings) throw new Error('Invalid Aladhan prayer timings');
            return { date: day.isoDate, timings: payload.data.timings };
        }));
        prayerPushSchedule = [];
        fetched.forEach(day => PRAYER_PUSH_NAMES.forEach(([key, label]) => {
            const timestamp = prayerLocalTimestamp(day.date, day.timings[key]);
            if (timestamp !== null) prayerPushSchedule.push({ key, label, date: day.date, timestamp });
        }));
        prayerPushSchedule.sort((a, b) => a.timestamp - b.timestamp);
        prayerPushLoadedAt = Date.now();
        console.log('تم تحديث جدول تنبيهات الأذان لحلب:', prayerPushSchedule.length, 'مواعيد');
    } catch (error) {
        console.error('تعذر تحديث جدول تنبيهات الأذان:', error.message);
    } finally {
        prayerPushLoading = false;
    }
}

async function checkPrayerPushSchedule() {
    if (prayerPushChecking) return;
    prayerPushChecking = true;
    try {
        if (!prayerPushLoadedAt || Date.now() - prayerPushLoadedAt > 6 * 60 * 60 * 1000) {
            await refreshPrayerPushSchedule();
        }
        if (!prayerPushSchedule.length) return;
        const now = Date.now();
        const due = prayerPushSchedule.find(prayer =>
            now >= prayer.timestamp && now - prayer.timestamp <= 3 * 60 * 1000 &&
            !prayerPushSent.has(prayer.date + ':' + prayer.key)
        );
        if (!due) return;
        const id = due.date + ':' + due.key;
        prayerPushSent.add(id);
        console.log('موعد أذان ' + due.label + ' - جارٍ إرسال التنبيه');
        const result = await sendPushNotification('', false, {
            title: '🕌 حان موعد أذان ' + due.label,
            body: 'حان الآن موعد أذان ' + due.label + ' في مدينة حلب. تقبّل الله طاعتكم.',
            tag: 'al-ittihad-prayer-' + id,
            prayerKey: due.key,
            url: 'https://alittihad1977.github.io/pricing-server/prayer-times.html'
        });
        console.log('نتيجة تنبيه أذان ' + due.label + ':', result);
    } catch (error) {
        console.error('خطأ في جدولة تنبيهات الأذان:', error.message);
    } finally {
        prayerPushChecking = false;
    }
}

refreshPrayerPushSchedule();
setInterval(checkPrayerPushSchedule, 15000);

/* =====================================================
   استقبال Telegram
   ===================================================== */

bot.on('channel_post', async (msg) => {
    const message = msg.text || '';
    if (!message) return;

    try {
        await priceStoreReady;
        if (message === lastMessage) return;
        await acceptPriceMessage(message);
        console.log('تم استقبال رسالة جديدة وحفظها بشكل دائم');
        await sendPushNotification(message);
    } catch (error) {
        console.error('تعذر حفظ رسالة Telegram للأسعار:', error.message);
    }
});


/* =====================================================
   🔐 استقبال آخر رسالة أسعار من Cloudzy
   ===================================================== */

app.post('/push-price', async (req, res) => {
    const apiKey = String(req.headers['x-api-key'] || '');
    const expectedKey = String(process.env.RENDER_PUSH_KEY || '');

    if (!expectedKey || apiKey !== expectedKey) {
        return res.status(401).json({ success: false, error: 'unauthorized' });
    }

    const message = typeof req.body === 'string'
        ? req.body
        : String(req.body?.message || '');

    if (!message.trim()) {
        return res.status(400).json({ success: false, error: 'message is required' });
    }

    try {
        await acceptPriceMessage(message);
        console.log('تم استقبال رسالة أسعار من Cloudzy وحفظها بشكل دائم');
        sendPushNotification(message).catch(error => {
            console.error('Push Error:', error.message);
        });
        return res.json({ success: true });
    } catch (error) {
        console.error('تعذر حفظ أسعار Cloudzy:', error.message);
        return res.status(503).json({ success: false, error: 'price persistence unavailable' });
    }
});


/* =====================================================
   API الرسالة
   ===================================================== */

app.get('/msg', async (req, res) => {
    await priceStoreReady;

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'X-Prices-Updated-At');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (lastMessageUpdatedAt) {
        res.setHeader('X-Prices-Updated-At', lastMessageUpdatedAt);
    }

    res.type('text/plain; charset=utf-8');
    res.send(lastMessage);
});

app.get('/price-history', async (req, res) => {
    await priceStoreReady;

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    res.json({
        success: true,
        history: priceHistory.slice(-1000)
    });
});


/* =====================================================
   VAPID PUBLIC KEY
   ===================================================== */

app.get(
    '/vapidPublicKey',
    (req, res) => {

        res.setHeader(
            'Access-Control-Allow-Origin',
            '*'
        );

        res.setHeader(
            'Cache-Control',
            'no-store, no-cache, must-revalidate'
        );

        res.setHeader(
            'Content-Type',
            'application/json; charset=utf-8'
        );

        if (!VAPID_PUBLIC_KEY) {

            return res.status(500).json({

                publicKey:
                    null,

                error:
                    'VAPID_PUBLIC_KEY is missing'

            });

        }

        res.json({

            publicKey:
                VAPID_PUBLIC_KEY

        });

    }
);


/* =====================================================
   تسجيل جهاز للإشعارات
   ===================================================== */

app.post('/test-push', async (req, res) => {
    const apiKey = String(req.headers['x-api-key'] || '');
    const expectedKey = String(process.env.RENDER_PUSH_KEY || '');

    if (!expectedKey || apiKey !== expectedKey) {
        return res.status(401).json({ success: false, error: 'unauthorized' });
    }

    try {
        await sendPushNotification('', true);
        return res.json({ success: true, message: 'تم تنفيذ إرسال إشعار الاختبار؛ راجع سجلات الإرسال للتأكيد.' });
    } catch (error) {
        console.error('تعذر إرسال إشعار الاختبار:', error.message);
        return res.status(503).json({ success: false, error: 'push test failed' });
    }
});

app.post('/admin-send-notification', async (req, res) => {
    const expectedPassword = String(process.env.NEWS_ADMIN_PASSWORD || '');
    const suppliedPassword = String(req.body?.password || '');
    if (!expectedPassword || suppliedPassword !== expectedPassword) {
        return res.status(401).json({ success: false, error: 'unauthorized' });
    }
    const title = String(req.body?.title || '').trim().slice(0, 100);
    const body = String(req.body?.body || '').trim().slice(0, 240);
    if (!title || !body) {
        return res.status(400).json({ success: false, error: 'title and body are required' });
    }
    try {
        const result = await sendPushNotification('', false, { title, body });
        if (result.error) return res.status(503).json({ success: false, error: result.error, ...result });
        return res.json({ success: true, ...result });
    } catch (error) {
        console.error('تعذر إرسال إشعار الإدارة:', error.message);
        return res.status(503).json({ success: false, error: 'notification send failed' });
    }
});

app.post('/subscription-status', async (req, res) => {
    try {
        const endpoint = req.body?.endpoint;
        if (typeof endpoint !== 'string' || !endpoint.startsWith('https://')) {
            return res.status(400).json({ success: false, error: 'Invalid endpoint' });
        }
        await ensureSubscriptionsLoaded();
        if (!subscriptionsLoaded) {
            return res.status(503).json({ success: false, error: 'Subscription storage unavailable' });
        }
        const registered = subscriptions.some(item => item.endpoint === endpoint);
        return res.json({ success: true, registered });
    } catch (error) {
        console.error('Subscription Status Error:', error.message);
        return res.status(503).json({ success: false, error: 'Subscription status unavailable' });
    }
});

app.post('/subscribe', async (req, res) => {
    try {
        const subscription = req.body;
        if (!subscription || typeof subscription.endpoint !== 'string' ||
            !subscription.endpoint.startsWith('https://') || !subscription.keys ||
            typeof subscription.keys.p256dh !== 'string' || typeof subscription.keys.auth !== 'string') {
            return res.status(400).json({ success: false, error: 'Invalid subscription' });
        }
        await ensureSubscriptionsLoaded();
        await pushStoreRequest('/subscriptions', 'POST', subscription);
        const existingIndex = subscriptions.findIndex(item => item.endpoint === subscription.endpoint);
        if (existingIndex >= 0) {
            subscriptions[existingIndex] = subscription;
            console.log('📱 تم تحديث تسجيل جهاز موجود');
        } else {
            subscriptions.push(subscription);
            console.log('📱 تم تسجيل جهاز جديد وحفظه بشكل دائم');
        }
        return res.json({ success: true, devices: subscriptions.length });
    } catch (error) {
        console.error('Subscribe Error:', error.message);
        return res.status(503).json({ success: false, error: 'Subscription storage unavailable' });
    }
});

/* =====================================================
   🌤️ الطقس
   ===================================================== */

let weatherCache = null;
let weatherCacheTime = 0;

const WEATHER_CACHE_TIME =
    10 * 60 * 1000;

function getWeatherInfo(symbolCode) {

    const code =
        String(symbolCode || '')
            .toLowerCase();

    if (
        code.includes('clearsky_day')
    )
        return {
            icon: '☀️',
            description: 'صافٍ'
        };

    if (
        code.includes('clearsky_night')
    )
        return {
            icon: '🌙',
            description: 'سماء صافية'
        };

    if (
        code.includes('fair_day') ||
        code.includes('partlycloudy_day')
    )
        return {
            icon: '🌤️',
            description: 'غائم جزئياً'
        };

    if (
        code.includes('fair_night') ||
        code.includes('partlycloudy_night')
    )
        return {
            icon: '☁️',
            description: 'غائم جزئياً'
        };

    if (
        code.includes('cloudy')
    )
        return {
            icon: '☁️',
            description: 'غائم'
        };

    if (
        code.includes('fog')
    )
        return {
            icon: '🌫️',
            description: 'ضباب'
        };

    if (
        code.includes('lightrain')
    )
        return {
            icon: '🌦️',
            description: 'مطر خفيف'
        };

    if (
        code.includes('heavyrain')
    )
        return {
            icon: '🌧️',
            description: 'مطر غزير'
        };

    if (
        code.includes('rain')
    )
        return {
            icon: '🌧️',
            description: 'مطر'
        };

    if (
        code.includes('snow')
    )
        return {
            icon: '❄️',
            description: 'ثلوج'
        };

    if (
        code.includes('thunder')
    )
        return {
            icon: '⛈️',
            description: 'عاصفة رعدية'
        };

    return {
        icon: '🌤️',
        description: 'غير محدد'
    };

}


function getForecastSymbol(item) {
    const periods = item && item.data;
    return (
        periods && periods.next_1_hours && periods.next_1_hours.summary && periods.next_1_hours.summary.symbol_code
    ) || (
        periods && periods.next_6_hours && periods.next_6_hours.summary && periods.next_6_hours.summary.symbol_code
    ) || (
        periods && periods.next_12_hours && periods.next_12_hours.summary && periods.next_12_hours.summary.symbol_code
    ) || 'clearsky_day';
}

function getDamascusDateKey(value) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Damascus',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date(value));
    const part = type => parts.find(item => item.type === type).value;
    return part('year') + '-' + part('month') + '-' + part('day');
}

function getDamascusHour(value) {
    return Number(new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Damascus',
        hour: '2-digit',
        hourCycle: 'h23'
    }).format(new Date(value)));
}

async function fetchAleppoWeather() {

    const url =
        'https://api.met.no/weatherapi/locationforecast/2.0/compact' +
        '?lat=36.2021' +
        '&lon=37.1343';

    try {

        const response =
            await fetch(
                url,
                {
                    headers: {

                        'User-Agent':
                            'Al-Ittihad-Pricing-Server/1.0 contact: admin@pricing-server.com',

                        'Accept':
                            'application/json'

                    }
                }
            );

        const text =
            await response.text();

        if (!response.ok) {

            throw new Error(
                'MET Norway HTTP ' +
                response.status +
                ' - ' +
                text.substring(0, 500)
            );

        }

        const data =
            JSON.parse(text);

        const timeseries =
            data.properties.timeseries || [];

        const current =
            timeseries[0];

        if (!current) throw new Error('MET Norway returned no forecast points');

        const details =
            current.data.instant.details;

        const todayKey = getDamascusDateKey(new Date());

        const hourly = timeseries
            .filter(item => getDamascusDateKey(item.time) === todayKey)
            .slice(0, 24)
            .map(item => {
                const itemDetails = item.data.instant.details;
                const info = getWeatherInfo(getForecastSymbol(item));
                return {
                    time: new Date(item.time).toLocaleTimeString('ar-SY', {
                        timeZone: 'Asia/Damascus',
                        hour: 'numeric',
                        hour12: true
                    }),
                    temperature: Math.round(Number(itemDetails.air_temperature)),
                    icon: info.icon,
                    description: info.description
                };
            });

        const groupedDays = new Map();
        for (const item of timeseries) {
            const key = getDamascusDateKey(item.time);
            if (!groupedDays.has(key)) groupedDays.set(key, []);
            groupedDays.get(key).push(item);
        }

        const daily = Array.from(groupedDays.entries())
            .filter(([key]) => key !== todayKey)
            .slice(0, 5)
            .map(([key, items]) => {
                const temps = items
                    .map(item => Number(item.data.instant.details.air_temperature))
                    .filter(Number.isFinite);
                const representative = items.reduce((best, item) =>
                    Math.abs(getDamascusHour(item.time) - 12) <
                    Math.abs(getDamascusHour(best.time) - 12) ? item : best
                , items[0]);
                const info = getWeatherInfo(getForecastSymbol(representative));
                return {
                    day: new Date(representative.time).toLocaleDateString('ar-SY', {
                        timeZone: 'Asia/Damascus',
                        weekday: 'short'
                    }),
                    date: new Date(representative.time).toLocaleDateString('ar-SY', {
                        timeZone: 'Asia/Damascus',
                        day: 'numeric',
                        month: 'numeric'
                    }),
                    min: temps.length ? Math.round(Math.min(...temps)) : null,
                    max: temps.length ? Math.round(Math.max(...temps)) : null,
                    icon: info.icon,
                    description: info.description
                };
            });

        const temperature =
            Math.round(
                Number(
                    details.air_temperature
                )
            );

        const symbolCode =
            (
                current.data.next_1_hours &&
                current.data.next_1_hours.summary &&
                current.data.next_1_hours.summary.symbol_code
            ) ||
            (
                current.data.next_6_hours &&
                current.data.next_6_hours.summary &&
                current.data.next_6_hours.summary.symbol_code
            ) ||
            'clearsky_day';

        const weatherInfo =
            getWeatherInfo(
                symbolCode
            );

        return {

            city:
                'حلب',

            temperature,

            icon:
                weatherInfo.icon,

            description:
                weatherInfo.description,

            hourly,

            daily,

            isDay:
                !symbolCode.includes(
                    '_night'
                ),

            updated:
                current.time || '',

            source:
                'MET Norway'

        };

    } catch (error) {

        console.error(
            '❌ MET Norway Weather Error:',
            error.message
        );

        throw error;

    }

}


app.get(
    '/weather',
    async (req, res) => {

        res.setHeader(
            'Access-Control-Allow-Origin',
            '*'
        );

        res.setHeader(
            'Cache-Control',
            'no-store'
        );

        try {

            const now =
                Date.now();

            if (
                weatherCache &&
                (
                    now -
                    weatherCacheTime
                ) <
                WEATHER_CACHE_TIME
            ) {

                return res.json(
                    weatherCache
                );

            }

            const weather =
                await fetchAleppoWeather();

            weatherCache =
                weather;

            weatherCacheTime =
                now;

            res.json(
                weather
            );

        } catch (error) {

            if (weatherCache) {

                return res.json(
                    weatherCache
                );

            }

            res.status(503).json({

                error:
                    'Weather unavailable',

                details:
                    error.message

            });

        }

    }
);


/* =====================================================
   📈 API الذهب والفضة والنفط
   ===================================================== */

let marketsCache = null;
let marketsCacheTime = 0;

const MARKETS_CACHE_TIME =
    8 * 1000;

/* =====================================================
   حفظ سجل الذهب والفضة والنفط
   ===================================================== */

const MARKET_ASSET_STORE_PATH = 'market-assets-history.json';
let marketAssetHistory = [];
let marketAssetHistoryReady = null;
let marketAssetWriteQueue = Promise.resolve();
let marketAssetWritePending = false;
let lastMarketAssetSavedAt = 0;

async function marketAssetStoreRequest(method, body) {
    if (!PRICE_STORE_TOKEN) throw new Error('GITHUB_TOKEN is missing for market asset history');
    const url = `https://api.github.com/repos/${PRICE_STORE_REPO}/contents/${MARKET_ASSET_STORE_PATH}?ref=${PRICE_STORE_BRANCH}`;
    const response = await fetch(url, {
        method,
        headers: {
            Authorization: `Bearer ${PRICE_STORE_TOKEN}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'Al-Ittihad-Pricing-Server'
        },
        body: body ? JSON.stringify(body) : undefined
    });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch (_) {}
    if (!response.ok) {
        const error = new Error(data.message || `GitHub HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }
    return data;
}

async function loadMarketAssetHistory() {
    try {
        const saved = await marketAssetStoreRequest('GET');
        const decoded = Buffer.from(String(saved.content || '').replace(/\\s/g, ''), 'base64').toString('utf8');
        const data = JSON.parse(decoded || '{}');
        marketAssetHistory = Array.isArray(data.history) ? data.history : [];
        const last = marketAssetHistory[marketAssetHistory.length - 1];
        lastMarketAssetSavedAt = last && last.updatedAt ? new Date(last.updatedAt).getTime() : 0;
        console.log('تم تحميل سجل الذهب والفضة والنفط:', marketAssetHistory.length);
    } catch (error) {
        if (error.status === 404) {
            marketAssetHistory = [];
            console.log('سجل الذهب والفضة والنفط سيبدأ من أول تحديث');
        } else {
            console.error('تعذر تحميل سجل المعادن والنفط:', error.message);
        }
    }
}

marketAssetHistoryReady = loadMarketAssetHistory();

function recordMarketAssetSnapshot(markets) {
    const now = Date.now();
    if (!Array.isArray(markets) || !markets.length || marketAssetWritePending || now - lastMarketAssetSavedAt < 60 * 60 * 1000) return;
    marketAssetWritePending = true;
    const snapshot = {
        updatedAt: new Date(now).toISOString(),
        markets: markets.map(item => ({
            symbol: item.symbol,
            name: item.name,
            price: item.price,
            bid: item.bid,
            ask: item.ask,
            dayDiffPercent: item.dayDiffPercent,
            high: item.high,
            low: item.low,
            direction: item.direction,
            source: item.source || 'BiQuote'
        }))
    };
    const write = async () => {
        await marketAssetHistoryReady;
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                const current = await marketAssetStoreRequest('GET');
                const saved = JSON.parse(Buffer.from(String(current.content || '').replace(/\\s/g, ''), 'base64').toString('utf8') || '{}');
                const history = Array.isArray(saved.history) ? [...saved.history] : [];
                history.push(snapshot);
                const trimmed = history.slice(-800);
                const content = Buffer.from(JSON.stringify({ version: 1, history: trimmed }, null, 2), 'utf8').toString('base64');
                await marketAssetStoreRequest('PUT', {
                    message: 'Save gold silver and oil market history',
                    content,
                    sha: current.sha,
                    branch: PRICE_STORE_BRANCH
                });
                marketAssetHistory = trimmed;
                lastMarketAssetSavedAt = now;
                return;
            } catch (error) {
                if ((error.status === 409 || error.status === 422) && attempt < 3) continue;
                throw error;
            }
        }
    };
    marketAssetWriteQueue = marketAssetWriteQueue.then(write, write);
    marketAssetWriteQueue = marketAssetWriteQueue.finally(() => { marketAssetWritePending = false; });
    marketAssetWriteQueue.catch(error => console.error('تعذر حفظ سجل المعادن والنفط:', error.message));
}

app.get('/markets-history', async (req, res) => {
    await marketAssetHistoryReady;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.json({ success: true, history: marketAssetHistory.slice(-800) });
});



/* =====================================================
   جلب أصل من BiQuote
   ===================================================== */

async function fetchMarketAsset(
    symbol,
    name,
    icon
) {

    const url =
        'https://biquote.io/api/' +
        symbol;

    const response =
        await fetch(
            url,
            {
                headers: {
                    'Accept':
                        'application/json'
                }
            }
        );

    const text =
        await response.text();

    if (!response.ok) {

        throw new Error(
            symbol +
            ' BiQuote HTTP ' +
            response.status +
            ' - ' +
            text.substring(0, 300)
        );

    }

    const data =
        JSON.parse(text);

    return {

        symbol:
            symbol,

        name:
            name,

        icon:
            icon,

        price:
            Number(
                data.mid ||
                data.bid ||
                0
            ),

        bid:
            Number(
                data.bid ||
                0
            ),

        ask:
            Number(
                data.ask ||
                0
            ),

        direction:
            data.direction ||
            'FLAT',

        dayDiffPercent:
            Number(
                data.dayDiffPercent ||
                0
            ),

        high:
            Number(
                data.high ||
                0
            ),

        low:
            Number(
                data.low ||
                0
            ),

        marketState:
            data.marketState ||
            'unknown',

        timestamp:
            data.timestamp ||
            '',

        source:
            data.source ||
            'BiQuote'

    };

}


/* =====================================================
   🥇 الذهب
   ===================================================== */

async function fetchGold() {

    return await fetchMarketAsset(
        'XAUUSD',
        'الذهب',
        '🥇'
    );

}


/* =====================================================
   🥈 الفضة
   ===================================================== */

async function fetchSilver() {

    return await fetchMarketAsset(
        'XAGUSD',
        'الفضة',
        '🥈'
    );

}


/* =====================================================
   🛢️ النفط
   ===================================================== */

async function fetchOil() {

    return await fetchMarketAsset(
        'USOIL',
        'النفط',
        '🛢️'
    );

}


/* =====================================================
   API الأسواق الثلاثة
   ===================================================== */

app.get(
    '/markets',
    async (req, res) => {

        res.setHeader(
            'Access-Control-Allow-Origin',
            '*'
        );

        res.setHeader(
            'Cache-Control',
            'no-store, no-cache, must-revalidate'
        );

        res.setHeader(
            'Content-Type',
            'application/json; charset=utf-8'
        );

        try {

            const now =
                Date.now();

            if (
                marketsCache &&
                (
                    now -
                    marketsCacheTime
                ) <
                MARKETS_CACHE_TIME
            ) {

                return res.json(
                    marketsCache
                );

            }

            const results = [];

            /* الذهب */

            try {

                const gold =
                    await fetchGold();

                results.push(
                    gold
                );

            } catch (error) {

                console.error(
                    '❌ Gold Error:',
                    error.message
                );

            }


            /* الفضة */

            try {

                const silver =
                    await fetchSilver();

                results.push(
                    silver
                );

            } catch (error) {

                console.error(
                    '❌ Silver Error:',
                    error.message
                );

            }


            /* النفط */

            try {

                const oil =
                    await fetchOil();

                results.push(
                    oil
                );

            } catch (error) {

                console.error(
                    '❌ Oil Error:',
                    error.message
                );

            }


            if (
                results.length === 0
            ) {

                throw new Error(
                    'No market data available'
                );

            }


            marketsCache = {

                success:
                    true,

                updated:
                    new Date().toISOString(),

                markets:
                    results

            };

            recordMarketAssetSnapshot(results);

            marketsCacheTime =
                now;

            res.json(
                marketsCache
            );

        } catch (error) {

            console.error(
                '❌ Markets Error:',
                error.message
            );

            if (marketsCache) {

                return res.json(
                    marketsCache
                );

            }

            res.status(503).json({

                success:
                    false,

                error:
                    'Markets unavailable',

                details:
                    error.message

            });

        }

    }
);


/* =====================================================
   API شريط الأسواق الموسّع
   مستقل عن صفحة تفاصيل الأسواق حتى لا يتغير عرضها الحالي
   ===================================================== */

let tickerMarketsCache = null;
let tickerMarketsCacheTime = 0;
const TICKER_MARKETS_CACHE_TIME = 10 * 1000;

const TICKER_MARKET_ASSETS = [
    { symbol: 'XAUUSD', name: 'الذهب', icon: '🥇' },
    { symbol: 'XAGUSD', name: 'الفضة', icon: '🥈' },
    { symbol: 'USOIL', name: 'النفط', icon: '🛢️' },
    { symbol: 'XCUUSD', name: 'النحاس', icon: '🔶' },
    { symbol: 'XPTUSD', name: 'البلاتين', icon: '⚪' },
    { symbol: 'XNGUSD', name: 'الغاز الطبيعي', icon: '🔥' },
    { symbol: 'BTCUSDT', name: 'بيتكوين BTC', icon: '₿', type: 'crypto' },
    { symbol: 'ETHUSDT', name: 'إيثيريوم ETH', icon: '◆', type: 'crypto' },
    { symbol: 'BNBUSDT', name: 'باينانس BNB', icon: '🟡', type: 'crypto' }
];

async function fetchCryptoTickerAsset(asset) {
    const response = await fetch(
        'https://data-api.binance.vision/api/v3/ticker/24hr?symbol=' + encodeURIComponent(asset.symbol),
        { headers: { 'Accept': 'application/json' }, signal: AbortSignal.timeout(8000) }
    );

    if (!response.ok) {
        throw new Error(asset.symbol + ' Binance HTTP ' + response.status);
    }

    const data = await response.json();
    const price = Number(data.lastPrice);
    const dayDiffPercent = Number(data.priceChangePercent);

    if (!Number.isFinite(price) || price <= 0) {
        throw new Error('Invalid Binance price for ' + asset.symbol);
    }

    return {
        symbol: asset.symbol,
        name: asset.name,
        icon: asset.icon,
        price,
        bid: Number(data.bidPrice) || 0,
        ask: Number(data.askPrice) || 0,
        direction: dayDiffPercent > 0 ? 'UP' : dayDiffPercent < 0 ? 'DOWN' : 'FLAT',
        dayDiffPercent: Number.isFinite(dayDiffPercent) ? dayDiffPercent : 0,
        high: Number(data.highPrice) || 0,
        low: Number(data.lowPrice) || 0,
        marketState: 'open',
        timestamp: new Date().toISOString(),
        source: 'Binance'
    };
}

app.get('/ticker-markets', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    const now = Date.now();
    if (tickerMarketsCache && now - tickerMarketsCacheTime < TICKER_MARKETS_CACHE_TIME) {
        return res.json(tickerMarketsCache);
    }

    const settled = await Promise.all(TICKER_MARKET_ASSETS.map(async asset => {
        try {
            const quote = asset.type === 'crypto'
                ? await fetchCryptoTickerAsset(asset)
                : await fetchMarketAsset(asset.symbol, asset.name, asset.icon);
            if (!Number.isFinite(quote.price) || quote.price <= 0) {
                throw new Error('Invalid price');
            }
            return quote;
        } catch (error) {
            console.error('Ticker market unavailable:', asset.symbol, error.message);
            return null;
        }
    }));

    const markets = settled.filter(Boolean);
    if (!markets.length) {
        if (tickerMarketsCache) return res.json(tickerMarketsCache);
        return res.status(503).json({
            success: false,
            error: 'Ticker market data unavailable'
        });
    }

    tickerMarketsCache = {
        success: true,
        updated: new Date().toISOString(),
        markets
    };
    tickerMarketsCacheTime = now;
    return res.json(tickerMarketsCache);
});


/* =====================================================
   اختبار الذهب
   ===================================================== */

app.get(
    '/test-gold',
    async (req, res) => {

        try {

            const gold =
                await fetchGold();

            res.setHeader(
                'Access-Control-Allow-Origin',
                '*'
            );

            res.setHeader(
                'Cache-Control',
                'no-store'
            );

            res.json(
                gold
            );

        } catch (error) {

            res.status(500).json({

                success:
                    false,

                error:
                    error.message

            });

        }

    }
);


/* =====================================================
   اختبار الفضة
   ===================================================== */

app.get(
    '/test-silver',
    async (req, res) => {

        try {

            const silver =
                await fetchSilver();

            res.setHeader(
                'Access-Control-Allow-Origin',
                '*'
            );

            res.setHeader(
                'Cache-Control',
                'no-store'
            );

            res.json(
                silver
            );

        } catch (error) {

            res.status(500).json({

                success:
                    false,

                error:
                    error.message

            });

        }

    }
);


/* =====================================================
   اختبار النفط
   ===================================================== */

app.get(
    '/test-oil',
    async (req, res) => {

        try {

            const oil =
                await fetchOil();

            res.setHeader(
                'Access-Control-Allow-Origin',
                '*'
            );

            res.setHeader(
                'Cache-Control',
                'no-store'
            );

            res.setHeader(
                'Content-Type',
                'application/json; charset=utf-8'
            );

            res.json(
                oil
            );

        } catch (error) {

            console.error(
                '❌ Oil Test Error:',
                error.message
            );

            res.status(500).json({

                success:
                    false,

                error:
                    error.message

            });

        }

    }
);


/* =====================================================
   📰 الأخبار - تخزين آخر نتيجة ناجحة
   ===================================================== */

const NEWS_FEEDS = [
    { name: 'BBC Arabic', url: 'https://feeds.bbci.co.uk/arabic/rss.xml' },
    { name: 'العربية - أسواق', url: 'https://www.alarabiya.net/feed/rss2/ar/aswaq.xml' },
    { name: 'العربية - رياضة', url: 'https://www.alarabiya.net/feed/rss2/ar/sport.xml' },
    { name: 'العربية - العرب والعالم', url: 'https://www.alarabiya.net/feed/rss2/ar/arab-and-world.xml' }
];

let cachedNews = [];
let cachedNewsAt = 0;
let newsRefreshPromise = null;
const NEWS_REFRESH_INTERVAL = 5 * 60 * 1000;

async function refreshNewsCache() {
    if (newsRefreshPromise) return newsRefreshPromise;

    newsRefreshPromise = (async () => {
        const results = await Promise.allSettled(NEWS_FEEDS.map(async feed => {
            const response = await fetch(feed.url, {
                headers: {
                    Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
                    'User-Agent': 'Al-Ittihad-News-Aggregator/1.0'
                },
                signal: AbortSignal.timeout(10000)
            });

            if (!response.ok) {
                throw new Error('HTTP ' + response.status);
            }

            const xml = await response.text();
            const parsed = await parser.parseString(xml);
            return (parsed.items || []).slice(0, 10).map(item => ({
                title: item.title || '',
                link: item.link || '',
                date: item.pubDate || item.isoDate || '',
                source: feed.name
            })).filter(item => item.title);
        }));

        const allNews = [];
        let successfulFeeds = 0;

        results.forEach((result, index) => {
            if (result.status === 'fulfilled') {
                successfulFeeds++;
                allNews.push(...result.value);
            } else {
                console.error('❌ فشل مصدر الأخبار:', NEWS_FEEDS[index].name, result.reason?.message || result.reason);
            }
        });

        const seenTitles = new Set();
        const uniqueNews = allNews.filter(item => {
            const key = item.title.trim().toLowerCase();
            if (!key || seenTitles.has(key)) return false;
            seenTitles.add(key);
            return true;
        });

        uniqueNews.sort((a, b) => {
            const dateA = new Date(a.date || 0).getTime();
            const dateB = new Date(b.date || 0).getTime();
            return (Number.isFinite(dateB) ? dateB : 0) - (Number.isFinite(dateA) ? dateA : 0);
        });

        // لا تستبدل الأخبار المحفوظة بنتيجة فارغة أو فشل كامل للمصادر.
        if (successfulFeeds > 0 && uniqueNews.length > 0) {
            cachedNews = uniqueNews.slice(0, 30);
            cachedNewsAt = Date.now();
            console.log('📰 تم تحديث ذاكرة الأخبار:', cachedNews.length, 'خبراً من', successfulFeeds, 'مصادر');
        } else {
            console.warn('📰 لم تصل أخبار جديدة؛ تم الاحتفاظ بآخر نسخة ناجحة:', cachedNews.length);
        }

        return cachedNews;
    })().finally(() => {
        newsRefreshPromise = null;
    });

    return newsRefreshPromise;
}

app.get('/news', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

    try {
        // أرسل النسخة المحفوظة فوراً، وجدّدها بالخلفية عند الحاجة.
        if (cachedNews.length > 0) {
            res.setHeader('X-News-Cache', 'hit');
            res.json(cachedNews);
            if (Date.now() - cachedNewsAt >= NEWS_REFRESH_INTERVAL) {
                refreshNewsCache().catch(error => console.error('News background refresh error:', error.message));
            }
            return;
        }

        const news = await refreshNewsCache();
        res.setHeader('X-News-Cache', news.length > 0 ? 'refreshed' : 'empty');
        res.json(news);
    } catch (error) {
        console.error('❌ News endpoint error:', error.message);
        res.setHeader('X-News-Cache', cachedNews.length > 0 ? 'stale' : 'empty');
        res.json(cachedNews);
    }
});

// حدّث الأخبار دورياً حتى لا يعتمد ظهورها على عدد مرات فتح الصفحة.
refreshNewsCache().catch(error => console.error('Initial news refresh error:', error.message));
setInterval(() => {
    refreshNewsCache().catch(error => console.error('Scheduled news refresh error:', error.message));
}, NEWS_REFRESH_INTERVAL);

/* =====================================================
   وقت السيرفر للساعة المستقلة في لوحة التسعير
   ===================================================== */
app.get('/time', (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const now = Date.now();
    res.json({ epochMs: now, iso: new Date(now).toISOString() });
});


/* =====================================================
   الصفحة الرئيسية
   ===================================================== */

app.get(
    '/',
    (req, res) => {

        res.send(
            'Pricing Server is running'
        );

    }
);


/* =====================================================
   تشغيل السيرفر
   ===================================================== */

const PORT =
    process.env.PORT || 3000;

ensureSubscriptionsLoaded();

app.listen(
    PORT,
    () => {

        console.log(
            `Server running on port ${PORT}`
        );

        console.log(
            'Bot is running...'
        );

        console.log(
            'News system is ready...'
        );

        console.log(
            'Weather system is ready 🌤️'
        );

        console.log(
            'Push notification system is ready 🔔'
        );

        console.log(
            'Online users system is ready 👥'
        );

        console.log(
            'Markets API is ready 📈'
        );

        console.log(
            'Gold API: XAUUSD 🥇'
        );

        console.log(
            'Silver API: XAGUSD 🥈'
        );

        console.log(
            'Oil API: USOIL 🛢️'
        );

    }
);
