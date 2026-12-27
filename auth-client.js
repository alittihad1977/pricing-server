(function () {
    'use strict';

    const API = 'https://pricing-server-auth-test.onrender.com';
    const TOKEN_KEY = 'alittihad_auth_session';
    let token = localStorage.getItem(TOKEN_KEY) || '';
    let currentUser = null;
    let challengeId = '';

    const style = document.createElement('style');
    style.textContent = `
      #authEntry{display:flex;align-items:center;justify-content:center;width:100%;min-height:40px;border:1px solid rgba(244,196,48,.55);border-radius:8px;padding:8px 10px;background:rgba(244,196,48,.12);color:#f4c430;font:bold 13px Arial,sans-serif;cursor:pointer}
      #authOverlay{position:fixed;inset:0;z-index:12000;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.72);direction:rtl;font-family:Arial,sans-serif}
      #authCard{width:min(420px,100%);max-height:90vh;overflow:auto;background:#102247;border:1px solid rgba(244,196,48,.5);border-radius:18px;padding:22px;color:#fff;box-shadow:0 18px 60px #0008}
      #authCard h2{margin:0 0 8px;color:#f4c430;font-size:21px}
      #authCard p{font-size:13px;line-height:1.7;color:#d6deed}
      #authCard label{display:block;margin:13px 0 6px;font-size:13px;font-weight:bold}
      #authCard input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #657493;border-radius:9px;background:#091a38;color:#fff;font-size:16px;outline:none}
      #authCard input:focus{border-color:#f4c430}
      #authCard button{border:0;border-radius:9px;padding:11px 14px;font-size:14px;font-weight:bold;cursor:pointer}
      #authCard button:disabled{opacity:.55;cursor:wait}
      .auth-primary{width:100%;margin-top:15px;background:#f4c430;color:#102247}
      .auth-secondary{background:rgba(255,255,255,.1);color:#fff}
      .auth-row{display:flex;gap:8px;margin-top:12px}
      .auth-row button{flex:1}
      #authMessage{min-height:22px;margin:10px 0 0;color:#f4c430;font-size:13px;line-height:1.6}
      #authClose{float:left;background:transparent;color:#fff;font-size:22px;padding:0 5px}
      #authUserEmail{direction:ltr;text-align:left;overflow-wrap:anywhere;color:#f4c430}
      .auth-muted{color:#aebbd2!important;font-size:12px!important}
      @media(max-width:600px){#authCard{padding:18px}}
    `;
    document.head.appendChild(style);

    const entry = document.createElement('button');
    entry.id = 'authEntry';
    entry.type = 'button';
    entry.textContent = 'تسجيل الدخول';
    const menuItems = document.getElementById('mobileMenuItems');
    if (menuItems) menuItems.appendChild(entry);
    else entry.style.display = 'none';

    const overlay = document.createElement('div');
    overlay.id = 'authOverlay';
    overlay.innerHTML = `
      <div id="authCard" role="dialog" aria-modal="true" aria-labelledby="authTitle">
        <button id="authClose" type="button" aria-label="إغلاق">×</button>
        <h2 id="authTitle">حساب لوحة التسعير</h2>
        <p>التسجيل اختياري، ويمكنك متابعة استخدام اللوحة دون إنشاء حساب.</p>
        <section id="authIdentifierView">
          <label for="authIdentifier">البريد الإلكتروني أو رقم الهاتف</label>
          <input id="authIdentifier" type="text" autocomplete="username" placeholder="name@example.com أو +963..." maxlength="254">
          <p class="auth-muted">سنرسل رمز التحقق إلى بريدك الإلكتروني. عند استخدام رقم الهاتف، يصل الرمز إلى البريد المرتبط بحسابك.</p>
          <button class="auth-primary" id="authSendCode" type="button">إرسال رمز التحقق</button>
        </section>
        <section id="authCodeView" hidden>
          <p>أدخل الرمز المكوّن من 6 أرقام الذي أرسلناه إلى بريدك الإلكتروني.</p>
          <label for="authCode">رمز التحقق</label>
          <input id="authCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000">
          <button class="auth-primary" id="authVerifyCode" type="button">تأكيد الرمز</button>
          <div class="auth-row">
            <button class="auth-secondary" id="authResend" type="button">إعادة إرسال الرمز</button>
            <button class="auth-secondary" id="authBack" type="button">رجوع</button>
          </div>
        </section>
        <section id="authProfileView" hidden>
          <p>تم تسجيل الدخول بنجاح. يمكنك إضافة رقم هاتفك لتسهيل تسجيل الدخول لاحقاً.</p>
          <label>البريد المرتبط بالحساب</label>
          <div id="authUserEmail"></div>
          <label for="authPhone">رقم الهاتف (اختياري)</label>
          <input id="authPhone" type="tel" autocomplete="tel" placeholder="+963... أو +90...">
          <p class="auth-muted">اكتب الرقم بالصيغة الدولية مع مفتاح الدولة.</p>
          <button class="auth-primary" id="authSaveProfile" type="button">حفظ الملف الشخصي</button>
          <div class="auth-row">
            <button class="auth-secondary" id="authSkipProfile" type="button">لاحقاً</button>
            <button class="auth-secondary" id="authLogout" type="button">تسجيل الخروج</button>
          </div>
        </section>
        <div id="authMessage" role="status" aria-live="polite"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    const $ = id => document.getElementById(id);
    const views = {
        identifier: $('authIdentifierView'),
        code: $('authCodeView'),
        profile: $('authProfileView')
    };

    function message(text, isError) {
        $('authMessage').textContent = text || '';
        $('authMessage').style.color = isError ? '#ff9b8f' : '#f4c430';
    }

    function setView(name) {
        Object.keys(views).forEach(key => { views[key].hidden = key !== name; });
        message('');
    }

    function openModal(view) {
        overlay.style.display = 'flex';
        setView(view || (token && currentUser ? 'profile' : 'identifier'));
        if (view === 'identifier' || (!token && !view)) $('authIdentifier').focus();
    }

    function closeModal() {
        overlay.style.display = 'none';
        message('');
    }

    async function api(path, options) {
        const config = Object.assign({ method: 'GET', headers: {} }, options || {});
        config.headers = Object.assign({ 'Content-Type': 'application/json' }, config.headers);
        if (token) config.headers.Authorization = 'Bearer ' + token;
        const response = await fetch(API + path, config);
        let data = {};
        try { data = await response.json(); } catch (_) {}
        if (!response.ok) {
            if (response.status === 401) {
                token = '';
                currentUser = null;
                localStorage.removeItem(TOKEN_KEY);
                updateEntry();
            }
            throw new Error(data.error || 'تعذر إكمال الطلب.');
        }
        return data;
    }

    function updateEntry() {
        entry.textContent = token && currentUser ? 'حسابي' : 'تسجيل الدخول';
    }

    async function loadProfile() {
        if (!token) return false;
        try {
            const data = await api('/auth/me');
            currentUser = data.user;
            updateEntry();
            return true;
        } catch (_) {
            token = '';
            currentUser = null;
            localStorage.removeItem(TOKEN_KEY);
            updateEntry();
            return false;
        }
    }

    async function sendCode() {
        const identifier = $('authIdentifier').value.trim();
        if (!identifier) return message('أدخل البريد الإلكتروني أو رقم الهاتف أولاً.', true);
        const button = $('authSendCode');
        button.disabled = true;
        message('جارٍ إرسال رمز التحقق...');
        try {
            const data = await api('/auth/request-code', {
                method: 'POST',
                body: JSON.stringify({ identifier })
            });
            challengeId = data.challengeId;
            $('authCode').value = '';
            setView('code');
            message(data.message || 'تحقق من بريدك الإلكتروني.');
            $('authCode').focus();
        } catch (error) {
            message(error.message, true);
        } finally {
            button.disabled = false;
        }
    }

    async function verifyCode() {
        const code = $('authCode').value.trim();
        if (!/^\d{6}$/.test(code)) return message('أدخل الرمز المؤلف من 6 أرقام.', true);
        const button = $('authVerifyCode');
        button.disabled = true;
        message('جارٍ التحقق...');
        try {
            const data = await api('/auth/verify-code', {
                method: 'POST',
                body: JSON.stringify({ challengeId, code })
            });
            token = data.token;
            currentUser = data.user;
            localStorage.setItem(TOKEN_KEY, token);
            updateEntry();
            $('authUserEmail').textContent = currentUser.email;
            $('authPhone').value = currentUser.phone || '';
            setView('profile');
            message('أهلاً بك، تم تسجيل الدخول.');
        } catch (error) {
            message(error.message, true);
        } finally {
            button.disabled = false;
        }
    }

    async function saveProfile() {
        const button = $('authSaveProfile');
        button.disabled = true;
        message('جارٍ حفظ بياناتك...');
        try {
            const data = await api('/auth/profile', {
                method: 'POST',
                body: JSON.stringify({ phone: $('authPhone').value.trim() })
            });
            currentUser = data.user;
            message('تم حفظ الملف الشخصي بنجاح.');
        } catch (error) {
            message(error.message, true);
        } finally {
            button.disabled = false;
        }
    }

    async function logout() {
        try { await api('/auth/logout', { method: 'POST', body: '{}' }); } catch (_) {}
        token = '';
        currentUser = null;
        localStorage.removeItem(TOKEN_KEY);
        updateEntry();
        setView('identifier');
        message('تم تسجيل الخروج من هذا الجهاز.');
    }

    entry.addEventListener('click', async function () {
        const menu = document.getElementById('mobileMenuPanel');
        const trigger = document.getElementById('mobileMenuTrigger');
        if (menu) menu.hidden = true;
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
        if (token && !currentUser) await loadProfile();
        if (token && currentUser) {
            $('authUserEmail').textContent = currentUser.email;
            $('authPhone').value = currentUser.phone || '';
        }
        openModal();
    });

    const menu = document.getElementById('mobileMenuPanel');
    const menuTrigger = document.getElementById('mobileMenuTrigger');
    if (menu && menuTrigger) {
        menuTrigger.addEventListener('click', function () {
            menu.hidden = !menu.hidden;
            menuTrigger.setAttribute('aria-expanded', String(!menu.hidden));
        });
        document.addEventListener('click', function (event) {
            if (!menu.hidden && !menu.contains(event.target) && !menuTrigger.contains(event.target)) {
                menu.hidden = true;
                menuTrigger.setAttribute('aria-expanded', 'false');
            }
        });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && !menu.hidden) {
                menu.hidden = true;
                menuTrigger.setAttribute('aria-expanded', 'false');
                menuTrigger.focus();
            }
        });
        menu.querySelectorAll('a').forEach(function (link) {
            link.addEventListener('click', function () {
                menu.hidden = true;
                menuTrigger.setAttribute('aria-expanded', 'false');
            });
        });
    }
    $('authClose').addEventListener('click', closeModal);
    overlay.addEventListener('click', event => { if (event.target === overlay) closeModal(); });
    $('authSendCode').addEventListener('click', sendCode);
    $('authVerifyCode').addEventListener('click', verifyCode);
    $('authResend').addEventListener('click', sendCode);
    $('authBack').addEventListener('click', () => setView('identifier'));
    $('authSaveProfile').addEventListener('click', saveProfile);
    $('authSkipProfile').addEventListener('click', closeModal);
    $('authLogout').addEventListener('click', logout);
    $('authIdentifier').addEventListener('keydown', event => { if (event.key === 'Enter') sendCode(); });
    $('authCode').addEventListener('keydown', event => { if (event.key === 'Enter') verifyCode(); });

    updateEntry();
    if (token) loadProfile();
})();