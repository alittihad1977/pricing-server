const LANGUAGE_CACHE = 'alittihad-language-settings-v1';
const LANGUAGE_KEY = '/__selected-language__';
self.addEventListener('message', function(event) {
    const data = event.data || {};
    if (data.type !== 'SET_APP_LANGUAGE' || !['ar','en','tr','ru'].includes(data.language)) return;
    event.waitUntil(caches.open(LANGUAGE_CACHE).then(cache => cache.put(LANGUAGE_KEY, new Response(data.language))));
});
function localizePriceNotification(text, language) {
    const translations = {
        en: {
            'شركة الاتحاد 💰': 'Al-Ittihad Exchange 💰',
            'تم تحديث أسعار الصرف 🔔': 'Exchange rates have been updated 🔔',
            'اختبار إشعارات شركة الاتحاد': 'Al-Ittihad notification test',
            'إذا وصلك هذا الإشعار فالنظام يعمل بنجاح 🔔': 'If you received this notification, the system is working correctly 🔔'
        },
        tr: {
            'شركة الاتحاد 💰': 'Al-İttihad Döviz 💰',
            'تم تحديث أسعار الصرف 🔔': 'Döviz kurları güncellendi 🔔',
            'اختبار إشعارات شركة الاتحاد': 'Al-İttihad bildirim testi',
            'إذا وصلك هذا الإشعار فالنظام يعمل بنجاح 🔔': 'Bu bildirimi aldıysanız sistem düzgün çalışıyor 🔔'
        },
        ru: {
            'شركة الاتحاد 💰': 'Обмен валют Аль-Иттихад 💰',
            'تم تحديث أسعار الصرف 🔔': 'Курсы валют обновлены 🔔',
            'اختبار إشعارات شركة الاتحاد': 'Проверка уведомлений Аль-Иттихад',
            'إذا وصلك هذا الإشعار فالنظام يعمل بنجاح 🔔': 'Если вы получили это уведомление, система работает правильно 🔔'
        }
    };
    return (translations[language] && translations[language][text]) || text;
}
self.addEventListener('push', function(event) {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch (_) { data = {}; }
    const notificationUrl = (data.data && data.data.url) || data.url || 'https://alittihad1977.github.io/pricing-server/asd.html';
    const options = {
        icon: data.icon || 'https://i.postimg.cc/wvrQMV5X/IMG-20250610-WA0000.png',
        badge: 'https://i.postimg.cc/wvrQMV5X/IMG-20250610-WA0000.png',
        tag: data.tag || 'al-ittihad-prices',
        renotify: data.renotify === false ? false : true,
        requireInteraction: false,
        vibrate: data.type === 'chat' ? [] : [200, 100, 200],
        data: { url: notificationUrl }
    };
    event.waitUntil((async function() {
        let language = 'ar';
        try {
            const cache = await caches.open(LANGUAGE_CACHE);
            const saved = await cache.match(LANGUAGE_KEY);
            if (saved) {
                const value = await saved.text();
                if (['ar','en','tr','ru'].includes(value)) language = value;
            }
        } catch (_) {}
        const title = localizePriceNotification(String(data.title || 'شركة الاتحاد 💰'), language);
        const body = localizePriceNotification(String(data.body || 'تم تحديث أسعار الصرف 🔔'), language);
        await self.registration.showNotification(title, { ...options, body });
    })());
});


/* =====================================================
   الضغط على الإشعار
   ===================================================== */

self.addEventListener(
    "notificationclick",
    function(event) {

        event.notification.close();


        const url =
            event.notification.data &&
            event.notification.data.url
                ? event.notification.data.url
                : "https://alittihad1977.github.io/pricing-server/asd.html";


        event.waitUntil(

            clients.matchAll({

                type: "window",

                includeUncontrolled: true

            }).then(function(clientList) {


                for (const client of clientList) {
                    if ("focus" in client) {
                        if ("navigate" in client) return client.navigate(url).then(() => client.focus()).catch(() => client.focus());
                        return client.focus();
                    }
                }


                if (
                    clients.openWindow
                ) {

                    return clients.openWindow(
                        url
                    );

                }

            })

        );

    }
);
