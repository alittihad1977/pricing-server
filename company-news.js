/* =====================================================
   📢 أخبار شركة الاتحاد
   هذا الملف يندمج مع شريط الأخبار الحالي ولا يلمس الأسعار والأسواق.
===================================================== */

(function(){
    'use strict';

    const COMPANY_NEWS_DISPLAY_TIME = 15000;
    const COMPANY_NEWS_REFRESH_TIME = 10000;
    const QR_ROTATION_TIME = 15000;
    const TELEGRAM_QR_IMAGE = 'https://quickchart.io/qr?text=https%3A%2F%2Ft.me%2FALITEHAD_ALEPPO&size=220&margin=2';
    const WHATSAPP_QR_IMAGE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAPAAAADwAQAAAAAWLtQ/AAAEL0lEQVR42u2ZzY7jVBCFv2obbhAjOTtmAbIfAYkNq3HDC7BkyyOwRqjttBDiMYYnGUfzAKxngXBLI8EskG4WI91obnxYOEm3nY5hfpVG40UWLpVv1a2fc6piYuo54734tkcegComvuwSqcaprgIAua610+mPx9cyLX0F7XRw9saAuKqrG9qlpBYAC0BMKWucpPC6Z791sdkM0shSMyBdz5dnsLSz8a3Vic8FWX0Slu+v0lYzLNIuYPXof1VEzpeVWUEka7q771gKCK5gnXvEVfFjLyjF+tQdW5pZAbCs0lUBrM7PWJvZ7FA7r3H+jnTk7WPyVPK5FCht9/a0saQEqBSyxqS2knypANjJW87WciBRi8nTo6DrLTdJNa738EZWTX28mD67fUeOJZ6qt9xt4TBeO7bzJ2t6GkAmEjXVHagSi+S1JPXwDqWCa/YROw3L09tCsg3AdUMqt1jSM66LXaAuEkkkakg8DHkLwKfjE85uyb+j4vNJsdX/zvbqw5A4SfJlJklXASpJ9ZBKAvP9z61nFwCzo+JzruZP06PimmL0Zuj35tCxlZE8s/psPYenrm35JdPCzBSTdqTdfjkvBuEdpUOz+aw4fvZyfPFD8c+TIdH9cVQH4q4gedwOtTN1m09UK9PDSAHchw4n++AgmTROmJFjfjKZHuz62QDHopNwUohOUsjU4VQfoEEAVIyxZBGhwkk+OnV5gK4n830y1YnvM9GYYThPnXiq7sC0s/l0AfvJPLfwqmPLsZloudcWPzwV6zls5ix2vOUC8joJAOXvQ6gZnDjj8/nFBNTUMzrCFNTUE9rNh6N8GGlbEwc4hnzZJWqxQBlKyetPX0qe6lb099M99WqQTgeN6+sJ7SuA5qj4Yb1JDzKVRKolPQ5ALrIeVHa5to94AL7T8bPLcVMciJOmzeiOiWf3yP0waw6h5q+R5Q24luj0m9TPuyU3q6SKUO2b7a/ykKihc+0tH68nE1nTZdAdLYPiEvjpqPamXt8Ckl9Y5KOqO8/WFtwfDcD3iRos5EK+tEguhUwWyNWzN0njiJ0gR7YIROd7bFTIROJzxQFviW9yY/KSRHT67BRYpKuCzYwFm3mxSLfiDqd6Z1pFz2SaExq4jjpmLlwpbuZlR7asE3kuWZtOjgTf6GpxNCpeJL4n9SY11QHjOrXpPdyAfhogon0L6cd4s/rFvayx59+2VdzML3kxA1P7xpZ3b7TGRpMkZE1P88lqi67ZzcD7rWRJ4rf0Igl3YlNkuCfA6lzp372CbKu517aepuWKzlf7Wz5xx/rIfezni+fZE8M9+4YkLh8ZeftS6ZBOi+NbcyzTJeuiUgA9t8qGVfIuL7X9L0jUb4pcW5H4vgIUGG6KpLC7MKe6308cYMnJ7e735W+BsgqufWD9BmYM71uy9dVdWRTb+3/X7pj4H2sIPLrYqfIwAAAAAElFTkSuQmCC';

    let companyNewsList = [];
    let combinedNewsList = [];
    let companyNewsIndex = 0;
    let companyNewsTimer = null;
    let lastCompanyNewsSignature = '';

    function getCompanyNewsEndpoint(){
        return (typeof SERVER !== 'undefined' ? SERVER : '') + '/company-news';
    }

    function getCombinedNews(){
        const general = Array.isArray(newsList) ? newsList : [];
        const company = companyNewsList.map(function(item){
            return {
                title: item.title || '',
                body: item.body || '',
                isCompany: true,
                id: item.id || ''
            };
        });

        return company.concat(general);
    }

    // Mobile-only permanent three-row news panel. Desktop ticker remains untouched.
    let mobileRowsTimer = null;
    let mobileMarketsObserver = null;

    function ensureMobileRows(){
        if(!window.matchMedia || !window.matchMedia('(max-width:600px)').matches) return null;
        let panel = document.getElementById('mobileNewsRows');
        if(panel) return panel;

        panel = document.createElement('div');
        panel.id = 'mobileNewsRows';
        panel.innerHTML = ''
            + '<div class="mobile-news-row mobile-company-row"><div class="mobile-news-label">📢 أخبار الاتحاد</div><div class="mobile-news-window"><div class="mobile-news-text" id="mobileCompanyText">لا توجد أخبار حالياً</div></div></div>'
            + '<div class="mobile-news-row mobile-general-row"><div class="mobile-news-label">📰 آخر الأخبار</div><div class="mobile-news-window"><div class="mobile-news-text" id="mobileGeneralText">لا توجد أخبار حالياً</div></div></div>'
            + '<div class="mobile-news-row mobile-markets-row"><div class="mobile-news-label">📈 الأسواق</div><div class="mobile-markets-window" id="mobileMarketsContent">جاري تحميل الأسواق...</div></div>';
        document.body.appendChild(panel);

        const source = document.getElementById('marketsTrack');
        const target = document.getElementById('mobileMarketsContent');
        if(source && target){
            const syncMarkets = function(){
                target.innerHTML = source.innerHTML || 'جاري تحميل الأسواق...';
            };
            syncMarkets();
            if(window.MutationObserver){
                mobileMarketsObserver = new MutationObserver(syncMarkets);
                mobileMarketsObserver.observe(source, {childList:true,subtree:true,characterData:true});
            }
        }
        return panel;
    }

    function setMobileTickerText(id, value){
        const node = document.getElementById(id);
        if(!node) return;
        const text = String(value || '').trim() || 'لا توجد أخبار حالياً';
        // Keep the current animation running during the 3-second refresh.
        // Rebuild only when the actual news text changes.
        if(node.dataset.currentText === text) return;
        node.dataset.currentText = text;
        node.style.animation = 'none';
        node.style.transform = 'translateX(0)';
        node.style.direction = 'ltr';
        node.style.display = 'flex';
        node.style.width = 'max-content';
        node.replaceChildren();

        const copyGap = id === 'mobileCompanyText' ? '28px' : '48px';
        const firstCopy = document.createElement('span');
        firstCopy.className = 'mobile-marquee-copy';
        firstCopy.style.paddingRight = copyGap;
        firstCopy.textContent = text;
        node.appendChild(firstCopy);

        // Measure one copy before deciding whether it needs to scroll.
        void node.offsetWidth;
        const overflow = firstCopy.getBoundingClientRect().width > node.parentElement.clientWidth;

        if(overflow){
            const secondCopy = document.createElement('span');
            secondCopy.className = 'mobile-marquee-copy';
            secondCopy.style.paddingRight = copyGap;
            secondCopy.textContent = text;
            node.appendChild(secondCopy);
            void node.offsetWidth;
            const oneCopyWidth = node.scrollWidth / 2;
            // Company news uses a calmer reading speed; leave the general ticker unchanged.
            const pixelsPerSecond = id === 'mobileCompanyText' ? 34 : 64;
            const duration = Math.max(12, oneCopyWidth / pixelsPerSecond);
            const animationName = id === 'mobileCompanyText'
                ? 'mobile-continuous-marquee'
                : 'mobile-general-marquee';
            node.style.animation = animationName + ' ' + duration + 's linear infinite';
        }
    }

    function refreshMobileRows(){
        if(!window.matchMedia || !window.matchMedia('(max-width:600px)').matches) return;
        ensureMobileRows();
        const companyText = companyNewsList.map(function(item){
            return [item.title, item.body].filter(Boolean).join(' — ');
        }).filter(Boolean).join('     ◆     ');
        const generalText = (Array.isArray(newsList) ? newsList : [])
            .map(function(item){ return item && item.title ? item.title : ''; })
            .filter(Boolean).join('     ◆     ');
        setMobileTickerText('mobileCompanyText', companyText);
        setMobileTickerText('mobileGeneralText', generalText);
    }

    function setCompanyMode(isCompany){
        const bar = document.querySelector('.bottom-bar');
        const title = document.getElementById('bottomTitle');

        if(bar){
            bar.classList.toggle('company-news-active', !!isCompany);
        }

        if(title){
            title.textContent = isCompany
                ? '📢 أخبار شركة الاتحاد'
                : '📰 آخر الأخبار';
        }
    }

    function clearCompanyTimer(){
        if(companyNewsTimer){
            clearTimeout(companyNewsTimer);
            companyNewsTimer = null;
        }
    }

    function renderCombinedNews(){
        if(typeof bottomMode === 'undefined' || bottomMode !== 'news') return;

        clearCompanyTimer();
        combinedNewsList = getCombinedNews();

        if(!combinedNewsList.length){
            setCompanyMode(false);
            showNewsMessage('لا توجد أخبار حالياً');
            return;
        }

        if(companyNewsIndex >= combinedNewsList.length){
            companyNewsIndex = 0;
        }

        const track = document.getElementById('newsTrack');
        if(!track) return;

        track.innerHTML = '';

        const itemData = combinedNewsList[companyNewsIndex];
        const item = document.createElement('div');
        item.className = itemData.isCompany
            ? 'news-item active company-news-item'
            : 'news-item active';

        const text = itemData.isCompany && itemData.body
            ? itemData.title + ' — ' + itemData.body
            : itemData.title;

        item.textContent = text;

        const separator = document.createElement('span');
        separator.className = itemData.isCompany
            ? 'news-separator company-news-separator'
            : 'news-separator';
        separator.textContent = '◆';
        item.appendChild(separator);

        track.appendChild(item);
        setCompanyMode(!!itemData.isCompany);

        // On phones, size the news item to its full text width and calculate
        // the travel time from the actual rendered width so long company news
        // cannot be replaced before its final character leaves the ticker.
        let mobileScrollDuration = 0;
        if(window.matchMedia && window.matchMedia('(max-width:600px)').matches){
            item.style.width = 'max-content';
            item.style.minWidth = 'max-content';
            item.style.maxWidth = 'none';
            item.style.flex = '0 0 auto';
            item.style.whiteSpace = 'nowrap';

            const viewportWidth = track.parentElement
                ? track.parentElement.clientWidth
                : window.innerWidth;
            const contentWidth = Math.max(item.scrollWidth, item.getBoundingClientRect().width);
            // The keyframes move from -100% to +100% of the item width,
            // so the actual travel distance is twice the rendered item width.
            const travelDistance = contentWidth * 2;
            const pixelsPerSecond = 32;
            mobileScrollDuration = Math.max(12000, (travelDistance / pixelsPerSecond) * 1000);
            item.style.animationDuration = (mobileScrollDuration / 1000) + 's';
        }

        companyNewsTimer = setTimeout(function(){
            if(typeof bottomMode === 'undefined' || bottomMode !== 'news') return;

            item.classList.remove('active');

            setTimeout(function(){
                if(typeof bottomMode === 'undefined' || bottomMode !== 'news') return;

                companyNewsIndex++;
                if(companyNewsIndex >= combinedNewsList.length){
                    companyNewsIndex = 0;
                    setCompanyMode(false);
                    if(typeof showMarketsMode === 'function'){
                        showMarketsMode();
                    }
                    return;
                }

                renderCombinedNews();
            }, 800);
        }, mobileScrollDuration
            ? mobileScrollDuration + 1800
            : (itemData.isCompany ? COMPANY_NEWS_DISPLAY_TIME : 7000));
    }

    // Replace only the news rotation. Markets continue using the existing function.
    window.startNews = function(){
        if(typeof marketTimer !== 'undefined' && marketTimer){
            clearTimeout(marketTimer);
            marketTimer = null;
        }

        if(typeof newsTimer !== 'undefined' && newsTimer){
            clearTimeout(newsTimer);
            newsTimer = null;
        }

        bottomMode = 'news';
        companyNewsIndex = 0;

        const newsTrack = document.getElementById('newsTrack');
        const marketsTrack = document.getElementById('marketsTrack');

        if(newsTrack){
            newsTrack.style.opacity = '1';
            newsTrack.style.pointerEvents = 'auto';
        }

        if(marketsTrack){
            marketsTrack.style.opacity = '0';
            marketsTrack.style.pointerEvents = 'none';
        }

        renderCombinedNews();
    };

    window.showNextNews = function(){
        renderCombinedNews();
    };

    function signature(items){
        return JSON.stringify(items.map(function(item){
            return [item.id, item.title, item.body, item.enabled, item.order, item.startAt, item.endAt];
        }));
    }

    async function loadCompanyNews(){
        try{
            const response = await fetch(getCompanyNewsEndpoint(), {cache:'no-store'});
            if(!response.ok) throw new Error('Company news server error');

            const data = await response.json();
            const items = Array.isArray(data) ? data.filter(function(item){
                return item && typeof item.title === 'string' && item.title.trim() !== '';
            }) : [];

            const newSignature = signature(items);
            const changed = newSignature !== lastCompanyNewsSignature;

            companyNewsList = items;
            lastCompanyNewsSignature = newSignature;

            // عند إضافة/تعديل خبر: لا نعيد الدورة من البداية ولا نختصرها.
            // نعيد بناء القائمة مع الحفاظ على موقعنا الحالي، فيدخل الخبر الجديد
            // بالدورة الطبيعية حسب ترتيب order.
            if(changed && typeof bottomMode !== 'undefined' && bottomMode === 'news'){
                const oldIndex = companyNewsIndex;
                const oldLength = combinedNewsList.length;
                combinedNewsList = getCombinedNews();

                if(oldLength === 0){
                    companyNewsIndex = 0;
                }else if(oldIndex >= combinedNewsList.length){
                    companyNewsIndex = 0;
                }else{
                    companyNewsIndex = oldIndex;
                }

                renderCombinedNews();
            }
        }catch(error){
            console.log('Company News Error:', error);
        }
    }


    // Large company-image carousel on the pricing board. Prices return after
    // each pass through the gallery; this does not alter price values or news data.
    const COMPANY_IMAGES_REFRESH_TIME = 30000;
    const COMPANY_IMAGE_DISPLAY_TIME = 12000;
    const PRICING_TABLE_DISPLAY_TIME = 120000;
    let companyImages = [];
    let companyImageIndex = 0;
    let imageCycleTimer = null;
    let imagePassActive = false;

    function getCompanyImagesEndpoint(){
        return (typeof SERVER !== 'undefined' ? SERVER : '') + '/company-images';
    }

    function stopCompanyVideo(){
        const video = document.getElementById('companyVideoDisplay');
        if(video){
            video.onended = null;
            video.onerror = null;
            video.oncanplay = null;
            video.pause();
            video.removeAttribute('src');
            video.load();
            video.style.display = 'none';
        }
    }

    function showPricingTable(){
        const table = document.getElementById('pricingTable');
        const stage = document.getElementById('companyImageStage');
        const image = document.getElementById('companyImageDisplay');
        stopCompanyVideo();
        if(image) image.style.display = 'none';
        document.body.classList.remove('company-image-fullscreen');
        if(table) table.style.display = '';
        if(stage) stage.style.display = 'none';
        imagePassActive = false;
        scheduleImageCycle(PRICING_TABLE_DISPLAY_TIME);
    }

    function scheduleImageCycle(delay){
        if(imageCycleTimer) clearTimeout(imageCycleTimer);
        imageCycleTimer = setTimeout(startImagePass, delay);
    }

    function startImagePass(){
        // The mobile pricing app shows prices only; keep the media carousel for large displays.
        if(window.matchMedia && window.matchMedia('(max-width:600px)').matches){
            showPricingTable();
            return;
        }
        if(!companyImages.length){
            showPricingTable();
            return;
        }
        const table = document.getElementById('pricingTable');
        const stage = document.getElementById('companyImageStage');
        const image = document.getElementById('companyImageDisplay');
        const video = document.getElementById('companyVideoDisplay');
        if(!table || !stage || !image || !video){
            scheduleImageCycle(PRICING_TABLE_DISPLAY_TIME);
            return;
        }
        imagePassActive = true;
        if(companyImageIndex >= companyImages.length) companyImageIndex = 0;
        table.style.display = 'none';
        if(stage.parentElement !== document.body) document.body.appendChild(stage);
        document.body.classList.add('company-image-fullscreen');
        stage.style.display = 'flex';
        showCompanyMedia();
    }

    function showCompanyMedia(){
        if(!imagePassActive) return;
        if(!companyImages.length || companyImageIndex >= companyImages.length){
            showPricingTable();
            return;
        }
        const item = companyImages[companyImageIndex];
        const image = document.getElementById('companyImageDisplay');
        const video = document.getElementById('companyVideoDisplay');
        if(!image || !video){
            showPricingTable();
            return;
        }
        if(imageCycleTimer) clearTimeout(imageCycleTimer);
        const isVideo = item.type === 'video' || String(item.mime || '').startsWith('video/');
        if(isVideo){
            image.style.display = 'none';
            video.style.display = 'block';
            video.muted = true;
            video.defaultMuted = true;
            video.playsInline = true;
            video.setAttribute('playsinline', '');
            video.setAttribute('muted', '');

            let videoFinished = false;
            function finishVideo(){
                if(videoFinished || !imagePassActive) return;
                videoFinished = true;
                if(imageCycleTimer) clearTimeout(imageCycleTimer);
                companyImageIndex = (companyImageIndex + 1) % companyImages.length;
                showPricingTable();
            }

            video.onended = finishVideo;
            video.onerror = function(){
                if(!imagePassActive) return;
                console.log('Company video failed to load; moving back to pricing table.', video.error ? video.error.code : 'unknown');
                finishVideo();
            };

            // Wait for the browser to buffer enough video before trying playback.
            // A slow start or a rejected play promise must not instantly hide the video.
            video.oncanplay = function(){
                if(!imagePassActive || videoFinished) return;
                const playAttempt = video.play();
                if(playAttempt && typeof playAttempt.catch === 'function'){
                    playAttempt.catch(function(error){
                        console.log('Company video playback will remain visible while retrying:', error && error.name ? error.name : error);
                        if(!imagePassActive || videoFinished) return;
                        setTimeout(function(){
                            if(!imagePassActive || videoFinished || !video.paused) return;
                            const retry = video.play();
                            if(retry && typeof retry.catch === 'function'){
                                retry.catch(function(retryError){
                                    console.log('Company video retry did not start:', retryError && retryError.name ? retryError.name : retryError);
                                });
                            }
                        }, 1500);
                    });
                }
            };

            // Safety fallback: allow slow networks time to buffer, but don't stall the slideshow forever.
            imageCycleTimer = setTimeout(finishVideo, 90000);
            video.src = item.url;
            video.load();
            return;
        }
        stopCompanyVideo();
        video.style.display = 'none';
        image.style.display = 'block';
        image.alt = item.name || 'صورة شركة الاتحاد';
        image.src = item.url;
        imageCycleTimer = setTimeout(function(){
            if(!imagePassActive) return;
            companyImageIndex = (companyImageIndex + 1) % companyImages.length;
            showPricingTable();
        }, COMPANY_IMAGE_DISPLAY_TIME);
    }

    async function loadCompanyImages(){
        // Do not download or rotate company photos/videos on mobile devices.
        if(window.matchMedia && window.matchMedia('(max-width:600px)').matches){
            companyImages = [];
            return;
        }
        try{
            const response = await fetch(getCompanyImagesEndpoint(), {cache:'no-store'});
            if(!response.ok) throw new Error('Company images server error');
            const data = await response.json();
            if(!Array.isArray(data)) return;
            companyImages = data.filter(function(item){
                return item && typeof item.url === 'string' && item.url.trim() !== ''
                    && (item.type === 'video' || String(item.mime || '').startsWith('video/')
                        || String(item.mime || '').startsWith('image/') || !item.mime);
            });
            if(!companyImages.length && imagePassActive){
                showPricingTable();
            }
        }catch(error){
            console.log('Company Images Error:', error);
        }
    }

    loadCompanyImages();
    setInterval(loadCompanyImages, COMPANY_IMAGES_REFRESH_TIME);
    scheduleImageCycle(PRICING_TABLE_DISPLAY_TIME);

    function addQrCode(){
        if(document.getElementById('boardQrCode')) return;

        const rows = [
            '00000000000000000000000000000000000000000',
            '00000000000000000000000000000000000000000',
            '00000000000000000000000000000000000000000',
            '00000000000000000000000000000000000000000',
            '00001111111000010000101101010011111110000',
            '00001000001000110001000011101010000010000',
            '00001011101011111010101111100010111010000',
            '00001011101010111000010010101010111010000',
            '00001011101011111111111110110010111010000',
            '00001000001011010000010001001010000010000',
            '00001111111010101010101010101011111110000',
            '00000000000011101010101001110000000000000',
            '00001011111000101110010110100011111000000',
            '00001010000010001100011101010011011110000',
            '00000100011100110111000010001100101100000',
            '00001110010100110100000111000110111000000',
            '00001011111110111011110000000001110000000',
            '00001000010101000001001110010010001110000',
            '00001011111001011111110001001111100100000',
            '00001011110011111001000111011110111000000',
            '00000011101101010001010110100101100010000',
            '00000101010111100010111100010011011110000',
            '00001111001100011111100010100111101100000',
            '00001000100110100011101001101101111110000',
            '00001001001001111101001100110101110110000',
            '00001010000010101001111101010110000010000',
            '00001001111101111010001001000000011100000',
            '00001000110001111110100011100101111110000',
            '00001001011010110110110010101111100100000',
            '00000000000011101010110101001000101010000',
            '00001111111001011101010011011010101000000',
            '00001000001011110001011001111000111110000',
            '00001011101010100100100000101111110110000',
            '00001011101011010001001111101100101110000',
            '00001011101011100011100011110011010000000',
            '00001000001001001011001101000000111000000',
            '00001111111010000111010010011111000100000',
            '00000000000000000000000000000000000000000',
            '00000000000000000000000000000000000000000',
            '00000000000000000000000000000000000000000',
            '00000000000000000000000000000000000000000'
        ];

        const qrHost = document.querySelector('.container') || document.body;

        const card = document.createElement('div');
        card.id = 'boardQrCode';
        card.innerHTML = '<div class="qr-label">امسح للوصول للوحة</div><div class="qr-grid" aria-label="رمز QR للوحة التسعير"></div>';

        const grid = card.querySelector('.qr-grid');
        rows.join('').split('').forEach(function(bit){
            const cell = document.createElement('span');
            cell.className = bit === '1' ? 'qr-black' : 'qr-white';
            grid.appendChild(cell);
        });

        qrHost.appendChild(card);

        const whatsappCard = document.createElement('div');
        whatsappCard.id = 'whatsappQrCode';
        whatsappCard.innerHTML = '<div class="qr-label">امسح للواتساب</div><img src="' + WHATSAPP_QR_IMAGE + '" alt="QR قناة واتساب">';
        qrHost.appendChild(whatsappCard);

        const telegramCard = document.createElement('div');
        telegramCard.id = 'telegramQrCode';
        telegramCard.innerHTML = '<div class="qr-label">امسح للتيلجرام</div><img src="' + TELEGRAM_QR_IMAGE + '" alt="QR قناة التيلجرام">';
        qrHost.appendChild(telegramCard);

        let qrIndex = 0;
        setInterval(function(){
            const board = document.getElementById('boardQrCode');
            const whatsapp = document.getElementById('whatsappQrCode');
            const telegram = document.getElementById('telegramQrCode');
            if(!board || !whatsapp || !telegram) return;

            qrIndex = (qrIndex + 1) % 3;
            board.style.display = qrIndex === 0 ? 'block' : 'none';
            whatsapp.style.display = qrIndex === 1 ? 'block' : 'none';
            telegram.style.display = qrIndex === 2 ? 'block' : 'none';
        }, QR_ROTATION_TIME);
    }

    const style = document.createElement('style');
    style.textContent = `
        .bottom-bar.company-news-active{
            border-color:rgba(244,196,48,0.85);
            box-shadow:0 0 10px rgba(244,196,48,0.18);
        }
        .bottom-bar.company-news-active .bottom-title{
            background:#f4c430;
            color:#0b1b3d;
        }
        .company-news-item{
            color:#f4c430 !important;
        }
        .company-news-separator{
            color:#f4c430 !important;
        }
        #boardQrCode,
        #whatsappQrCode,
        #telegramQrCode{
            position:fixed;
            left:12px;
            bottom:45px;
            z-index:2500;
            width:142px;
            padding:7px;
            background:#fff;
            border:2px solid #f4c430;
            border-radius:10px;
            box-shadow:0 0 14px rgba(244,196,48,0.28);
            direction:rtl;
        }
        #whatsappQrCode,
        #telegramQrCode{
            display:none;
        }
        #whatsappQrCode .qr-label,
        #telegramQrCode .qr-label,
        #boardQrCode .qr-label{
            color:#0b1b3d;
            background:#fff;
            text-align:center;
            font-size:11px;
            font-weight:bold;
            line-height:16px;
            margin-bottom:4px;
            white-space:nowrap;
        }
        #whatsappQrCode img,
        #telegramQrCode img{
            display:block;
            width:124px;
            height:124px;
            object-fit:contain;
            background:#fff;
        }
        #boardQrCode .qr-grid{
            width:124px;
            height:124px;
            display:grid;
            grid-template-columns:repeat(41,1fr);
            grid-template-rows:repeat(41,1fr);
            background:#fff;
        }
        #boardQrCode .qr-grid span{display:block;}
        #boardQrCode .qr-black{background:#000;}
        #boardQrCode .qr-white{background:#fff;}
        @media screen and (max-width:600px){
            #boardQrCode,
            #whatsappQrCode,
            #telegramQrCode{
                position:static;
                align-self:center;
                margin:12px auto 58px;
                width:100px;
            }
        }
        @media screen and (max-width:900px){
            #boardQrCode,
            #whatsappQrCode,
            #telegramQrCode{
                left:6px;
                bottom:32px;
                width:94px;
                padding:4px;
                border-width:1px;
                border-radius:7px;
            }
            #whatsappQrCode .qr-label,
            #telegramQrCode .qr-label,
            #boardQrCode .qr-label{
                font-size:7px;
                line-height:10px;
                margin-bottom:2px;
            }
            #whatsappQrCode img,
            #telegramQrCode img{
                width:84px;
                height:84px;
            }
            #boardQrCode .qr-grid{
                width:84px;
                height:84px;
            }
        }
        /* Mobile-only permanent three-section news panel. */
        @media screen and (max-width:600px){
            .bottom-bar{display:none !important;}
            #mobileNewsRows{
                position:fixed;left:2%;bottom:5px;width:96%;height:114px;
                display:flex;flex-direction:column;direction:rtl;overflow:hidden;
                z-index:1000;background:rgba(11,27,61,.96);
                border:1px solid rgba(244,196,48,.55);border-radius:9px;
                box-shadow:0 2px 12px rgba(0,0,0,.28);
            }
            .mobile-news-row{
                height:38px;min-height:38px;display:flex;align-items:center;
                overflow:hidden;border-bottom:1px solid rgba(244,196,48,.22);
            }
            .mobile-news-row:last-child{border-bottom:0;}
            .mobile-news-label{
                flex:0 0 94px;height:100%;display:flex;align-items:center;
                justify-content:center;padding:0 3px;box-sizing:border-box;
                background:rgba(244,196,48,.12);color:#f4c430;
                font-size:10px;font-weight:800;white-space:nowrap;
            }
            .mobile-company-row .mobile-news-label{background:rgba(244,196,48,.2);}
            .mobile-general-row .mobile-news-label{color:#fff;}
            .mobile-news-window,.mobile-markets-window{
                flex:1;min-width:0;height:100%;overflow:hidden;position:relative;
                display:flex;align-items:center;color:#fff;
            }
            .mobile-company-row .mobile-news-window,
            .mobile-general-row .mobile-news-window{
                direction:ltr;
                justify-content:flex-start;
            }
            .mobile-news-text{
                display:flex;align-items:center;flex-direction:row;
                direction:ltr;white-space:nowrap;width:max-content;
                min-width:max-content;padding:0 12px;font-size:11px;
                font-weight:700;will-change:transform;
            }
            .mobile-marquee-copy{
                display:inline-block;flex:0 0 auto;direction:rtl;
                white-space:nowrap;padding-right:48px;
            }
            .mobile-company-row .mobile-news-text{color:#f4c430;}
            #mobileMarketsContent{
                display:flex;align-items:center;justify-content:center;
                flex-direction:row;gap:5px;width:100%;min-width:0;
                height:100%;white-space:nowrap;overflow:hidden;
                animation:none !important;transform:none !important;
            }
            #mobileMarketsContent .market-item{
                width:0;min-width:0;flex:1 1 0;
                font-size:7px;gap:2px;padding:0 3px;
                white-space:nowrap;justify-content:center;overflow:hidden;
            }
            #mobileMarketsContent .market-item > span:last-child{
                display:none !important;
            }
            #mobileMarketsContent .market-item > span:nth-last-child(2){
                display:inline-flex !important;
                flex:0 0 auto;
            }
            #mobileMarketsContent .market-item + .market-item{
                border-inline-start:1px solid rgba(244,196,48,.45);
                padding-inline-start:5px;
            }
            #mobileMarketsContent .market-symbol,
            #mobileMarketsContent .market-price{
                white-space:nowrap;flex:0 1 auto;
            }
            /* Both mobile news rows scroll continuously from right to left. */
            @keyframes mobile-continuous-marquee{
                from{transform:translateX(-50%);}
                to{transform:translateX(0);}
            }
            @keyframes mobile-general-marquee{
                from{transform:translateX(0);}
                to{transform:translateX(-50%);}
            }
        }
        /* Mobile-only polish: keep QR codes on large displays, not phones. */
        @media screen and (max-width:600px){
            #boardQrCode,
            #whatsappQrCode,
            #telegramQrCode{
                display:none !important;
            }
            .bottom-bar{
                height:34px;
                bottom:5px;
            }
            .bottom-title{
                font-size:.72rem;
                padding:0 8px;
            }
            .news-item{
                width:max-content;
                min-width:max-content;
                max-width:none;
                justify-content:flex-start;
                overflow:visible;
                text-overflow:clip;
                white-space:nowrap;
                font-size:.74rem;
                line-height:34px;
                padding:0 8px;
                will-change:transform;
                animation-name:mobile-news-marquee;
                animation-timing-function:linear;
                animation-iteration-count:1;
                animation-fill-mode:both;
            }
            @keyframes mobile-news-marquee{
                from{transform:translateX(-100%);}
                to{transform:translateX(100%);}
            }
        }
    `;
    document.head.appendChild(style);

    addQrCode();
    loadCompanyNews();
    setInterval(loadCompanyNews, COMPANY_NEWS_REFRESH_TIME);
    if(window.matchMedia && window.matchMedia('(max-width:600px)').matches){
        ensureMobileRows();
        refreshMobileRows();
        setInterval(refreshMobileRows, 3000);
    }

    // Start once after the page's original scripts have initialized.
    setTimeout(function(){
        if(typeof bottomMode !== 'undefined'){
            window.startNews();
        }
    }, 50);
})();
