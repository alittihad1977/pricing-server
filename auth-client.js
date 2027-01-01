(function(){
'use strict';
const API='https://pricing-server-yjam.onrender.com', KEY='alittihad_auth_session';
try{localStorage.removeItem('alittihad-chat-font')}catch(e){}
let token=localStorage.getItem(KEY)||'', user=null, challengeId='', pendingAvatar=undefined, pendingCover=undefined;
const $=id=>document.getElementById(id);
const css=[
'#authEntry{display:flex;align-items:center;justify-content:center;width:100%;min-height:40px;border:1px solid rgba(244,196,48,.55);border-radius:8px;padding:8px 10px;background:rgba(244,196,48,.12);color:#f4c430;font:bold 13px Arial;cursor:pointer}',
'#authOverlay{position:fixed;inset:0;z-index:12000;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.72);direction:rtl;font-family:Arial}',
'#authCard{width:min(420px,100%);max-height:90vh;overflow:auto;background:#102247;border:1px solid rgba(244,196,48,.5);border-radius:18px;padding:20px;color:#fff;box-shadow:0 18px 60px #0008}',
'#authCard h2{margin:0 0 8px;color:#f4c430;font-size:21px}#authCard p{font-size:13px;line-height:1.7;color:#d6deed}',
'#authCard label{display:block;margin:13px 0 6px;font-size:13px;font-weight:bold}#authCard input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #657493;border-radius:9px;background:#091a38;color:#fff;font-size:16px}',
'#authCard button{border:0;border-radius:9px;padding:11px 14px;font-size:14px;font-weight:bold;cursor:pointer}#authCard button:disabled{opacity:.55}',
'.auth-primary{width:100%;margin-top:14px;background:#f4c430;color:#102247}.auth-secondary{background:rgba(255,255,255,.1);color:#fff}',
'.auth-link{display:block;width:100%;margin-top:11px;background:transparent;color:#f4c430}.auth-row{display:flex;gap:8px;margin-top:12px}.auth-row button{flex:1}',
'#authMessage{min-height:22px;margin:10px 0;color:#f4c430;font-size:13px;line-height:1.6}#authClose{float:left;background:transparent;color:#fff;font-size:22px;padding:0 5px}',
'#authUserEmail{direction:ltr;text-align:left;overflow-wrap:anywhere;color:#f4c430}.auth-muted{color:#aebbd2!important;font-size:12px!important}.auth-view[hidden]{display:none!important}'
].join('');
const st=document.createElement('style');st.textContent=css+"\n#authCard{background:linear-gradient(155deg,#142b52 0%,#0b1932 100%);border:1px solid rgba(244,196,48,.24);border-radius:24px;padding:22px;box-shadow:0 24px 80px rgba(0,0,0,.48)}\n#authCard h2{font-size:22px;letter-spacing:-.3px}\n.auth-profile{padding-top:4px}\n.profile-top{display:flex;align-items:center;gap:14px;padding:17px 15px;margin:12px 0 23px;border:1px solid rgba(244,196,48,.18);border-radius:18px;background:linear-gradient(110deg,rgba(244,196,48,.13),rgba(255,255,255,.035))}\n.profile-avatar{width:58px;height:58px;flex:0 0 58px;display:grid;place-items:center;border-radius:19px;background:linear-gradient(145deg,#f7d96b,#dba91a);color:#142747;font-size:27px;font-weight:900;box-shadow:0 8px 22px rgba(244,196,48,.2)}\n.profile-heading{min-width:0}.profile-kicker{font-size:11px;color:#e4c96f}.profile-heading h3{margin:5px 0 8px;color:#fff;font-size:17px}.profile-status{display:inline-flex;align-items:center;gap:6px;color:#b9d9c7;font-size:11px}.profile-status i{width:7px;height:7px;border-radius:50%;background:#4bd28b;box-shadow:0 0 0 3px rgba(75,210,139,.13)}\n.profile-section-title{display:flex;align-items:center;justify-content:space-between;margin:0 2px 9px;color:#e9edf6;font-size:13px;font-weight:700}.profile-info{display:flex;align-items:center;gap:11px;padding:13px;border:1px solid rgba(255,255,255,.08);border-radius:14px;background:rgba(5,17,37,.55)}\n.profile-info-icon{width:36px;height:36px;display:grid;place-items:center;border-radius:11px;background:rgba(244,196,48,.13);color:#f4c430;font-size:18px}.profile-info-copy{display:flex;flex:1;min-width:0;flex-direction:column;gap:4px}.profile-info-copy small{color:#aebbd2;font-size:11px}.profile-info-copy strong{color:#fff;font-size:13px;direction:ltr;text-align:right;overflow-wrap:anywhere}.profile-check{color:#66d59a;font-size:17px}\n.phone-title{margin-top:21px}.phone-title small{color:#aebbd2;font-weight:400;font-size:11px}.profile-phone{padding:13px!important;border-color:rgba(255,255,255,.14)!important;background:rgba(5,17,37,.65)!important;border-radius:13px!important}.profile-hint{margin:7px 2px 2px}.profile-save{margin-top:17px!important;padding:14px!important;border-radius:13px!important;box-shadow:0 7px 20px rgba(244,196,48,.15)}\n.profile-actions{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:11px}.profile-actions button{min-height:44px;padding:10px 8px;font-size:12px}.profile-actions button span{margin-left:4px;font-size:15px}.profile-logout{color:#ffb0a8!important;border:1px solid rgba(255,130,115,.18)!important;background:rgba(255,100,85,.07)!important}\n.profile-actions button:active,.profile-save:active{transform:scale(.985)}"+"\n#authOverlay{padding:0;background:#08172e}\n#authCard{width:100%;height:100%;max-height:100dvh;min-height:100dvh;overflow-y:auto;box-sizing:border-box;border:0;border-radius:0;padding:18px 18px 30px;background:linear-gradient(180deg,#10264a 0%,#0a1830 100%);box-shadow:none}\n#authClose{position:sticky;top:0;z-index:3;margin-bottom:0;background:rgba(255,255,255,.09);border-radius:50%;width:34px;height:34px}\n#authCard:has(#vProfile:not([hidden])){padding-top:12px}\n#authCard:has(#vProfile:not([hidden]))>h2,#authCard:has(#vProfile:not([hidden]))>p{display:none}\n.social-cover{height:132px;margin:8px -18px 0;padding:18px 20px;box-sizing:border-box;display:flex;align-items:flex-start;justify-content:space-between;border-radius:0 0 24px 24px;background:radial-gradient(circle at 80% 15%,rgba(255,255,255,.22),transparent 30%),linear-gradient(120deg,#183c68,#b48b25);color:#fff;font-size:11px;font-weight:bold;letter-spacing:1px}\n.social-profile-head{position:relative;display:flex;align-items:flex-end;gap:13px;margin:-42px 0 12px;padding:0 4px}\n.avatar-picker{position:relative;width:94px;height:94px;flex:0 0 94px;border:4px solid #102247;border-radius:50%;background:linear-gradient(145deg,#f4d66d,#bd8d19);display:grid;place-items:center;overflow:visible;cursor:pointer}\n.avatar-picker img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}\n.avatar-picker span{position:absolute;bottom:0;left:0;width:27px;height:27px;border:2px solid #102247;border-radius:50%;display:grid;place-items:center;background:#f4c430;color:#102247;font-size:20px}\n.social-name-block{flex:1;min-width:0;padding-bottom:9px}.social-name-block h3{margin:0 0 8px;color:#fff;font-size:19px;overflow-wrap:anywhere}\n.social-edit-badge{margin-bottom:10px;padding:8px 10px!important;border:1px solid rgba(244,196,48,.45)!important;background:rgba(244,196,48,.1)!important;color:#f4d66d!important;font-size:11px!important}\n.social-intro{margin:15px 2px 20px;color:#b9c7dc;font-size:12px}\n.social-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:13px 11px}.social-field{min-width:0}.social-field.full{grid-column:1/-1}\n#authCard .social-field label{margin:0 2px 7px;color:#e9edf6;font-size:12px}.social-field label small{color:#9eacc5;font-size:10px;font-weight:normal;margin-right:4px}\n#authCard .social-field input,#authCard .social-field select,#authCard .social-field textarea{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.13);border-radius:12px;padding:12px;background:rgba(4,17,38,.72);color:#fff;font:14px Arial;outline:none}\n#authCard .social-field select{min-height:45px}#authCard .social-field textarea{resize:vertical;line-height:1.6}\n.social-divider{height:1px;margin:22px 0 17px;background:rgba(255,255,255,.1)}.profile-info{margin-bottom:14px}.phone-field{margin-top:13px}\n.profile-save{margin-top:19px!important;padding:14px!important;border-radius:13px!important}.profile-actions{margin-top:12px;padding-bottom:8px}\n#authMessage{position:sticky;bottom:0;padding:7px 0;background:linear-gradient(transparent,#0a1830 35%)}\n@media(min-width:700px){#authOverlay{background:rgba(0,0,0,.72)}#authCard{width:min(560px,100%);height:92vh;min-height:0;max-height:92vh;margin:auto;border:1px solid rgba(244,196,48,.25);border-radius:20px;padding:20px 24px}}";document.head.appendChild(st);
/* Hide the RTL-side native scrollbar inside the full-screen mobile account panel. */
const authEdgeFixStyle=document.createElement('style');
authEdgeFixStyle.textContent='@media(max-width:699px){#authCard{scrollbar-width:none}#authCard::-webkit-scrollbar{display:none;width:0;height:0}}';
document.head.appendChild(authEdgeFixStyle);
const profileModeStyle=document.createElement('style');profileModeStyle.textContent='.avatar-picker{box-sizing:border-box;overflow:hidden!important;isolation:isolate;clip-path:circle(50%)}.avatar-picker img{position:absolute;inset:4px;width:calc(100% - 8px);height:calc(100% - 8px);max-width:none;max-height:none;box-sizing:border-box;border-radius:50%;object-fit:cover;clip-path:circle(50%)}.profile-summary-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}.profile-summary-item{display:flex;flex-direction:column;gap:7px;padding:14px;border:1px solid rgba(255,255,255,.09);border-radius:14px;background:rgba(5,17,37,.55);min-width:0}.profile-summary-item small{color:#aebbd2;font-size:11px}.profile-summary-item strong{color:#fff;font-size:14px;overflow-wrap:anywhere;line-height:1.6}.profile-summary-wide{grid-column:1/-1}.profile-actions{margin-top:18px}.privacy-control{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;padding:8px 10px;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:rgba(255,255,255,.035)}.privacy-control label{margin:0!important;color:#aebbd2;font-size:11px!important;font-weight:normal!important}.privacy-control select{max-width:142px;padding:7px 9px;border:1px solid #657493;border-radius:8px;background:#091a38;color:#fff;font-size:12px}#editPanel[hidden],#displayPanel[hidden]{display:none!important}';document.head.appendChild(profileModeStyle);
const profileViewStyle=document.createElement('style');profileViewStyle.textContent="\n#vProfile{padding-bottom:26px}\n#displayPanel{padding-bottom:8px}\n.profile-view-cover{height:142px;margin:8px -18px 0;padding:18px 20px;box-sizing:border-box;display:flex;align-items:flex-start;justify-content:space-between;border-radius:0 0 25px 25px;background:radial-gradient(circle at 18% 20%,rgba(255,255,255,.22),transparent 30%),linear-gradient(125deg,#183c68 0%,#244c70 48%,#b48b25 100%);color:#fff}\n.profile-cover-brand{font-size:11px;font-weight:800;letter-spacing:1.5px}.profile-cover-caption{font-size:11px;color:rgba(255,255,255,.85)}\n.profile-view-hero{position:relative;display:flex;align-items:center;flex-direction:column;margin-top:-58px;text-align:center}\n.profile-view-avatar{width:112px;height:112px;padding:5px;box-sizing:border-box;border:1px solid rgba(244,196,48,.72);border-radius:50%;background:#102247;box-shadow:0 8px 26px rgba(0,0,0,.32)}\n.profile-view-avatar img{display:block;width:100%;height:100%;border-radius:50%;object-fit:cover}\n.profile-view-hero h3{margin:12px 0 7px;color:#fff;font-size:21px;font-weight:800;overflow-wrap:anywhere}\n.profile-view-tag{display:inline-flex;align-items:center;gap:7px;color:#b8c8df;font-size:11px}\n.profile-view-tag i{width:7px;height:7px;border-radius:50%;background:#55d69a;box-shadow:0 0 0 3px rgba(85,214,154,.13)}\n.profile-view-edit{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:45px;margin:17px 0 18px;border:1px solid rgba(244,196,48,.4)!important;border-radius:13px!important;background:linear-gradient(110deg,rgba(244,196,48,.18),rgba(244,196,48,.08))!important;color:#f4d66d!important;font-size:13px!important}\n.profile-view-edit span{font-size:17px}\n.profile-view-section{margin:0 0 13px;padding:15px;border:1px solid rgba(255,255,255,.085);border-radius:17px;background:linear-gradient(145deg,rgba(255,255,255,.055),rgba(5,17,37,.48))}\n.profile-view-section-heading{display:flex;align-items:center;gap:9px;margin:0 0 13px}\n.profile-view-section-heading h4{margin:0;color:#f2f5fb;font-size:13px;font-weight:700}\n.profile-view-symbol{display:grid;place-items:center;width:29px;height:29px;border-radius:9px;background:rgba(244,196,48,.13);color:#f4c430;font-size:17px}\n.profile-bio-card p{margin:0;color:#d4deed;font-size:13px;line-height:1.9;overflow-wrap:anywhere}\n.profile-view-facts{display:grid;grid-template-columns:1fr 1fr;gap:9px}\n.profile-view-fact{display:flex;align-items:center;gap:10px;min-width:0;padding:12px;border:1px solid rgba(255,255,255,.06);border-radius:12px;background:rgba(4,17,38,.45)}\n.profile-view-fact-icon{display:grid;place-items:center;width:34px;height:34px;flex:0 0 34px;border-radius:10px;background:rgba(244,196,48,.11);color:#f4c430;font-size:17px}\n.profile-view-fact div,.profile-view-contact div{display:flex;flex-direction:column;gap:5px;min-width:0}\n.profile-view-fact small,.profile-view-contact small{color:#9eacc5;font-size:10px}\n.profile-view-fact strong,.profile-view-contact strong{color:#fff;font-size:12px;line-height:1.6;overflow-wrap:anywhere}\n.profile-view-contact{display:flex;align-items:center;gap:11px;padding:11px 0}\n.profile-view-contact+.profile-view-contact{border-top:1px solid rgba(255,255,255,.075)}\n.profile-view-contact-icon{display:grid;place-items:center;width:36px;height:36px;flex:0 0 36px;border-radius:11px;background:rgba(244,196,48,.12);color:#f4c430;font-size:17px}\n.profile-view-contact div{flex:1}\n.profile-view-contact-check{color:#66d59a;font-size:16px}\n.profile-view-actions{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:16px 0 5px}\n.profile-view-actions button{min-height:44px;padding:10px 7px;font-size:11px}\n@media(min-width:700px){.profile-view-cover{margin-left:-24px;margin-right:-24px}.profile-view-actions button{font-size:12px}}\n@media(max-width:360px){.profile-view-facts{grid-template-columns:1fr}.profile-view-actions{grid-template-columns:1fr}}\n";document.head.appendChild(profileViewStyle);const facebookProfileStyle=document.createElement('style');facebookProfileStyle.textContent="\n#vProfile{background:#f0f2f5!important;color:#1c1e21!important;padding:0 0 28px!important}#vProfile #displayPanel{background:#f0f2f5!important;color:#1c1e21!important;padding-bottom:20px!important}#vProfile .fb-cover{height:176px;margin:0 -18px;background:#d8e0eb;overflow:hidden}#vProfile .fb-cover-art{height:100%;position:relative;display:flex;flex-direction:column;justify-content:flex-end;gap:5px;padding:18px 22px;box-sizing:border-box;color:#fff;background:linear-gradient(180deg,rgba(7,20,43,.05),rgba(7,20,43,.72)),radial-gradient(circle at 78% 24%,rgba(244,196,48,.5),transparent 24%),linear-gradient(125deg,#244d77,#17304e 58%,#b48b25)}#vProfile .fb-cover-art span{font-size:12px;font-weight:900;letter-spacing:1.8px}#vProfile .fb-cover-art small{font-size:11px;color:#fff}#vProfile .fb-cover-art.has-cover{background-position:center;background-size:cover;background-repeat:no-repeat}#vProfile .fb-cover-edit{position:absolute;left:12px;top:12px;padding:8px 11px!important;border:0!important;border-radius:7px!important;background:rgba(0,0,0,.55)!important;color:#fff!important;font-size:11px!important}#vProfile .cover-editor{position:relative;height:126px;margin:0 0 12px;border-radius:12px;overflow:hidden;background:linear-gradient(125deg,#244d77,#17304e 58%,#b48b25)}#vProfile .cover-editor img{width:100%;height:100%;object-fit:cover;display:block}#vProfile .cover-editor button{position:absolute;left:10px;bottom:10px;background:rgba(0,0,0,.62)!important;color:#fff!important;border:1px solid #ffffff55!important;font-size:11px!important}#vProfile .fb-profile-head{position:relative;display:flex;align-items:flex-end;gap:14px;margin:-38px 0 0;padding:0 16px 14px;background:#fff;border-bottom:1px solid #dddfe2}#vProfile .fb-avatar-wrap{width:116px;height:116px;flex:0 0 116px;padding:4px;border-radius:50%;background:#fff;box-sizing:border-box;box-shadow:0 1px 3px #0002}#vProfile .fb-avatar-wrap img{width:100%;height:100%;display:block;border-radius:50%;object-fit:cover;background:#d8e0eb}#vProfile .fb-profile-main{min-width:0;padding-bottom:7px}#vProfile .fb-profile-main h3{margin:0 0 7px;color:#1c1e21;font-size:21px;font-weight:800;overflow-wrap:anywhere}#vProfile .fb-profile-main p{margin:0;color:#65676b;font-size:11px}#vProfile .fb-member-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#31a24c;margin-left:4px}#vProfile .fb-friend-count{color:#65676b}#vProfile .fb-profile-actions{padding:12px 16px;background:#fff}#vProfile .profile-view-edit{width:100%;min-height:40px;margin:0;border:0!important;border-radius:7px!important;background:#e4e6eb!important;color:#050505!important;font-size:13px!important;font-weight:700}#vProfile .fb-tabs{display:flex;gap:0;padding:0 8px;background:#fff;border-bottom:1px solid #dddfe2;overflow-x:auto;scrollbar-width:none}#vProfile .fb-tabs::-webkit-scrollbar{display:none}#vProfile .fb-tab{flex:1;min-width:65px;padding:14px 8px;border:0;border-bottom:3px solid transparent;border-radius:0;background:transparent;color:#65676b;font-size:12px;font-weight:700;white-space:nowrap}#vProfile .fb-tab.active{color:#216fdb;border-bottom-color:#216fdb}#vProfile .fb-tab-panel{padding:12px 10px 0}#vProfile .fb-card{margin:0 0 12px;padding:16px;border-radius:10px;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.12);color:#1c1e21}#vProfile .fb-card h4{margin:0 0 12px;font-size:16px;color:#1c1e21}#vProfile .fb-intro-card p{margin:0;color:#1c1e21;font-size:13px;line-height:1.8;overflow-wrap:anywhere}#vProfile .fb-mini-facts{display:flex;gap:10px;flex-wrap:wrap;margin-top:13px;padding-top:12px;border-top:1px solid #e4e6eb;color:#65676b;font-size:12px}#vProfile .fb-mini-facts b{color:#1c1e21;font-weight:600}#vProfile .fb-section-title{padding-bottom:12px;border-bottom:1px solid #e4e6eb;font-size:16px;font-weight:800;color:#1c1e21}#vProfile .fb-empty-posts{text-align:center;padding:28px 16px}#vProfile .fb-empty-icon{width:48px;height:48px;display:grid;place-items:center;margin:0 auto 12px;border-radius:50%;background:#e4e6eb;color:#65676b;font-size:23px}#vProfile .fb-empty-posts strong{display:block;color:#1c1e21;font-size:14px}#vProfile .fb-empty-posts p{margin:8px 0 0;color:#65676b;font-size:12px;line-height:1.7}#vProfile .fb-about-row{display:flex;align-items:center;gap:12px;padding:13px 0;border-bottom:1px solid #f0f2f5}#vProfile .fb-about-row:last-child{border-bottom:0}#vProfile .fb-about-row>span{width:36px;height:36px;display:grid;place-items:center;border-radius:50%;background:#e4e6eb;color:#65676b;font-size:17px;flex:0 0 36px}#vProfile .fb-about-row div{display:flex;flex-direction:column;gap:4px;min-width:0}#vProfile .fb-about-row small{color:#65676b;font-size:11px}#vProfile .fb-about-row strong{color:#1c1e21;font-size:13px;overflow-wrap:anywhere;line-height:1.6}#vProfile .fb-profile-settings{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:12px 10px}#vProfile .fb-profile-settings button{min-height:42px;border-radius:7px!important;font-size:11px}#vProfile #editPanel{margin:12px 10px;padding:16px;border-radius:10px;background:#fff;color:#1c1e21}@media(min-width:700px){#vProfile .fb-cover{margin-left:-24px;margin-right:-24px}#vProfile .fb-profile-head{padding-left:24px;padding-right:24px}#vProfile .fb-profile-actions{padding-left:24px;padding-right:24px}}@media(max-width:380px){#vProfile .fb-avatar-wrap{width:96px;height:96px;flex-basis:96px}#vProfile .fb-profile-main h3{font-size:18px}#vProfile .fb-tab{font-size:11px;padding-left:5px;padding-right:5px}}";document.head.appendChild(facebookProfileStyle);
const mobileCoverBoundsFix=document.createElement('style');mobileCoverBoundsFix.textContent='@media(max-width:699px){#vProfile .fb-cover{display:block;width:calc(100% + 36px)!important;max-width:none!important;min-width:0!important;margin-left:-18px!important;margin-right:-18px!important;box-sizing:border-box!important;overflow:hidden}#vProfile .fb-cover-art{display:flex;width:100%;min-width:0;max-width:100%;box-sizing:border-box;background-position:center center}}';document.head.appendChild(mobileCoverBoundsFix);
const pricingBoardPalette=document.createElement('style');
pricingBoardPalette.textContent=`
@media(max-width:699px){
#authCard{background:linear-gradient(155deg,#102247 0%,#0b1b3d 100%)!important;border-color:rgba(244,196,48,.42)!important;color:#fff!important}
#authCard input,#authCard select,#authCard textarea{background:#091a38!important;border-color:#657493!important;color:#fff!important}
#authCard .auth-primary{background:linear-gradient(100deg,#f4c430,#e5b51f)!important;color:#0b1b3d!important}
#authCard .auth-secondary{background:linear-gradient(100deg,#1f3c88,#0d6efd)!important;color:#fff!important}
#vProfile,#vProfile #displayPanel{background:#0b1b3d!important;color:#fff!important}
#vProfile .fb-cover-art{background-color:#102247!important;color:#fff!important}
#vProfile .fb-profile-head,#vProfile .fb-profile-actions,#vProfile .fb-tabs{background:#102247!important;border-color:rgba(244,196,48,.2)!important}
#vProfile .fb-avatar-wrap{background:#0b1b3d!important;border:2px solid #f4c430!important;box-shadow:0 2px 12px rgba(0,0,0,.35)!important}
#vProfile .fb-avatar-wrap img{background:#102247!important}
#vProfile .fb-profile-main h3,#vProfile .fb-card h4,#vProfile .fb-section-title,#vProfile .fb-intro-card p,#vProfile .fb-mini-facts b,#vProfile .fb-about-row strong{color:#fff!important}
#vProfile .fb-profile-main p,#vProfile .fb-friend-count,#vProfile .fb-mini-facts,#vProfile .fb-about-row small{color:#c4d1e5!important}
#vProfile .fb-member-dot{background:#f4c430!important}
#vProfile .profile-view-edit{background:linear-gradient(100deg,#f4c430,#e5b51f)!important;color:#0b1b3d!important;border:0!important}
#vProfile .fb-tab{color:#c4d1e5!important}
#vProfile .fb-tab.active{color:#f4c430!important;border-bottom-color:#f4c430!important}
#vProfile .fb-card{background:linear-gradient(145deg,#142b52,#102247)!important;border:1px solid rgba(244,196,48,.2)!important;box-shadow:0 4px 14px rgba(0,0,0,.18)!important;color:#fff!important}
#vProfile .fb-intro-card p,#vProfile .fb-empty-posts strong{color:#fff!important}
#vProfile .fb-mini-facts{border-top-color:rgba(244,196,48,.2)!important}
#vProfile .fb-section-title{border-bottom-color:rgba(244,196,48,.22)!important}
#vProfile .fb-empty-icon,#vProfile .fb-about-row>span{background:rgba(31,60,136,.72)!important;color:#f4c430!important}
#vProfile .fb-empty-posts p{color:#c4d1e5!important}
#vProfile .fb-about-row{border-bottom-color:rgba(255,255,255,.1)!important}
#vProfile #editPanel{background:#102247!important;color:#fff!important;border:1px solid rgba(244,196,48,.24)!important}
#vProfile #editPanel label,#vProfile #editPanel small{color:#e2e9f4!important}
#vProfile #editPanel input,#vProfile #editPanel select,#vProfile #editPanel textarea{background:#091a38!important;border:1px solid #657493!important;color:#fff!important}
#vProfile .privacy-control{background:rgba(9,26,56,.75)!important;border-color:rgba(244,196,48,.18)!important}
#vProfile .privacy-control label{color:#d5dfef!important}
#vProfile .privacy-control select{background:#091a38!important;border-color:#657493!important;color:#fff!important}
#vProfile .fb-profile-settings{background:#102247!important}
#vProfile .fb-profile-settings button{background:linear-gradient(100deg,#1f3c88,#0d6efd)!important;color:#fff!important}
}
`;
document.head.appendChild(pricingBoardPalette);

const profileHeaderPencilStyle=document.createElement('style');
profileHeaderPencilStyle.id='profile-header-pencil-layout';
profileHeaderPencilStyle.textContent=`
@media(max-width:699px){
#vProfile .fb-profile-head{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:0;margin:-48px 0 0;padding:0 16px 16px;position:relative;text-align:center}
#vProfile .fb-avatar-wrap{width:112px;height:112px;flex:0 0 112px}
#vProfile .fb-profile-main{width:100%;padding:9px 34px 0}
#vProfile .fb-profile-main h3{margin:0 0 6px}
#vProfile .fb-profile-main p{line-height:1.6}
#vProfile .fb-profile-head .profile-view-edit{position:absolute;left:calc(50% - 72px);top:78px;width:32px;height:32px;min-height:32px;margin:0;padding:0!important;display:grid;place-items:center;border:2px solid #102247!important;border-radius:50%!important;background:#f4c430!important;color:#0b1b3d!important;font-size:17px!important;line-height:1!important;box-shadow:0 2px 8px #0005}
#vProfile .fb-profile-actions{display:none!important}
#vProfile .fb-profile-head{border-bottom:0!important;padding-bottom:8px!important}
#vProfile .fb-intro-card{margin:0!important;padding:2px 22px 16px!important;border:0!important;border-bottom:1px solid rgba(244,196,48,.18)!important;border-radius:0!important;background:#102247!important;box-shadow:none!important;text-align:center}
#vProfile .fb-intro-card h4{margin:0 0 6px!important;color:#f4c430!important;font-size:11px!important;font-weight:700!important;letter-spacing:.2px}
#vProfile .fb-intro-card p{max-width:480px;margin:0 auto!important;color:#d5dfef!important;font-size:13px!important;line-height:1.8!important;text-align:center}
#vProfile .fb-mini-facts{display:flex;justify-content:center;gap:8px;margin-top:10px!important;padding-top:10px!important;border-top:1px solid rgba(244,196,48,.14)!important}
#vProfile .fb-mini-facts span{display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border:1px solid rgba(244,196,48,.16);border-radius:20px;background:rgba(31,60,136,.38);color:#c4d1e5!important;font-size:11px}
#vProfile .fb-mini-facts b{color:#fff!important;font-weight:700}
}
`;
document.head.appendChild(profileHeaderPencilStyle);
const entry=document.createElement('button');entry.id='authEntry';entry.type='button';entry.textContent='تسجيل الدخول';
const menuItems=$('mobileMenuItems');if(menuItems)menuItems.appendChild(entry);else entry.style.display='none';
const overlay=document.createElement('div');overlay.id='authOverlay';
overlay.innerHTML=[
'<div id="authCard" role="dialog" aria-modal="true"><button id="authClose" type="button">×</button><h2>حساب لوحة التسعير</h2><p>التسجيل اختياري ويمكنك استخدام اللوحة دون حساب.</p>',
'<section class="auth-view" id="vHome"><button class="auth-primary" id="goReg">إنشاء حساب جديد</button><button class="auth-primary" id="goLogin">تسجيل الدخول</button></section>',
'<section class="auth-view" id="vReg" hidden><label>البريد الإلكتروني</label><input id="regEmail" type="email" autocomplete="email" placeholder="name@example.com"><p class="auth-muted">رقم الهاتف اختياري ويمكن إضافته لاحقاً.</p><button class="auth-primary" id="sendReg">إرسال رمز التحقق</button><button class="auth-link" id="home1">رجوع</button></section>',
'<section class="auth-view" id="vLogin" hidden><label>البريد الإلكتروني أو رقم الهاتف</label><input id="loginId" autocomplete="username" placeholder="name@example.com أو +963..."><label>كلمة المرور</label><input id="loginPass" type="password" autocomplete="current-password"><button class="auth-primary" id="doLogin">دخول</button><button class="auth-link" id="forgot">نسيت كلمة المرور؟</button><button class="auth-link" id="home2">رجوع</button></section>',
'<section class="auth-view" id="vRegCode" hidden><p>أدخل رمز البريد وأنشئ كلمة مرور.</p><label>رمز التحقق</label><input id="regCode" inputmode="numeric" maxlength="6"><label>كلمة المرور</label><input id="regPass" type="password" autocomplete="new-password"><label>تأكيد كلمة المرور</label><input id="regConfirm" type="password" autocomplete="new-password"><button class="auth-primary" id="finishReg">إنشاء الحساب</button><div class="auth-row"><button class="auth-secondary" id="resendReg">إعادة إرسال</button><button class="auth-secondary" id="backReg">رجوع</button></div></section>',
'<section class="auth-view" id="vReset" hidden><label>البريد الإلكتروني أو رقم الهاتف المسجل</label><input id="resetId" placeholder="name@example.com أو +963..."><p class="auth-muted">سيصل رمز الاستعادة إلى البريد المرتبط بالحساب.</p><button class="auth-primary" id="sendReset">إرسال رمز الاستعادة</button><button class="auth-link" id="backLogin">رجوع</button></section>',
'<section class="auth-view" id="vResetCode" hidden><label>رمز الاستعادة</label><input id="resetCode" inputmode="numeric" maxlength="6"><label>كلمة المرور الجديدة</label><input id="resetPass" type="password" autocomplete="new-password"><label>تأكيد كلمة المرور</label><input id="resetConfirm" type="password" autocomplete="new-password"><button class="auth-primary" id="finishReset">حفظ كلمة المرور</button><div class="auth-row"><button class="auth-secondary" id="resendReset">إعادة إرسال</button><button class="auth-secondary" id="backReset">رجوع</button></div></section>',
'<section class="auth-view auth-profile" id="vProfile" hidden><div id="displayPanel"><div class="fb-cover"><div class="fb-cover-art" id="profileCoverView"><span>AL-ITTIHAD</span><small>مساحة ملفك الشخصي</small></div></div><div class="fb-profile-head"><div class="fb-avatar-wrap"><img id="profileAvatarView" alt="الصورة الشخصية"></div><div class="fb-profile-main"><h3 id="profileTitleView">ملفي الشخصي</h3></div><button class="profile-view-edit" id="editProfile" type="button" aria-label="تعديل الملف الشخصي" title="تعديل الملف الشخصي">✎</button></div><section class="fb-card fb-intro-card"><h4>نبذة مختصرة</h4><p id="viewBio">لم تضف نبذة بعد</p><div class="fb-mini-facts"><span>◷ <b id="viewAge">غير محدد</b></span><span>♙ <b id="viewGender">غير محدد</b></span></div></section><nav class="fb-tabs" aria-label="أقسام الملف الشخصي"><button type="button" class="fb-tab active" data-profile-tab="posts" aria-selected="true">المنشورات</button><button type="button" class="fb-tab" data-profile-tab="about" aria-selected="false">حول</button><button type="button" class="fb-tab" data-profile-tab="friends" aria-selected="false">الأصدقاء</button><button type="button" class="fb-tab" data-profile-tab="photos" aria-selected="false">الصور</button></nav><div class="fb-tab-panel" data-profile-panel="posts"><section class="fb-card fb-empty-posts"><div class="fb-section-title">المنشورات</div><div class="fb-empty-icon">✎</div><strong>لا توجد منشورات بعد</strong><p>ستظهر منشوراتك هنا عند توفر ميزة النشر.</p></section></div><div class="fb-tab-panel" data-profile-panel="about" hidden><section class="fb-card"><div class="fb-section-title">معلومات أساسية</div><div class="fb-about-row"><span>◷</span><div><small>العمر</small><strong id="aboutAge">غير محدد</strong></div></div><div class="fb-about-row"><span>♙</span><div><small>الجنس</small><strong id="aboutGender">غير محدد</strong></div></div><div class="fb-about-row"><span>✦</span><div><small>النبذة</small><strong id="aboutBio">لم تضف نبذة بعد</strong></div></div></section><section class="fb-card"><div class="fb-section-title">معلومات التواصل</div><div class="fb-about-row"><span>✉</span><div><small>البريد الإلكتروني</small><strong id="authUserEmail"></strong></div></div><div class="fb-about-row"><span>☎</span><div><small>رقم الهاتف</small><strong id="viewPhone">غير مضاف</strong></div></div></section></div><div class="fb-tab-panel" data-profile-panel="friends" hidden><section class="fb-card"><div class="fb-section-title">الأصدقاء وطلبات الصداقة</div><div id="profileFriendsList" class="profile-friends-list">جارٍ تحميل القائمة...</div></section></div><div class="fb-tab-panel" data-profile-panel="photos" hidden><section class="fb-card fb-empty-posts"><div class="fb-empty-icon">▧</div><strong>الصور</strong><p>ستظهر صورك هنا عند إضافة ميزة ألبوم الصور.</p></section></div><div class="fb-profile-settings"><button class="auth-secondary" id="openChange"><span>⌑</span> تغيير كلمة المرور</button><button class="auth-secondary profile-logout" id="logout"><span>↪</span> تسجيل الخروج</button></div></div><div id="editPanel" hidden><div class="cover-editor"><img id="profileCoverEdit" alt="صورة الغلاف"><button type="button" id="chooseCover">📷 تغيير صورة الغلاف</button></div><input id="coverFile" type="file" accept="image/jpeg,image/png,image/webp" hidden><div class="social-profile-head"><label class="avatar-picker" for="avatarFile"><img id="profileAvatar" alt="الصورة الشخصية"><span>＋</span></label><input id="avatarFile" type="file" accept="image/jpeg,image/png,image/webp" hidden><div class="social-name-block"><h3 id="profileTitle">تعديل الملف الشخصي</h3><span class="profile-status"><i></i> تعديل بيانات الحساب</span></div><button class="social-edit-badge" id="chooseAvatar" type="button">تغيير الصورة</button></div><div class="privacy-control"><label for="privacy-avatar">خصوصية الصورة</label><select id="privacy-avatar" data-privacy="avatar"><option value="public">عام</option><option value="friends">الأصدقاء</option><option value="private">أنا فقط</option></select></div><p class="social-intro">عدّل معلوماتك ثم اضغط حفظ لتحديث ملفك الشخصي.</p><div class="social-form-grid"><div class="social-field full"><label for="displayName">الاسم الظاهر</label><input id="displayName" maxlength="50" placeholder="كيف بتحب يظهر اسمك؟"><div class="privacy-control"><label for="privacy-displayName">خصوصية الاسم</label><select id="privacy-displayName" data-privacy="displayName"><option value="public">عام</option><option value="friends">الأصدقاء</option><option value="private">أنا فقط</option></select></div></div><div class="social-field"><label for="age">العمر <small>اختياري</small></label><input id="age" type="number" min="13" max="120" inputmode="numeric" placeholder="العمر"><div class="privacy-control"><label for="privacy-age">خصوصية العمر</label><select id="privacy-age" data-privacy="age"><option value="public">عام</option><option value="friends">الأصدقاء</option><option value="private">أنا فقط</option></select></div></div><div class="social-field"><label for="gender">الجنس <small>اختياري</small></label><select id="gender"><option value="">غير محدد</option><option value="male">ذكر</option><option value="female">أنثى</option><option value="prefer_not_say">أفضل عدم التحديد</option></select><div class="privacy-control"><label for="privacy-gender">خصوصية الجنس</label><select id="privacy-gender" data-privacy="gender"><option value="public">عام</option><option value="friends">الأصدقاء</option><option value="private">أنا فقط</option></select></div></div><div class="social-field full"><label for="bio">نبذة عني <small>اختياري</small></label><textarea id="bio" maxlength="160" rows="3" placeholder="اكتب نبذة قصيرة عنك..."></textarea><div class="privacy-control"><label for="privacy-bio">خصوصية النبذة</label><select id="privacy-bio" data-privacy="bio"><option value="public">عام</option><option value="friends">الأصدقاء</option><option value="private">أنا فقط</option></select></div></div></div><div class="social-divider"></div><div class="profile-section-title">معلومات التواصل</div><div class="profile-info"><div class="profile-info-icon">✉</div><div class="profile-info-copy"><small>البريد الإلكتروني</small><strong id="authUserEmailEdit"></strong></div><span class="profile-check">✓</span></div><div class="privacy-control"><label for="privacy-email">خصوصية البريد الإلكتروني</label><select id="privacy-email" data-privacy="email"><option value="public">عام</option><option value="friends">الأصدقاء</option><option value="private">أنا فقط</option></select></div><div class="social-field full phone-field"><label for="phone">رقم الهاتف <small>اختياري</small></label><input class="profile-phone" id="phone" type="tel" autocomplete="tel" placeholder="+963... أو +90..."><div class="privacy-control"><label for="privacy-phone">خصوصية رقم الهاتف</label><select id="privacy-phone" data-privacy="phone"><option value="public">عام</option><option value="friends">الأصدقاء</option><option value="private">أنا فقط</option></select></div></div><button class="auth-primary profile-save" id="saveProfile">حفظ التعديلات</button><button class="auth-link" id="cancelEdit">إلغاء والعودة للملف الشخصي</button></div></section>',
'<section class="auth-view" id="vChange" hidden><label>كلمة المرور الحالية (اتركها فارغة إذا كانت أول مرة)</label><input id="oldPass" type="password" autocomplete="current-password"><label>كلمة المرور الجديدة</label><input id="newPass" type="password" autocomplete="new-password"><label>تأكيد كلمة المرور</label><input id="confirmChange" type="password" autocomplete="new-password"><button class="auth-primary" id="changePass">تحديث كلمة المرور</button><button class="auth-link" id="backProfile">رجوع إلى حسابي</button></section>',
'<div id="authMessage" role="status" aria-live="polite"></div></div>'
].join('');
document.body.appendChild(overlay);
const publicProfileView=document.createElement('section');
publicProfileView.className='auth-view auth-profile';
publicProfileView.id='vPublicProfile';
publicProfileView.hidden=true;
publicProfileView.innerHTML='<div class="public-profile-wrap"><div class="public-profile-cover"><span>AL-ITTIHAD</span></div><div class="public-profile-avatar"><img id="publicAvatar" alt="الصورة الشخصية"></div><h3 id="publicName">الملف الشخصي</h3><div class="public-profile-count" id="publicFriendsCount"></div><section class="public-profile-bio" id="publicBioWrap"><h4>نبذة مختصرة</h4><p id="publicBio"></p></section><section class="public-profile-facts" id="publicFacts"></section><section class="public-profile-contact" id="publicContact"></section><div class="public-profile-actions" id="publicProfileActions"></div></div>';
$('authCard').insertBefore(publicProfileView,$('authMessage'));

const views=['Home','Reg','Login','RegCode','Reset','ResetCode','Profile','PublicProfile','Change'];
function msg(t,e){$('authMessage').textContent=t||'';$('authMessage').style.color=e?'#ff9b8f':'#f4c430'}
function view(n){views.forEach(x=>{$('v'+x).hidden=x!==n});msg('')}
function open(){overlay.style.display='flex';if(token&&user)profile();else view('Home')}
function close(){overlay.style.display='none';msg('')}
function updateEntry(){entry.textContent=token&&user?'حسابي':'تسجيل الدخول'}
async function api(path,body,method){const opt={method:method||'POST',headers:{'Content-Type':'application/json'}};if(body!==undefined)opt.body=JSON.stringify(body);if(token)opt.headers.Authorization='Bearer '+token;const r=await fetch(API+path,opt);let d={};try{d=await r.json()}catch(_){}if(!r.ok){if(r.status===401&&path!=='/auth/login'){token='';user=null;localStorage.removeItem(KEY);updateEntry()}throw Error(d.error||'تعذر إكمال الطلب.')}return d}
const notificationBell=$('mobileNotificationTrigger'),notificationPanel=$('mobileNotificationPanel'),notificationList=$('mobileNotificationList'),notificationBadge=$('mobileNotificationBadge');
function addChatInboxLauncher(){
 if(!notificationPanel||!notificationList||notificationPanel.querySelector('.mobile-chat-inbox-trigger'))return;
 const button=document.createElement('button');
 button.type='button';button.className='mobile-chat-inbox-trigger';button.textContent='💬 '+chatUiText('openAll');
 button.addEventListener('click',()=>{notificationPanel.hidden=true;openChatInbox()});
 notificationPanel.insertBefore(button,notificationList);
}
addChatInboxLauncher();

function renderNotificationSummary(data){
    if(!notificationBell||!notificationList||!notificationBadge)return;
    const count=Math.max(0,Number(data?.unreadCount||0));
    const chatUnread=(Array.isArray(data?.items)?data.items:[]).reduce((sum,item)=>sum+(item.type==='chat'?Math.max(0,Number(item.count||0)):0),0);
    const inboxEntry=document.getElementById('mobileChatInboxEntry');
    if(inboxEntry){
        let inboxBadge=inboxEntry.querySelector('.chat-inbox-menu-badge');
        if(!inboxBadge){
            inboxBadge=document.createElement('b');
            inboxBadge.className='chat-inbox-menu-badge';
            inboxBadge.style.cssText='display:inline-flex;align-items:center;justify-content:center;min-width:19px;height:19px;padding:0 5px;margin-inline-start:auto;border-radius:12px;background:#d93636;color:#fff;font:bold 11px Arial;box-sizing:border-box';
            inboxEntry.appendChild(inboxBadge);
        }
        inboxBadge.textContent=chatUnread>99?'99+':String(chatUnread);
        inboxBadge.hidden=chatUnread===0;
        inboxBadge.style.display=chatUnread===0?'none':'inline-flex';
    }
    notificationBadge.textContent=count>99?'99+':String(count);
    notificationBadge.hidden=count===0;
    notificationBell.setAttribute('aria-label',count?'إشعارات جديدة: '+count:'الإشعارات');
    notificationList.innerHTML='';
    const items=Array.isArray(data?.items)?data.items:[];
    if(!items.length){const empty=document.createElement('p');empty.className='mobile-notification-empty';empty.textContent='ما عندك رسائل أو طلبات جديدة.';notificationList.appendChild(empty);return}
    items.forEach(item=>{
        const button=document.createElement('button');button.type='button';button.className='mobile-notification-item';
        const icon=document.createElement('span');icon.className='mobile-notification-icon';icon.textContent=item.type==='chat'?'💬':'👥';
        const copy=document.createElement('span');copy.className='mobile-notification-copy';
        const name=document.createElement('strong');name.textContent=item.displayName||'إشعار جديد';
        const detail=document.createElement('small');detail.textContent=item.type==='chat'?'لديك '+Number(item.count||0)+' رسائل غير مقروءة':'أرسل طلب صداقة';
        copy.append(name,detail);
        const amount=document.createElement('b');amount.className='mobile-notification-count';amount.textContent=item.type==='chat'?(item.count>99?'99+':String(item.count)):'جديد';
        button.append(icon,copy,amount);
        button.addEventListener('click',async()=>{
            notificationPanel.hidden=true;
            if(item.type==='chat'){await openChat(item.publicId,item.displayName);return}
            if(!token){overlay.style.display='flex';view('Login');msg('سجّل الدخول لعرض طلب الصداقة.');return}
            overlay.style.display='flex';await openPublicProfile(item.publicId);
        });
        notificationList.appendChild(button);
    });
}
async function refreshNotificationSummary(){
    if(!token)return;
    try{
        const data=await api('/auth/notifications',undefined,'GET');
        renderNotificationSummary(data);
        if(chatInboxOverlay&&!chatInboxOverlay.hidden){
            const conversations=await api('/auth/conversations',undefined,'GET');
            chatInboxItems=conversations.conversations||[];
            renderChatInbox();
        }
    }
    catch(error){if(error.message.includes('سجّل الدخول'))renderNotificationSummary({unreadCount:0,items:[]})}
}
function startNotificationPolling(){
    if(notificationPollTimer)clearInterval(notificationPollTimer);
    if(!token){renderNotificationSummary({unreadCount:0,items:[]});return}
    refreshNotificationSummary();
    notificationPollTimer=setInterval(()=>{if(!document.hidden&&!activeChat)refreshNotificationSummary()},10000);
}
if(notificationBell){
    notificationBell.addEventListener('click',async()=>{
        const opening=notificationPanel.hidden;
        notificationPanel.hidden=!opening;
        if(opening)await refreshNotificationSummary();
    });
    document.addEventListener('click',event=>{
        if(notificationPanel&&!notificationPanel.hidden&&!notificationPanel.contains(event.target)&&!notificationBell.contains(event.target))notificationPanel.hidden=true;
    });
}
async function resumePendingChat(){
    if(!pendingChatPublicId)return;
    if(!token){overlay.style.display='flex';view('Login');msg('سجّل الدخول لفتح المحادثة التي وصلتك.');return}
    if(!user&&!(await load())){overlay.style.display='flex';view('Login');msg('سجّل الدخول لفتح المحادثة التي وصلتك.');return}
    const publicId=pendingChatPublicId;pendingChatPublicId='';
    const url=new URL(location.href);url.searchParams.delete('chat');history.replaceState({},'',url.pathname+url.search+url.hash);
    try{const data=await api('/auth/public-profile/'+encodeURIComponent(publicId),undefined,'GET');await openChat(publicId,data.profile?.displayName||'صديق',false,data.profile?.avatarData)}
    catch(error){overlay.style.display='flex';view('Profile');msg(error.message,true)}
}

async function load(){if(!token)return false;try{const d=await api('/auth/me',undefined,'GET');user=d.user;updateEntry();syncExistingAuthPush();startNotificationPolling();return true}catch(_){token='';user=null;localStorage.removeItem(KEY);updateEntry();startNotificationPolling();return false}}
const DEFAULT_PRIVACY={displayName:'public',avatar:'public',age:'private',gender:'private',bio:'public',email:'private',phone:'private'};
function readPrivacy(){const result={};document.querySelectorAll('[data-privacy]').forEach(el=>{result[el.dataset.privacy]=el.value});return result}
function applyPrivacy(value){const privacy={...DEFAULT_PRIVACY,...(value||{})};document.querySelectorAll('[data-privacy]').forEach(el=>{el.value=['public','friends','private'].includes(privacy[el.dataset.privacy])?privacy[el.dataset.privacy]:'private'})}
function setProfileMode(edit){$('displayPanel').hidden=!!edit;$('editPanel').hidden=!edit;msg('')}
function profile(){const cover=user.coverData||'';const avatar=user.avatarData||'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="50" fill="#d5ad3c"/><text x="50" y="62" text-anchor="middle" font-size="43" fill="#102247">م</text></svg>');$('authUserEmail').textContent=user.email||'';$('authUserEmailEdit').textContent=user.email||'';$('phone').value=user.phone||'';$('displayName').value=user.displayName||'';$('age').value=user.age||'';$('gender').value=user.gender||'';$('bio').value=user.bio||'';$('profileTitle').textContent=user.displayName||'تعديل الملف الشخصي';$('profileTitleView').textContent=user.displayName||'ملفي الشخصي';$('profileAvatar').src=avatar;$('profileAvatarView').src=avatar;$('profileCoverEdit').src=cover||'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 180"><defs><linearGradient id="g"><stop stop-color="#244d77"/><stop offset="1" stop-color="#b48b25"/></linearGradient></defs><rect width="600" height="180" fill="url(#g)"/></svg>');$('profileCoverView').style.backgroundImage=cover?'linear-gradient(180deg,rgba(7,20,43,.05),rgba(7,20,43,.72)),url("'+cover+'")':'';$('profileCoverView').classList.toggle('has-cover',!!cover);$('viewAge').textContent=user.age?user.age+' سنة':'غير محدد';$('viewGender').textContent=({male:'ذكر',female:'أنثى',prefer_not_say:'أفضل عدم التحديد'})[user.gender]||'غير محدد';$('viewBio').textContent=user.bio||'لم تضف نبذة بعد';$('aboutAge').textContent=$('viewAge').textContent;$('aboutGender').textContent=$('viewGender').textContent;$('aboutBio').textContent=user.bio||'لم تضف نبذة بعد';$('viewPhone').textContent=user.phone||'غير مضاف';applyPrivacy(user.privacy);setProfileMode(false);ensureQrTools();loadFriendsPanel();view('Profile')}
async function send(identifier,purpose,button,next){if(!identifier.trim())return msg('أدخل البريد أو رقم الهاتف أولاً.',true);$(button).disabled=true;msg('جارٍ إرسال الرمز...');try{const d=await api('/auth/request-code',{identifier:identifier.trim(),purpose});challengeId=d.challengeId;view(next);msg(d.message||'تحقق من بريدك الإلكتروني.')}catch(e){msg(e.message,true)}finally{$(button).disabled=false}}
async function finish(kind){const reg=kind==='register',code=$(reg?'regCode':'resetCode').value.trim(),pass=$(reg?'regPass':'resetPass').value,confirm=$(reg?'regConfirm':'resetConfirm').value;if(!/^\d{6}$/.test(code))return msg('أدخل رمز التحقق المؤلف من 6 أرقام.',true);if(pass.length<8||pass.length>128)return msg('كلمة المرور يجب ألا تقل عن 8 أحرف.',true);if(pass!==confirm)return msg('كلمتا المرور غير متطابقتين.',true);const id=reg?'finishReg':'finishReset';$(id).disabled=true;msg('جارٍ تأكيد البيانات...');try{const d=await api(reg?'/auth/register':'/auth/reset-password',{challengeId,code,password:pass});token=d.token;user=d.user;localStorage.setItem(KEY,token);updateEntry();syncExistingAuthPush();profile();startNotificationPolling();if(pendingFriendPublicId){const targetId=pendingFriendPublicId;pendingFriendPublicId='';openPublicProfile(targetId)}if(pendingChatPublicId)resumePendingChat();msg(reg?'تم إنشاء حسابك بنجاح.':'تم تغيير كلمة المرور بنجاح.')}catch(e){msg(e.message,true)}finally{$(id).disabled=false}}
async function login(){const identifier=$('loginId').value.trim(),password=$('loginPass').value;if(!identifier||!password)return msg('أدخل البريد أو الهاتف وكلمة المرور.',true);$('doLogin').disabled=true;msg('جارٍ تسجيل الدخول...');try{const d=await api('/auth/login',{identifier,password});token=d.token;user=d.user;localStorage.setItem(KEY,token);updateEntry();syncExistingAuthPush();profile();startNotificationPolling();if(pendingFriendPublicId){const targetId=pendingFriendPublicId;pendingFriendPublicId='';openPublicProfile(targetId)}if(pendingChatPublicId)resumePendingChat()}catch(e){msg(e.message,true)}finally{$('doLogin').disabled=false}}
async function save(){ $('saveProfile').disabled=true;msg('جارٍ حفظ ملفك الشخصي...');try{const d=await api('/auth/profile',{phone:$('phone').value.trim(),displayName:$('displayName').value.trim(),age:$('age').value,gender:$('gender').value,bio:$('bio').value.trim(),avatarData:pendingAvatar,coverData:pendingCover,privacy:readPrivacy()});user=d.user;pendingAvatar=undefined;pendingCover=undefined;profile();msg('تم حفظ ملفك الشخصي بنجاح.')}catch(e){msg(e.message,true)}finally{$('saveProfile').disabled=false}}
async function change(){const oldPassword=$('oldPass').value,newPassword=$('newPass').value;if(newPassword.length<8)return msg('كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.',true);if(newPassword!==$('confirmChange').value)return msg('كلمتا المرور غير متطابقتين.',true);$('changePass').disabled=true;try{await api('/auth/change-password',{oldPassword,newPassword});view('Profile');msg('تم تغيير كلمة المرور بنجاح.');$('oldPass').value=$('newPass').value=$('confirmChange').value=''}catch(e){msg(e.message,true)}finally{$('changePass').disabled=false}}
async function logout(){try{await api('/auth/logout',{})}catch(_){}token='';user=null;localStorage.removeItem(KEY);if(notificationPollTimer)clearInterval(notificationPollTimer);notificationPollTimer=null;renderNotificationSummary({unreadCount:0,items:[]});updateEntry();view('Home');msg('تم تسجيل الخروج من هذا الجهاز.')}
entry.addEventListener('click',async()=>{const m=$('mobileMenuPanel'),t=$('mobileMenuTrigger');if(m)m.hidden=true;if(t)t.setAttribute('aria-expanded','false');if(token&&!user)await load();open()});
$('authClose').onclick=close;overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
$('goReg').onclick=()=>view('Reg');$('goLogin').onclick=()=>view('Login');$('home1').onclick=$('home2').onclick=()=>view('Home');
$('sendReg').onclick=()=>send($('regEmail').value,'register','sendReg','RegCode');$('resendReg').onclick=()=>send($('regEmail').value,'register','resendReg','RegCode');$('backReg').onclick=()=>view('Reg');$('finishReg').onclick=()=>finish('register');
$('doLogin').onclick=login;$('loginPass').onkeydown=e=>{if(e.key==='Enter')login()};$('forgot').onclick=()=>{$('resetId').value=$('loginId').value;view('Reset')};$('backLogin').onclick=()=>view('Login');
$('sendReset').onclick=()=>send($('resetId').value,'reset','sendReset','ResetCode');$('resendReset').onclick=()=>send($('resetId').value,'reset','resendReset','ResetCode');$('backReset').onclick=()=>view('Reset');$('finishReset').onclick=()=>finish('reset');
$('displayPanel').addEventListener('click',e=>{const tab=e.target.closest('[data-profile-tab]');if(!tab)return;const name=tab.dataset.profileTab;$('displayPanel').querySelectorAll('[data-profile-tab]').forEach(b=>{const active=b===tab;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));});$('displayPanel').querySelectorAll('[data-profile-panel]').forEach(p=>{p.hidden=p.dataset.profilePanel!==name;});});$('saveProfile').onclick=save;$('editProfile').onclick=()=>setProfileMode(true);$('cancelEdit').onclick=()=>{profile();};$('openChange').onclick=()=>view('Change');$('chooseAvatar').onclick=()=>$('avatarFile').click();$('chooseCover').onclick=()=>$('coverFile').click();$('coverFile').onchange=async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;if(!/^image\/(jpeg|png|webp)$/i.test(file.type)){msg('اختر صورة غلاف JPG أو PNG أو WEBP.',true);return;}try{msg('جارٍ تجهيز صورة الغلاف...');const bitmap=await createImageBitmap(file);const scale=Math.min(1,1920/bitmap.width,900/bitmap.height);const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();let data=canvas.toDataURL('image/jpeg',.90);if(data.length>1600000)data=canvas.toDataURL('image/jpeg',.84);if(data.length>1600000)data=canvas.toDataURL('image/jpeg',.78);if(data.length>1600000)throw Error('حجم صورة الغلاف كبير، اختر صورة أصغر.');pendingCover=data;$('profileCoverEdit').src=data;$('profileCoverView').style.backgroundImage='linear-gradient(180deg,rgba(7,20,43,.05),rgba(7,20,43,.72)),url("'+data+'")';$('profileCoverView').classList.add('has-cover');msg('صورة الغلاف جاهزة. اضغط حفظ التعديلات لتثبيتها.')}catch(err){msg(err.message||'تعذر تجهيز صورة الغلاف.',true)}finally{$('coverFile').value='';}};$('avatarFile').onchange=async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;if(!/^image\/(jpeg|png|webp)$/i.test(file.type)){msg('اختر صورة JPG أو PNG أو WEBP.',true);return;}try{msg('جارٍ تجهيز الصورة...');const bitmap=await createImageBitmap(file);const scale=Math.min(1,512/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();let data=canvas.toDataURL('image/jpeg',.78);if(data.length>470000)data=canvas.toDataURL('image/jpeg',.58);if(data.length>470000)throw Error('حجم الصورة كبير، اختر صورة أصغر.');pendingAvatar=data;$('profileAvatar').src=data;msg('الصورة جاهزة. اضغط حفظ الملف الشخصي لتثبيتها.')}catch(err){msg(err.message||'تعذر تجهيز الصورة.',true)}finally{$('avatarFile').value='';}};$('displayName').oninput=()=>{$('profileTitle').textContent=$('displayName').value.trim()||'ملفي الشخصي'};$('changePass').onclick=change;$('backProfile').onclick=()=>{profile();};$('logout').onclick=logout;

let qrScanner=null,pendingFriendPublicId='';
const APP_PROFILE_URL='https://alittihad1977.github.io/pricing-server/asd.html';
function loadExternalScript(src,globalName){
    if(window[globalName])return Promise.resolve();
    return new Promise((resolve,reject)=>{
        let script=document.querySelector('script[data-qr-lib="'+globalName+'"]');
        if(script){script.addEventListener('load',resolve,{once:true});script.addEventListener('error',reject,{once:true});return;}
        script=document.createElement('script');script.src=src;script.async=true;script.dataset.qrLib=globalName;
        script.onload=resolve;script.onerror=()=>reject(new Error('تعذر تحميل أداة QR. تحقق من اتصال الإنترنت.'));document.head.appendChild(script);
    });
}
function ensureQrTools(){
    const head=$('displayPanel')?.querySelector('.fb-profile-head');
    if(!head||$('profileQrTools'))return;
    const tools=document.createElement('div');tools.id='profileQrTools';tools.className='profile-qr-tools';
    const show=document.createElement('button');show.type='button';show.textContent='▦ رمز QR';show.onclick=showMyQr;
    const scan=document.createElement('button');scan.type='button';scan.textContent='⌗ مسح رمز';scan.onclick=startQrScan;
    tools.append(show,scan);head.insertAdjacentElement('afterend',tools);
}
async function saveAuthPushSubscription(subscription){const data=subscription.toJSON?subscription.toJSON():subscription;data.language=window.AlIttihadI18n?.getLanguage()||localStorage.getItem('alIttihadAppLanguage')||'ar';await api('/auth/push/subscribe',data);}
async function syncExistingAuthPush(){
    if(!token||!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)||Notification.permission!=='granted')return;
    try{
        const registration=await navigator.serviceWorker.register('./sw.js?v=6');
        let subscription=await registration.pushManager.getSubscription();
        if(!subscription){
            const keyResponse=await fetch(API+'/auth/push/public-key');
            const keyData=await keyResponse.json();
            if(!keyResponse.ok||!keyData.publicKey)throw new Error(keyData.error||'تعذر تجهيز خدمة الإشعارات.');
            subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:appVapidBytes(keyData.publicKey)});
        }
        await saveAuthPushSubscription(subscription);
        const settingsStatus=document.getElementById('appPushStatus');
        if(settingsStatus)refreshAppPushStatus();
    }catch(error){console.warn('Automatic account push setup:',error.message)}
}
async function showMyQr(){
    if(!user?.publicId)return msg('تعذر قراءة رمز الحساب. أعد فتح الملف الشخصي.',true);
    const url=APP_PROFILE_URL+'?profile='+encodeURIComponent(user.publicId);
    openQrDialog('رمز حسابك الثابت',url,false);
    try{
        await loadExternalScript('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js','QRCode');
        const box=$('qrCodeCanvas');box.innerHTML='';
        new QRCode(box,{text:url,width:230,height:230,colorDark:'#102247',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});
    }catch(e){$('qrCodeCanvas').textContent='تعذر إنشاء الرمز حالياً.';msg(e.message,true)}
}
function openQrDialog(title,content,isScanner){
    closeQrDialog();
    const modal=document.createElement('div');modal.id='qrActionOverlay';modal.className='qr-action-overlay';
    modal.innerHTML='<div class="qr-action-card"><button type="button" class="qr-action-close" id="qrActionClose">×</button><h3 id="qrActionTitle"></h3><div id="qrCodeCanvas" class="qr-code-canvas"></div><div id="qrReader" class="qr-reader" hidden></div><p id="qrActionHint"></p><button type="button" id="qrCopyLink" class="qr-action-main">نسخ رابط ملفي</button></div>';
    document.body.appendChild(modal);$('qrActionTitle').textContent=title;$('qrActionHint').textContent=isScanner?'وجّه الكاميرا نحو رمز QR الخاص بالشخص.':'امسح الرمز لفتح ملفك الشخصي وإرسال طلب صداقة.';
    $('qrCopyLink').hidden=isScanner;$('qrCopyLink').onclick=()=>{if(navigator.clipboard?.writeText)navigator.clipboard.writeText(content).then(()=>msg('تم نسخ رابط ملفك.')).catch(()=>msg('تعذر النسخ تلقائياً.',true));else prompt('انسخ رابط ملفك الشخصي',content)};
    $('qrActionClose').onclick=closeQrDialog;modal.addEventListener('click',e=>{if(e.target===modal)closeQrDialog()});
}
async function startQrScan(){
    openQrDialog('مسح رمز QR','',true);
    $('qrCodeCanvas').hidden=true;$('qrReader').hidden=false;$('qrActionHint').textContent='اسمح باستخدام الكاميرا ثم وجّهها نحو رمز QR.';
    $('qrCopyLink').hidden=true;
    try{
        await loadExternalScript('https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js','Html5Qrcode');
        qrScanner=new Html5Qrcode('qrReader');
        await qrScanner.start({facingMode:'environment'},{fps:10,qrbox:{width:230,height:230}},async decoded=>{
            const id=extractProfileId(decoded);
            if(!id){msg('هذا الرمز لا يحتوي على رابط ملف شخصي صالح.',true);return;}
            const scanner=qrScanner;qrScanner=null;
            try{await scanner.stop();await scanner.clear()}catch(_){}
            closeQrDialog();location.href=APP_PROFILE_URL+'?profile='+encodeURIComponent(id);
        },()=>{});
    }catch(e){$('qrActionHint').textContent=e.message||'تعذر تشغيل الكاميرا. تأكد من السماح باستخدامها.';msg(e.message||'تعذر تشغيل الكاميرا.',true)}
}
function extractProfileId(value){
    const raw=String(value||'').trim();
    if(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw))return raw;
    try{const url=new URL(raw);return url.searchParams.get('profile')||''}catch(_){return ''}
}
async function closeQrDialog(){
    if(qrScanner){const scanner=qrScanner;qrScanner=null;try{await scanner.stop();await scanner.clear()}catch(_){}}
    $('qrActionOverlay')?.remove();
}
function addPublicFact(label,value){
    if(!value)return null;
    const item=document.createElement('div');item.className='public-profile-fact';
    const small=document.createElement('small');small.textContent=label;
    const strong=document.createElement('strong');strong.textContent=value;
    item.append(small,strong);return item;
}
async function openPublicProfile(publicId){
    if(token&&!user)await load();
    const id=extractProfileId(publicId);
    if(!id)return msg('رابط الملف الشخصي غير صالح.',true);
    try{
        const data=await api('/auth/public-profile/'+encodeURIComponent(id),undefined,'GET');
        const p=data.profile;
        $('publicName').textContent=p.displayName||'مستخدم لوحة التسعير';
        $('publicFriendsCount').textContent='الأصدقاء: '+(p.friendsCount||0);
        $('publicBio').textContent=p.bio||'لم يضف نبذة بعد';
        $('publicBioWrap').hidden=!p.bio;
        $('publicAvatar').src=p.avatarData||'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="50" fill="#d5ad3c"/><text x="50" y="62" text-anchor="middle" font-size="43" fill="#102247">م</text></svg>');
        const facts=$('publicFacts');facts.innerHTML='';
        const gender=({male:'ذكر',female:'أنثى',prefer_not_say:'أفضل عدم التحديد'})[p.gender]||'';
        [addPublicFact('العمر',p.age?p.age+' سنة':''),addPublicFact('الجنس',gender)].filter(Boolean).forEach(x=>facts.appendChild(x));
        const contact=$('publicContact');contact.innerHTML='';
        [addPublicFact('البريد الإلكتروني',p.email),addPublicFact('رقم الهاتف',p.phone)].filter(Boolean).forEach(x=>contact.appendChild(x));
        const actions=$('publicProfileActions');actions.innerHTML='';
        if(p.isSelf){
            const own=document.createElement('button');own.textContent='العودة إلى ملفي الشخصي';own.onclick=()=>{if(token){profile()}else view('Home')};actions.appendChild(own);
        }else if(p.relationship==='friends'){
            const chat=document.createElement('button');chat.textContent='💬 مراسلة';chat.onclick=()=>openChat(id,p.displayName,false,p.avatarData);actions.appendChild(chat);
            const remove=document.createElement('button');remove.textContent='إلغاء الصداقة';remove.className='public-profile-secondary';remove.onclick=()=>unfriend(id);actions.appendChild(remove);
        }else if(p.relationship==='request_sent'){
            const pending=document.createElement('button');pending.textContent='تم إرسال طلب الصداقة';pending.disabled=true;actions.appendChild(pending);
        }else if(p.relationship==='request_received'){
            const req=await api('/auth/friend-requests',undefined,'GET');
            const match=(req.requests||[]).find(x=>x.publicId===id);
            if(match){
                const accept=document.createElement('button');accept.textContent='قبول طلب الصداقة';accept.onclick=async()=>{try{const d=await api('/auth/friend-requests/'+match.id+'/respond',{action:'accept'});msg(d.message);openPublicProfile(id)}catch(e){msg(e.message,true)}};
                const reject=document.createElement('button');reject.textContent='رفض';reject.className='public-profile-secondary';reject.onclick=async()=>{try{await api('/auth/friend-requests/'+match.id+'/respond',{action:'reject'});openPublicProfile(id)}catch(e){msg(e.message,true)}};
                actions.append(accept,reject);
            }else{const pending=document.createElement('button');pending.textContent='لديك طلب صداقة من هذا الشخص';pending.disabled=true;actions.appendChild(pending)}
        }else{
            const add=document.createElement('button');add.textContent='＋ إضافة صديق';add.onclick=async()=>{
                if(!token){pendingFriendPublicId=id;view('Home');msg('سجّل الدخول أولاً، وسنرجعك لهذا الملف لإضافة الصديق.');return}
                add.disabled=true;try{const d=await api('/auth/friend-requests/'+encodeURIComponent(id),{});msg(d.message);await openPublicProfile(id)}catch(e){msg(e.message,true);add.disabled=false}
            };actions.appendChild(add);
        }
        overlay.style.display='flex';view('PublicProfile');
    }catch(e){overlay.style.display='flex';view(token?'Profile':'Home');msg(e.message||'تعذر فتح الملف الشخصي.',true)}
}

let pendingChatPublicId=new URLSearchParams(location.search).get('chat')||'';
let activeChat=null,chatPollTimer=null,chatLastId=0,chatLoading=false,chatSending=false,chatReplyTarget=null;
let notificationPollTimer=null;
const chatDeliveryReplyStyle=document.createElement('style');chatDeliveryReplyStyle.textContent='.private-chat-status,.private-chat-reply-action,.private-chat-reply-quote{display:none}.private-chat-reply-preview{display:none!important}@media(max-width:699px){.private-chat-status{display:inline-block;min-width:18px;margin-inline-start:4px;color:#c5cbd0;font-size:13px;font-weight:800;letter-spacing:-3px;direction:ltr}.private-chat-status.is-read{color:#42b9ff}.private-chat-reply-action{display:block;margin:4px 0 0 auto;padding:2px 6px;border:0;border-radius:6px;background:transparent;color:#9fb4d0;font-size:10px;cursor:pointer}.private-chat-reply-preview{display:flex!important;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-inline-start:3px solid #f4c430;background:rgba(244,196,48,.09);color:#fff}.private-chat-reply-copy{display:flex;flex-direction:column;gap:3px;min-width:0}.private-chat-reply-copy strong{font-size:11px;color:#f4d66d}.private-chat-reply-copy small{font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.private-chat-reply-preview>button{border:0;background:transparent;color:#fff;font-size:20px}.private-chat-bubble.is-replied-to{border:1px solid rgba(64,201,190,.85)!important;box-shadow:0 0 0 2px rgba(64,201,190,.13),0 5px 16px rgba(0,0,0,.12)}.private-chat-bubble.is-reply-message{border:1px solid rgba(164,132,255,.8)!important;box-shadow:0 0 0 2px rgba(164,132,255,.12),0 5px 16px rgba(0,0,0,.12)}.private-chat-bubble.is-reply-message .private-chat-reply-quote{border-inline-start-color:#a78bfa;background:rgba(167,139,250,.16)}.private-chat-bubble.is-reply-message .private-chat-reply-quote strong{color:#c4b5fd}.private-chat-reply-quote{display:flex;flex-direction:column;gap:3px;margin-bottom:6px;padding:6px 8px;border-inline-start:3px solid #f4c430;border-radius:5px;background:rgba(244,196,48,.1);font-size:10px}.private-chat-reply-quote strong{color:#f4d66d}.private-chat-reply-quote span{opacity:.85;overflow-wrap:anywhere}}';document.head.appendChild(chatDeliveryReplyStyle);
const chatSoftPalette=document.createElement('style');chatSoftPalette.textContent='@media(max-width:699px){#chatInboxOverlay.chat-inbox-overlay,#privateChatOverlay.private-chat-overlay{background:rgba(34,48,58,.42)!important;backdrop-filter:blur(7px)}#chatInboxOverlay .chat-inbox-card,#privateChatOverlay .private-chat-card{background:#f6f9fa!important;color:#344650!important;border:1px solid #e1e9eb!important;border-radius:22px!important;box-shadow:0 18px 55px rgba(31,49,58,.18)!important;overflow:hidden}#chatInboxOverlay .chat-inbox-head,#privateChatOverlay .private-chat-head{background:#eaf1f2!important;color:#405b63!important;border-bottom:1px solid #dce6e8!important}#chatInboxOverlay .chat-inbox-head strong,#privateChatOverlay .private-chat-head strong{color:#36545d!important}#chatInboxOverlay .chat-inbox-head small,#privateChatOverlay .private-chat-head small{color:#71858b!important}#chatInboxOverlay .chat-inbox-head button,#privateChatOverlay .private-chat-head button{color:#607a80!important}#chatInboxOverlay .chat-inbox-search{background:#f1f5f6!important;padding:12px!important}#chatInboxOverlay .chat-inbox-search input{background:#fff!important;color:#40545c!important;border:1px solid #dce6e8!important;border-radius:13px!important;outline:none!important}#chatInboxOverlay .chat-inbox-list{background:#f3f7f8!important;padding:8px 10px!important}#chatInboxOverlay .chat-inbox-row{background:#fff!important;color:#40545c!important;border:1px solid #e4ecee!important;border-radius:15px!important;margin:6px 0!important;box-shadow:0 2px 8px rgba(54,79,88,.035)!important;transition:background .18s,border-color .18s}#chatInboxOverlay .chat-inbox-row:active{background:#edf4f2!important;border-color:#cfdfdc!important}#chatInboxOverlay .chat-inbox-avatar{background:#dceae7!important;color:#587b75!important}#chatInboxOverlay .chat-inbox-copy strong{color:#3e5960!important}#chatInboxOverlay .chat-inbox-preview{color:#829298!important}#chatInboxOverlay .chat-inbox-presence.online{color:#6b9b8c!important}#chatInboxOverlay .chat-inbox-presence.offline{color:#9aa8ad!important}#chatInboxOverlay .chat-inbox-unread{background:#789d93!important;color:#fff!important;box-shadow:none!important}#chatInboxOverlay .chat-inbox-empty{color:#87979c!important}#privateChatOverlay .private-chat-head{padding:13px 15px!important}#privateChatOverlay .private-chat-messages{background:#f1f5f6!important;padding:14px 12px!important}#privateChatOverlay .private-chat-bubble{color:#465a61!important;border:1px solid #e1e9e9!important;border-radius:17px!important;box-shadow:0 2px 7px rgba(52,74,82,.045)!important;padding:9px 12px!important}#privateChatOverlay .private-chat-bubble.theirs{background:#fff!important;border-color:#e2e9eb!important}#privateChatOverlay .private-chat-bubble.mine{background:#e5efeb!important;border-color:#d5e4de!important}#privateChatOverlay .private-chat-body{color:#40545b!important}#privateChatOverlay .private-chat-meta{color:#93a1a5!important}#privateChatOverlay .private-chat-status{color:#9aaba9!important}#privateChatOverlay .private-chat-status.is-read{color:#6e9eae!important}#privateChatOverlay .private-chat-bubble.is-replied-to{border-color:#9bbdb2!important;box-shadow:0 0 0 2px rgba(155,189,178,.16)!important}#privateChatOverlay .private-chat-bubble.is-reply-message{border-color:#b8add0!important;box-shadow:0 0 0 2px rgba(184,173,208,.16)!important}#privateChatOverlay .private-chat-bubble.is-reply-message .private-chat-reply-quote{border-inline-start-color:#a99bc4!important;background:#f0edf5!important}#privateChatOverlay .private-chat-bubble.is-reply-message .private-chat-reply-quote strong{color:#82759e!important}#privateChatOverlay .private-chat-reply-quote{border-inline-start-color:#9bbdb2!important;background:#edf4f1!important;color:#61766f!important}#privateChatOverlay .private-chat-reply-quote strong{color:#668c80!important}#privateChatOverlay .private-chat-reply-preview{background:#edf4f1!important;color:#526b64!important;border-inline-start-color:#91b5a8!important}#privateChatOverlay .private-chat-reply-copy strong{color:#668c80!important}#privateChatOverlay .private-chat-reply-preview>button{color:#718b83!important}#privateChatOverlay .private-chat-compose{background:#eaf1f2!important;border-top:1px solid #dce6e8!important;padding:10px!important}#privateChatOverlay .private-chat-compose textarea{background:#fff!important;color:#40545c!important;border:1px solid #dce6e8!important;border-radius:14px!important;box-shadow:none!important}#privateChatOverlay .private-chat-compose button{background:#789b91!important;color:#fff!important;border:0!important;border-radius:13px!important;box-shadow:none!important}#privateChatOverlay .private-chat-note{background:#eaf1f2!important;color:#91a0a4!important}}';document.head.appendChild(chatSoftPalette);
function ensureChatDialog(){
    if($('privateChatOverlay'))return;
    const modal=document.createElement('div');modal.id='privateChatOverlay';modal.className='private-chat-overlay';modal.hidden=true;
    modal.innerHTML='<section class="private-chat-card"><header class="private-chat-head"><img id="privateChatAvatar" class="private-chat-avatar" alt=""><div><strong id="privateChatName">الدردشة</strong><small class="chat-desktop-tagline">محادثة خاصة بين الأصدقاء</small><small id="privateChatPresence" class="chat-presence offline">غير متصل</small></div><button type="button" id="privateChatClose" aria-label="إغلاق">×</button></header><div id="privateChatMessages" class="private-chat-messages"><p class="private-chat-empty">ابدأ المحادثة برسالة لطيفة.</p></div><div id="privateChatReplyPreview" class="private-chat-reply-preview" hidden></div><form id="privateChatForm" class="private-chat-compose"><textarea id="privateChatInput" maxlength="2000" rows="2" placeholder="اكتب رسالتك..." required></textarea><button id="privateChatSend" type="submit">إرسال</button></form><div class="private-chat-note">الرسائل خاصة ولا يمكن مراسلة إلا الأصدقاء.</div></section>';
    document.body.appendChild(modal);
    $('privateChatClose').onclick=closeChat;
    modal.addEventListener('click',e=>{if(e.target===modal)closeChat()});
    $('privateChatForm').addEventListener('submit',sendChatMessage);
    $('privateChatInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('privateChatForm').requestSubmit()}});
}

let chatInboxReturn=false,chatInboxOverlay=null,chatInboxItems=[];
function chatUiText(key){
 const lang=window.AlIttihadI18n?.getLanguage?.()||'ar';
 const words={
  title:{ar:'المحادثات',en:'Chats',tr:'Sohbetler',ru:'Чаты'},
  openAll:{ar:'دردشات',en:'Chats',tr:'Sohbetler',ru:'Чаты'},
  subtitle:{ar:'الاتحاد · رسائلك الخاصة',en:'Al-Ittihad · Your private messages',tr:'Al-Ittihad · Özel mesajlarınız',ru:'Аль-Иттихад · Ваши личные сообщения'},
  search:{ar:'ابحث عن محادثة أو صديق...',en:'Search chats or friends...',tr:'Sohbet veya arkadaş ara...',ru:'Поиск чатов и друзей...'},
  empty:{ar:'ما عندك أصدقاء للمراسلة حالياً.',en:'No friends to message yet.',tr:'Henüz mesajlaşacak arkadaşınız yok.',ru:'Пока нет друзей для переписки.'},
  noMessage:{ar:'ابدأ محادثة جديدة',en:'Start a new conversation',tr:'Yeni bir sohbet başlat',ru:'Начать новый разговор'},
  loading:{ar:'جارٍ تحميل المحادثات...',en:'Loading conversations...',tr:'Sohbetler yükleniyor...',ru:'Загрузка чатов...'},
  sent:{ar:'تم الإرسال',en:'Sent',tr:'Gönderildi',ru:'Отправлено'},
  read:{ar:'تمت القراءة',en:'Read',tr:'Okundu',ru:'Прочитано'},
  online:{ar:'متصل الآن',en:'Online now',tr:'Şu anda çevrimiçi',ru:'В сети'},
  offline:{ar:'غير متصل',en:'Offline',tr:'Çevrimdışı',ru:'Не в сети'},
  lastSeenPrefix:{ar:'آخر ظهور ',en:'Last seen ',tr:'Son görülme ',ru:'Последний раз в сети '},
  neverSeen:{ar:'لم يظهر بعد',en:'Not seen yet',tr:'Henüz görülmedi',ru:'Ещё не появлялся(ась)'},
  fontTitle:{ar:'نوع الخط',en:'Font style',tr:'Yazı tipi',ru:'Стиль шрифта'},
  fontDefault:{ar:'افتراضي',en:'Default',tr:'Varsayılan',ru:'Обычный'},
  fontClear:{ar:'واضح',en:'Clear',tr:'Net',ru:'Чёткий'},
  fontNaskh:{ar:'نسخ',en:'Naskh',tr:'Nesih',ru:'Насх'},
  fontClassic:{ar:'كلاسيكي',en:'Classic',tr:'Klasik',ru:'Классический'}
 };
 return words[key]?.[lang]||words[key]?.ar||key;
}
function ensureChatInbox(){
 if(chatInboxOverlay)return chatInboxOverlay;
 chatInboxOverlay=document.createElement('div');
 chatInboxOverlay.id='chatInboxOverlay';chatInboxOverlay.className='chat-inbox-overlay';chatInboxOverlay.hidden=true;
 chatInboxOverlay.innerHTML='<section class="chat-inbox-card" role="dialog" aria-modal="true" aria-label="المحادثات"><header class="chat-inbox-head"><button type="button" id="chatInboxBack" aria-label="رجوع">‹</button><div><strong id="chatInboxTitle">المحادثات</strong><small id="chatInboxSubtitle">الاتحاد · رسائلك الخاصة</small></div><span class="chat-inbox-head-icon">💬</span></header><div class="chat-inbox-search"><input id="chatInboxSearch" type="search" placeholder="ابحث عن محادثة أو صديق..." autocomplete="off"></div><div id="chatInboxList" class="chat-inbox-list"><p class="chat-inbox-empty">جارٍ تحميل المحادثات...</p></div></section>';
 document.body.appendChild(chatInboxOverlay);
 chatInboxOverlay.querySelector('#chatInboxBack').onclick=()=>{chatInboxOverlay.hidden=true};
 chatInboxOverlay.querySelector('#chatInboxSearch').addEventListener('input',renderChatInbox);
 return chatInboxOverlay;
}
function renderChatInbox(){
 const list=chatInboxOverlay?.querySelector('#chatInboxList');if(!list)return;
 const q=(chatInboxOverlay.querySelector('#chatInboxSearch').value||'').trim().toLocaleLowerCase();
 const items=chatInboxItems.filter(x=>(x.displayName+' '+(x.lastMessage||'')).toLocaleLowerCase().includes(q));
 list.innerHTML='';
 if(!items.length){const empty=document.createElement('p');empty.className='chat-inbox-empty';empty.textContent=chatInboxItems.length?chatUiText('noMessage'):chatUiText('empty');list.appendChild(empty);return}
 items.forEach(item=>{
  const button=document.createElement('button');button.type='button';button.className='chat-inbox-row';
  const avatar=document.createElement('span');avatar.className='chat-inbox-avatar';const avatarSrc=String(item.avatarData||'');if(/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(avatarSrc)||/^https:\/\//i.test(avatarSrc)){const image=document.createElement('img');image.src=avatarSrc;image.alt='';avatar.appendChild(image)}else avatar.textContent=(item.displayName||'؟').trim().charAt(0)||'؟';
  const copy=document.createElement('span');copy.className='chat-inbox-copy';
  const top=document.createElement('span');top.className='chat-inbox-top';
  const name=document.createElement('strong');name.textContent=item.displayName;
  const presence=document.createElement('small');presence.className='chat-inbox-presence '+(item.isOnline?'online':'offline');presence.textContent=formatChatLastSeen(item.lastSeenAt,item.isOnline);
  const time=document.createElement('small');time.textContent=item.latestAt?new Date(item.latestAt).toLocaleDateString(({ar:'ar',en:'en-US',tr:'tr-TR',ru:'ru-RU'}[window.AlIttihadI18n?.getLanguage?.()||'ar']),{day:'2-digit',month:'short'}):'';
  top.append(name,presence,time);
  const preview=document.createElement('span');preview.className='chat-inbox-preview';preview.textContent=item.lastMessage||chatUiText('noMessage');
  copy.append(top,preview);button.append(avatar,copy);
  if(item.unreadCount){const badge=document.createElement('b');badge.className='chat-inbox-unread';badge.textContent=item.unreadCount>99?'99+':String(item.unreadCount);button.appendChild(badge)}
  button.addEventListener('click',()=>{chatInboxOverlay.hidden=true;openChat(item.publicId,item.displayName,true,item.avatarData,item.isOnline,item.lastSeenAt)});
  list.appendChild(button);
 });
}
async function openChatInbox(){
 if(!token){overlay.style.display='flex';view('Login');msg('سجّل الدخول أولاً لاستخدام الدردشة.',true);return}
 const panel=ensureChatInbox();panel.hidden=false;
 panel.querySelector('#chatInboxTitle').textContent=chatUiText('title');
 panel.querySelector('#chatInboxSubtitle').textContent=chatUiText('subtitle');
 panel.querySelector('#chatInboxSearch').placeholder=chatUiText('search');
 panel.querySelector('#chatInboxList').innerHTML='<p class="chat-inbox-empty">'+chatUiText('loading')+'</p>';
 try{const data=await api('/auth/conversations',undefined,'GET');chatInboxItems=data.conversations||[];renderChatInbox()}
 catch(error){panel.querySelector('#chatInboxList').textContent=error.message||'تعذر تحميل المحادثات.'}
}

function addChatInboxMenuEntry(){
 const menu=$('mobileMenuPanel');
 if(!menu)return;
 let button=menu.querySelector('#mobileChatInboxEntry');
 if(!button){
  button=document.createElement('button');button.type='button';button.id='mobileChatInboxEntry';button.className='mobile-menu-link mobile-menu-share';
  const icon=document.createElement('span');icon.textContent='💬';button.append(icon,document.createTextNode(chatUiText('openAll')));
  const mapLink=menu.querySelector('a[href="./friends-map.html"]');
  if(mapLink)mapLink.insertAdjacentElement('afterend',button);else menu.appendChild(button);
 }
 if(button.dataset.chatInboxBound!=='1'){
  button.dataset.chatInboxBound='1';
  button.addEventListener('click',()=>{menu.hidden=true;const trigger=$('mobileMenuTrigger');if(trigger)trigger.setAttribute('aria-expanded','false');openChatInbox()});
 }
}
addChatInboxMenuEntry();

function formatChatLastSeen(value,isOnline){
 if(isOnline)return chatUiText('online');
 if(!value)return chatUiText('neverSeen');
 const date=new Date(value);if(Number.isNaN(date.getTime()))return chatUiText('offline');
 const seconds=Math.max(0,Math.floor((Date.now()-date.getTime())/1000));
 const lang=window.AlIttihadI18n?.getLanguage?.()||'ar';
 const locale={ar:'ar',en:'en-US',tr:'tr-TR',ru:'ru-RU'}[lang]||'ar';
 if(seconds>7*86400)return chatUiText('lastSeenPrefix')+date.toLocaleString(locale,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
 const relative=new Intl.RelativeTimeFormat(locale,{numeric:'auto'});
 if(seconds<60)return chatUiText('lastSeenPrefix')+relative.format(-seconds,'second');
 if(seconds<3600)return chatUiText('lastSeenPrefix')+relative.format(-Math.floor(seconds/60),'minute');
 if(seconds<86400)return chatUiText('lastSeenPrefix')+relative.format(-Math.floor(seconds/3600),'hour');
 return chatUiText('lastSeenPrefix')+relative.format(-Math.floor(seconds/86400),'day');
}
function updateChatPresence(isOnline,lastSeenAt){const el=$('privateChatPresence');if(!el)return;el.textContent=formatChatLastSeen(lastSeenAt,isOnline);el.classList.toggle('online',!!isOnline);el.classList.toggle('offline',!isOnline)}
function closeChat(){
    if(chatPollTimer){clearInterval(chatPollTimer);chatPollTimer=null}
    activeChat=null;chatLastId=0;chatLoading=false;
    if($('privateChatOverlay'))$('privateChatOverlay').hidden=true;
    if(chatInboxReturn&&chatInboxOverlay){chatInboxReturn=false;chatInboxOverlay.hidden=false;openChatInbox()}
}
async function openChat(publicId,displayName,fromInbox,avatarData,isOnline,lastSeenAt){
    chatInboxReturn=!!fromInbox;
    if(!token){msg('سجّل الدخول أولاً لاستخدام الدردشة.',true);return}
    ensureChatDialog();
    if(chatPollTimer){clearInterval(chatPollTimer);chatPollTimer=null}
    activeChat={publicId,displayName:displayName||'مستخدم لوحة التسعير',isOnline:!!isOnline,lastSeenAt:lastSeenAt||null};
    chatLastId=0;$('privateChatName').textContent=activeChat.displayName;updateChatPresence(activeChat.isOnline,activeChat.lastSeenAt);const chatAvatar=$('privateChatAvatar');const safeAvatar=String(avatarData||'');if(chatAvatar){if(/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(safeAvatar)||/^https:\/\//i.test(safeAvatar)){chatAvatar.src=safeAvatar;chatAvatar.hidden=false}else{chatAvatar.removeAttribute('src');chatAvatar.hidden=true}}
    $('privateChatMessages').innerHTML='<p class="private-chat-empty">جارٍ تحميل المحادثة...</p>';
    $('privateChatOverlay').hidden=false;$('privateChatInput').value='';setChatReplyTarget(null);
    await refreshChat(true);
    chatPollTimer=setInterval(()=>{if(activeChat&&!document.hidden)refreshChat(false)},1500);
    $('privateChatInput').focus();
}
function setChatReplyTarget(message){
 const preview=$('privateChatReplyPreview');chatReplyTarget=message||null;if(!preview)return;preview.innerHTML='';preview.hidden=!chatReplyTarget;if(!chatReplyTarget)return;
 const copy=document.createElement('span');copy.className='private-chat-reply-copy';const label=document.createElement('strong');label.textContent='↩ '+(chatReplyTarget.mine?'أنت':'رد على الرسالة');const excerpt=document.createElement('small');excerpt.textContent=String(chatReplyTarget.text||'').slice(0,110);copy.append(label,excerpt);
 const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','إلغاء الرد');close.onclick=()=>setChatReplyTarget(null);preview.append(copy,close);
}
function updateChatDeliveryState(bubble,message){const status=bubble.querySelector('.private-chat-status');if(!status||!message.mine)return;status.textContent=message.read?'✓✓':message.delivered?'✓✓':'✓';status.classList.toggle('is-read',!!message.read);status.classList.toggle('is-delivered',!!message.delivered&&!message.read);status.title=message.read?'تمت القراءة':message.delivered?'وصلت':'تم الإرسال'}
function appendChatMessage(message){
 const list=$('privateChatMessages');const empty=list.querySelector('.private-chat-empty');if(empty)empty.remove();
 const bubble=document.createElement('div');bubble.className='private-chat-bubble '+(message.mine?'mine':'theirs');bubble.dataset.messageId=String(message.id||'');
 if(message.replyTo){bubble.classList.add('is-reply-message');bubble.dataset.replyToId=String(message.replyTo.id||'');const original=list.querySelector('[data-message-id="'+String(message.replyTo.id||'')+'"]');if(original)original.classList.add('is-replied-to');const quote=document.createElement('div');quote.className='private-chat-reply-quote';const who=document.createElement('strong');who.textContent=message.replyTo.mine?'أنت':'رد على رسالة';const excerpt=document.createElement('span');excerpt.textContent=message.replyTo.text||'';quote.append(who,excerpt);bubble.appendChild(quote)}
 const body=document.createElement('div');body.className='private-chat-body';body.textContent=message.text;const meta=document.createElement('small');meta.className='private-chat-meta';const date=new Date(message.createdAt);meta.textContent=Number.isNaN(date.getTime())?'':date.toLocaleString(({ar:'ar',en:'en-US',tr:'tr-TR',ru:'ru-RU'}[window.AlIttihadI18n?.getLanguage()||'ar']),{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'});
 const status=document.createElement('span');status.className='private-chat-status';if(message.mine){meta.append(document.createTextNode(' '),status);updateChatDeliveryState(bubble,message)}
 bubble.append(body,meta);list.appendChild(bubble);
 if(matchMedia('(max-width:699px)').matches){
  bubble.style.touchAction='pan-y';
  let swipeStart=null;
  bubble.addEventListener('touchstart',event=>{
   if(event.touches.length!==1||event.target.closest('button,a,input,textarea')){swipeStart=null;return}
   const t=event.touches[0];swipeStart={x:t.clientX,y:t.clientY};
  },{passive:true});
  bubble.addEventListener('touchend',event=>{
   if(!swipeStart||!event.changedTouches.length)return;
   const t=event.changedTouches[0],dx=t.clientX-swipeStart.x,dy=t.clientY-swipeStart.y;
   swipeStart=null;
   if(Math.abs(dx)>=58&&Math.abs(dx)>Math.abs(dy)*1.25){
    setChatReplyTarget(message);
    $('privateChatInput').focus({preventScroll:true});
   }
  },{passive:true});
  bubble.addEventListener('touchcancel',()=>{swipeStart=null},{passive:true});
 }
 list.scrollTop=list.scrollHeight;
}
async function refreshChat(initial){
    if(!activeChat||chatLoading)return;
    chatLoading=true;const peer=activeChat;
    try{
        const data=await api('/auth/chat/'+encodeURIComponent(peer.publicId)+(chatLastId?'?after='+chatLastId:''),undefined,'GET');
        if(!activeChat||activeChat.publicId!==peer.publicId)return;
        if(data.peer){activeChat.displayName=data.peer.displayName||activeChat.displayName;activeChat.isOnline=!!data.peer.isOnline;activeChat.lastSeenAt=data.peer.lastSeenAt||activeChat.lastSeenAt;$('privateChatName').textContent=activeChat.displayName;updateChatPresence(activeChat.isOnline,activeChat.lastSeenAt);const img=$('privateChatAvatar'),src=String(data.peer.avatarData||'');if(img){if(/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(src)||/^https:\/\//i.test(src)){img.src=src;img.hidden=false}else{img.removeAttribute('src');img.hidden=true}}}
        (data.messages||[]).forEach(message=>{appendChatMessage(message);chatLastId=Math.max(chatLastId,Number(message.id)||0)});
        if(initial&&!(data.messages||[]).length)$('privateChatMessages').innerHTML='<p class="private-chat-empty">لا توجد رسائل بعد. ابدأ المحادثة الآن.</p>';
        (data.deliveredMessageIds||[]).forEach(id=>{const bubble=$('privateChatMessages').querySelector('[data-message-id="'+String(id)+'"]');if(bubble){const status=bubble.querySelector('.private-chat-status');if(status&&!status.classList.contains('is-read')){status.textContent='✓✓';status.classList.add('is-delivered');status.title='وصلت'}}});(data.readMessageIds||[]).forEach(id=>{const bubble=$('privateChatMessages').querySelector('[data-message-id="'+String(id)+'"]');if(bubble){const status=bubble.querySelector('.private-chat-status');if(status){status.textContent='✓✓';status.classList.add('is-read');status.title='تمت القراءة'}}});(data.messages||[]).filter(m=>m.mine).forEach(m=>{const bubble=$('privateChatMessages').querySelector('[data-message-id="'+String(m.id)+'"]');if(bubble)updateChatDeliveryState(bubble,m)});
    }catch(e){
        if(initial)$('privateChatMessages').innerHTML='<p class="private-chat-empty">'+escapeChatText(e.message)+'</p>';
        else if(e.message.includes('الأصدقاء')){closeChat();msg(e.message,true)}
    }finally{chatLoading=false;if(initial&&activeChat&&activeChat.publicId===peer.publicId)refreshNotificationSummary()}
}
function escapeChatText(value){const p=document.createElement('p');p.textContent=String(value||'تعذر تحميل المحادثة.');return p.innerHTML}
async function sendChatMessage(event){
    event.preventDefault();
    if(!activeChat||chatSending)return;
    const textValue=$('privateChatInput').value.trim();
    if(!textValue)return;
    chatSending=true;$('privateChatSend').disabled=true;
    try{
        const data=await api('/auth/chat/'+encodeURIComponent(activeChat.publicId),{text:textValue,...(chatReplyTarget?{replyToId:chatReplyTarget.id}:{})});
        $('privateChatInput').value='';setChatReplyTarget(null);
        if(data.message){appendChatMessage(data.message);chatLastId=Math.max(chatLastId,Number(data.message.id)||0)}
    }catch(e){msg(e.message,true)}
    finally{chatSending=false;$('privateChatSend').disabled=false;$('privateChatInput').focus()}
}
async function unfriend(publicId){
    if(!confirm('متأكد إنك بدك تلغي الصداقة؟ رح تتوقف الدردشة بيناتكن، وسجل الرسائل بيبقى محفوظ.'))return;
    try{
        const result=await api('/auth/friends/'+encodeURIComponent(publicId),undefined,'DELETE');
        if(activeChat?.publicId===publicId)closeChat();
        msg(result.message||'تم إلغاء الصداقة.');
        await loadFriendsPanel();
        await openPublicProfile(publicId);
    }catch(e){msg(e.message,true)}
}
async function loadFriendsPanel(){
    if(!token||!$('profileFriendsList'))return;
    try{
        const [friends,requests]=await Promise.all([api('/auth/friends',undefined,'GET'),api('/auth/friend-requests',undefined,'GET')]);
        const list=$('profileFriendsList');if(!list)return;list.innerHTML='';
        (requests.requests||[]).forEach(item=>{
            const row=document.createElement('div');row.className='profile-friend-row';
            const name=document.createElement('span');name.textContent=item.displayName+' — طلب صداقة';
            const accept=document.createElement('button');accept.textContent='قبول';accept.onclick=async()=>{try{await api('/auth/friend-requests/'+item.id+'/respond',{action:'accept'});loadFriendsPanel()}catch(e){msg(e.message,true)}};
            row.append(name,accept);list.appendChild(row);
        });
        (friends.friends||[]).forEach(item=>{
            const row=document.createElement('div');row.className='profile-friend-row';
            const name=document.createElement('span');name.textContent=item.displayName;
            const actions=document.createElement('div');actions.className='profile-friend-actions';
            const chatBtn=document.createElement('button');chatBtn.textContent='💬';chatBtn.title='مراسلة';chatBtn.onclick=()=>openChat(item.publicId,item.displayName);
            const openBtn=document.createElement('button');openBtn.textContent='عرض';openBtn.onclick=()=>openPublicProfile(item.publicId);
            const removeBtn=document.createElement('button');removeBtn.textContent='إلغاء';removeBtn.className='friend-remove-btn';removeBtn.onclick=()=>unfriend(item.publicId);
            actions.append(chatBtn,openBtn,removeBtn);row.append(name,actions);list.appendChild(row);
        });
        if(!list.children.length)list.textContent='لا يوجد أصدقاء أو طلبات صداقة حالياً.';
    }catch(e){const list=$('profileFriendsList');if(list)list.textContent=e.message}
}

/* Mobile settings: notification permission and app language. */
const appSettingsStyle=document.createElement('style');
appSettingsStyle.textContent='.app-settings-overlay{position:fixed;inset:0;z-index:16000;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(0,0,0,.78);direction:rtl;font-family:Arial}.app-settings-overlay.open{display:flex}.app-settings-card{width:min(440px,100%);max-height:88dvh;overflow:auto;padding:18px;border:1px solid rgba(244,196,48,.4);border-radius:19px;background:linear-gradient(160deg,#142b52,#091a35);color:#fff;box-shadow:0 18px 60px #0009}.app-settings-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}.app-settings-head h3{margin:0;color:#f4d66d;font-size:19px}.app-settings-close{width:34px;height:34px;border:0;border-radius:50%;background:#ffffff16;color:#fff;font-size:22px}.app-settings-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 2px;border-bottom:1px solid #ffffff16}.app-settings-copy{display:flex;flex:1;min-width:0;flex-direction:column;gap:5px}.app-settings-copy strong{font-size:14px}.app-settings-copy small{color:#b8c6dc;font-size:11px;line-height:1.5}.app-settings-row select{min-width:120px;padding:10px;border:1px solid #657493;border-radius:9px;background:#091a38;color:#fff;font:13px Arial}.app-settings-action{min-width:105px;padding:10px 12px;border:0;border-radius:9px;background:#f4c430;color:#102247;font-weight:bold}.app-settings-action.off{background:#344866;color:#fff}.app-settings-note{margin:14px 0 0;color:#aebbd2;font-size:11px;line-height:1.7}';
document.head.appendChild(appSettingsStyle);
function applyAppLanguage(lang){
 const chosen=['ar','en','tr','ru'].includes(lang)?lang:'ar';
 if(window.AlIttihadI18n)window.AlIttihadI18n.setLanguage(chosen);
 else{localStorage.setItem('alIttihadAppLanguage',chosen);document.documentElement.lang=chosen;document.documentElement.dir=chosen==='ar'?'rtl':'ltr';}
 const chatLauncher=document.querySelector('.mobile-chat-inbox-trigger');if(chatLauncher)chatLauncher.textContent='💬 '+chatUiText('openAll');
 const chatMenuEntry=document.getElementById('mobileChatInboxEntry');if(chatMenuEntry&&chatMenuEntry.lastChild)chatMenuEntry.lastChild.textContent=chatUiText('openAll');
 const langSelect=document.getElementById('appLanguageSelect');if(langSelect)langSelect.value=chosen;
 if(token)syncExistingAuthPush();
}
function appVapidBytes(base64){const padding='='.repeat((4-base64.length%4)%4);const raw=atob((base64+padding).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0))}
function ensureSettingsPanel(){
 let overlay=document.getElementById('appSettingsOverlay');if(overlay)return overlay;
 overlay=document.createElement('div');overlay.id='appSettingsOverlay';overlay.className='app-settings-overlay';
 overlay.innerHTML='<section class="app-settings-card" role="dialog" aria-modal="true" aria-labelledby="appSettingsTitle"><header class="app-settings-head"><h3 id="appSettingsTitle">⚙️ الإعدادات</h3><button type="button" class="app-settings-close" id="appSettingsClose" aria-label="إغلاق">×</button></header><div class="app-settings-row"><div class="app-settings-copy"><strong>🔔 الإشعارات</strong><small id="appPushStatus">إدارة إشعارات الرسائل وطلبات الصداقة</small></div><button type="button" class="app-settings-action" id="appPushToggle">تفعيل</button></div><div class="app-settings-row"><div class="app-settings-copy"><strong>🌐 اللغة</strong><small>تغيير لغة واجهة التطبيق</small></div><select id="appLanguageSelect" aria-label="لغة التطبيق"><option value="ar">العربية</option><option value="en">English</option><option value="tr">Türkçe</option><option value="ru">Русский</option></select></div><p class="app-settings-note">يتم حفظ اختيار اللغة على هذا الجهاز وتطبيقها على صفحات التطبيق.</p></section>';
 document.body.appendChild(overlay);
 const close=()=>overlay.classList.remove('open');
 overlay.querySelector('#appSettingsClose').onclick=close;
 overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
 overlay.querySelector('#appLanguageSelect').addEventListener('change',e=>applyAppLanguage(e.target.value));
 overlay.querySelector('#appPushToggle').addEventListener('click',toggleAppPush);
 return overlay;
}
function openAppSettings(){
 const panel=ensureSettingsPanel();panel.classList.add('open');
 const lang=localStorage.getItem('alIttihadAppLanguage')||'ar';
 panel.querySelector('#appLanguageSelect').value=lang;
 refreshAppPushStatus();
}
async function refreshAppPushStatus(){
 const panel=document.getElementById('appSettingsOverlay');if(!panel)return;
 const status=panel.querySelector('#appPushStatus'),button=panel.querySelector('#appPushToggle');
 const permission=('Notification' in window)?Notification.permission:'unsupported';
 let subscription=null;
 try{const reg=await navigator.serviceWorker?.getRegistration();subscription=reg&&await reg.pushManager.getSubscription()}catch(_){}
 const active=permission==='granted'&&!!subscription;
 status.textContent=permission==='unsupported'?'المتصفح لا يدعم الإشعارات':active?'تنبيهات الرسائل وطلبات الصداقة مفعّلة تلقائياً على هذا الجهاز':permission==='denied'?'الإشعارات محظورة من إعدادات الجهاز؛ اسمح بها من إعدادات المتصفح':'فعّل الإشعارات مرة واحدة، وبعدها تُسجّل الرسائل تلقائياً';
 button.textContent=active?'مفعّلة':permission==='denied'?'محظورة':'تفعيل';button.disabled=active||permission==='denied'||permission==='unsupported';button.classList.toggle('off',active);
}
async function toggleAppPush(){
 const panel=document.getElementById('appSettingsOverlay'),button=panel.querySelector('#appPushToggle'),status=panel.querySelector('#appPushStatus');
 if(!token){status.textContent='سجّل الدخول أولاً لتفعيل إشعارات الحساب.';return}
 button.disabled=true;
 try{
  if(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window))throw Error('هذا المتصفح لا يدعم إشعارات التطبيق.');
  const reg=await navigator.serviceWorker.register('./sw.js?v=5');
  let sub=await reg.pushManager.getSubscription();
  if(sub&&Notification.permission==='granted'){
   await saveAuthPushSubscription(sub);
   status.textContent='تنبيهات الرسائل مفعّلة ولا يمكن إيقافها من داخل التطبيق.';
  }else{
   const permission=await Notification.requestPermission();
   if(permission!=='granted')throw Error(permission==='denied'?'الإشعارات محظورة. فعّلها من إعدادات المتصفح.':'لم يتم السماح بالإشعارات.');
   const keyResponse=await fetch(API+'/auth/push/public-key');const keyData=await keyResponse.json();
   if(!keyResponse.ok||!keyData.publicKey)throw Error(keyData.error||'تعذر تجهيز خدمة الإشعارات.');
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:appVapidBytes(keyData.publicKey)});
   await saveAuthPushSubscription(sub);
   status.textContent='تم تفعيل إشعارات الرسائل وطلبات الصداقة.';
  }
  await refreshAppPushStatus();
 }catch(error){status.textContent=error.message||'تعذر تحديث إعداد الإشعارات.'}
 finally{await refreshAppPushStatus()}
}
const mobileSettingsButton=document.getElementById('mobileSettingsButton');
if(mobileSettingsButton)mobileSettingsButton.addEventListener('click',()=>{const menu=document.getElementById('mobileMenuPanel'),trigger=document.getElementById('mobileMenuTrigger');if(menu)menu.hidden=true;if(trigger)trigger.setAttribute('aria-expanded','false');openAppSettings()});
applyAppLanguage(localStorage.getItem('alIttihadAppLanguage')||'ar');

const qrStyles=document.createElement('style');
qrStyles.textContent="\n.profile-qr-tools{display:flex;gap:8px;padding:0 14px 12px;background:#102247}\n.profile-qr-tools button{flex:1;min-height:38px;border:1px solid rgba(244,196,48,.35)!important;border-radius:9px!important;background:rgba(244,196,48,.09)!important;color:#f4d66d!important;font-size:12px!important}\n.qr-action-overlay{position:fixed;inset:0;z-index:14000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(0,0,0,.78);direction:rtl;font-family:Arial}\n.qr-action-card{position:relative;width:min(360px,100%);padding:22px 18px 18px;border:1px solid rgba(244,196,48,.4);border-radius:20px;background:#102247;color:#fff;text-align:center;box-shadow:0 18px 60px #0009}\n.qr-action-card h3{margin:6px 0 16px;color:#f4d66d;font-size:18px}\n.qr-action-close{position:absolute;left:12px;top:10px;width:32px;height:32px;border:0;border-radius:50%;background:#ffffff15;color:#fff;font-size:22px}\n.qr-code-canvas{display:flex;justify-content:center;align-items:center;min-height:230px;padding:10px;border-radius:14px;background:#fff}\n.qr-code-canvas img{max-width:100%;height:auto}\n.qr-action-card p{margin:12px 0;color:#cbd7e8;font-size:12px;line-height:1.7}\n.qr-action-main{width:100%;margin-top:8px;padding:12px;border:0;border-radius:10px;background:#f4c430;color:#102247;font-weight:bold}\n.qr-reader{width:100%;overflow:hidden;border-radius:12px;background:#08172e}\n.qr-reader video{border-radius:12px}\n.public-profile-wrap{padding:0 0 24px;text-align:center}\n.public-profile-cover{height:142px;margin:-2px -18px 0;padding:18px 20px;box-sizing:border-box;text-align:left;background:linear-gradient(120deg,#183c68,#b48b25);color:#fff;font-size:11px;font-weight:800;letter-spacing:1.5px}\n.public-profile-avatar{width:112px;height:112px;margin:-55px auto 10px;padding:5px;border:2px solid #f4c430;border-radius:50%;background:#102247;box-sizing:border-box}\n.public-profile-avatar img{width:100%;height:100%;display:block;border-radius:50%;object-fit:cover}\n#publicName{margin:8px 0;color:#fff;font-size:21px}\n.public-profile-count{margin-bottom:15px;color:#cbd7e8;font-size:12px}\n.public-profile-bio,.public-profile-facts,.public-profile-contact{margin:10px 0;padding:14px;border:1px solid rgba(244,196,48,.17);border-radius:13px;background:rgba(255,255,255,.045);text-align:right}\n.public-profile-bio h4{margin:0 0 8px;color:#f4d66d;font-size:13px}\n.public-profile-bio p{margin:0;color:#e2e9f4;font-size:13px;line-height:1.8}\n.public-profile-facts{display:flex;gap:9px;flex-wrap:wrap}\n.public-profile-fact{display:flex;flex:1;min-width:90px;flex-direction:column;gap:6px;padding:8px;border-radius:9px;background:#091a38}\n.public-profile-fact small{color:#aebbd2;font-size:10px}\n.public-profile-fact strong{color:#fff;font-size:12px}\n.public-profile-contact:empty{display:none}\n.public-profile-actions{display:flex;gap:8px;margin-top:16px}\n.public-profile-actions button{flex:1;min-height:44px;padding:10px;border:0;border-radius:10px;background:#f4c430;color:#102247;font-weight:bold;font-size:13px}\n.public-profile-actions button:disabled{opacity:.7}\n.public-profile-actions .public-profile-secondary{background:#253b5e;color:#fff}\n.profile-friend-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 0;border-bottom:1px solid rgba(244,196,48,.15);color:#fff;font-size:12px}\n.profile-friend-row button{padding:7px 10px;background:#f4c430;color:#102247;font-size:11px}\n@media(min-width:700px){.public-profile-cover{margin-left:-24px;margin-right:-24px}}\n";
document.head.appendChild(qrStyles);
const chatStyles=document.createElement('style');chatStyles.textContent="\n.private-chat-overlay{position:fixed;inset:0;z-index:14600;display:flex;align-items:center;justify-content:center;padding:0;background:#08172e;direction:rtl;font-family:Arial}\n.private-chat-overlay[hidden]{display:none!important}\n.private-chat-card{display:flex;flex-direction:column;width:100%;height:100%;max-height:100dvh;overflow:hidden;border:0;border-radius:0;background:linear-gradient(180deg,#10264a,#091a35);color:#fff;box-shadow:none}\n.private-chat-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;border-bottom:1px solid #ffffff18;background:#0b1b38}\n.private-chat-head div{display:flex;flex-direction:column;gap:5px}\n.private-chat-head strong{color:#f4d66d;font-size:16px}\n.private-chat-head small{color:#b8c6dc;font-size:11px}\n.private-chat-head button{width:34px;height:34px;border:0;border-radius:50%;background:#ffffff15;color:#fff;font-size:23px}\n.private-chat-messages{display:flex;flex:1;flex-direction:column;gap:10px;overflow-y:auto;padding:15px;background:linear-gradient(180deg,#0c1c38,#102247)}\n.private-chat-empty{margin:auto;color:#aebbd2;font-size:13px;text-align:center}\n.private-chat-bubble{max-width:84%;padding:9px 12px;border-radius:13px;overflow-wrap:anywhere}\n.private-chat-bubble.mine{align-self:flex-start;border-bottom-right-radius:4px;background:#f4c430;color:#102247}\n.private-chat-bubble.theirs{align-self:flex-end;border-bottom-left-radius:4px;background:#263e63;color:#fff}\n.private-chat-body{white-space:pre-wrap;font-size:14px;line-height:1.65}\n.private-chat-meta{display:block;margin-top:4px;font-size:9px;opacity:.7;text-align:left}\n.private-chat-compose{display:flex;align-items:flex-end;gap:8px;padding:10px;border-top:1px solid #ffffff18;background:#0b1b38}\n.private-chat-compose textarea{flex:1;min-width:0;max-height:110px;resize:vertical;padding:10px;border:1px solid #ffffff25;border-radius:10px;background:#172e51;color:#fff;font:inherit;font-size:13px}\n.private-chat-compose button{min-width:68px;height:42px;border:0;border-radius:10px;background:#f4c430;color:#102247;font-weight:bold}\n.private-chat-compose button:disabled{opacity:.5}\n.private-chat-note{padding:0 12px 9px;background:#0b1b38;color:#94a7c4;font-size:10px;text-align:center}\n@media(min-width:700px){.private-chat-overlay{padding:20px;background:#000b}.private-chat-card{width:min(560px,100%);height:min(780px,92dvh);border:1px solid rgba(244,196,48,.3);border-radius:20px;box-shadow:0 18px 60px #0009}}\n.profile-friend-actions{display:flex;align-items:center;gap:5px;flex-shrink:0}\n.profile-friend-actions button{padding:7px 9px!important;min-width:32px}\n.profile-friend-actions .friend-remove-btn{background:#743d49!important;color:#fff!important}\n.profile-friend-row{flex-wrap:wrap}\n.public-profile-actions{flex-wrap:wrap}\n.public-profile-actions button{min-width:110px}\n";chatStyles.textContent+='@media(max-width:699px){.chat-desktop-tagline{display:none!important}}@media(min-width:700px){.chat-presence,.chat-inbox-presence{display:none!important}}';document.head.appendChild(chatStyles);
const chatInboxStyle=document.createElement('style');
chatInboxStyle.textContent='.mobile-chat-inbox-trigger{display:block;width:100%;margin:9px 0;padding:11px;border:1px solid rgba(244,196,48,.35);border-radius:10px;background:rgba(244,196,48,.1);color:#f4d66d;font:700 12px Arial;text-align:center}.chat-inbox-overlay{position:fixed;inset:0;z-index:14600;display:flex;align-items:center;justify-content:center;padding:0;background:#08172e;direction:rtl;font-family:Arial}.chat-inbox-overlay[hidden]{display:none!important}.chat-inbox-card{display:flex;flex-direction:column;width:100%;height:100%;max-height:100dvh;background:linear-gradient(180deg,#10264a,#091a35);color:#fff;overflow:hidden}.chat-inbox-head{display:flex;align-items:center;gap:12px;padding:16px;border-bottom:1px solid #ffffff18;background:#0b1b38}.chat-inbox-head>button{width:38px;height:38px;border:0;border-radius:50%;background:#ffffff16;color:#f4d66d;font-size:27px}.chat-inbox-head>div{display:flex;flex:1;flex-direction:column;gap:4px}.chat-inbox-head strong{color:#f4d66d;font-size:18px}.chat-inbox-head small{color:#aebbd2;font-size:11px}.chat-inbox-head-icon{font-size:23px}.chat-inbox-search{padding:13px 14px;border-bottom:1px solid #ffffff12}.chat-inbox-search input{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #ffffff20;border-radius:12px;background:#091a38;color:#fff;font:14px Arial;outline:none}.chat-inbox-list{flex:1;overflow-y:auto}.chat-inbox-row{display:flex;align-items:center;gap:12px;width:100%;padding:13px 15px;border:0;border-bottom:1px solid #ffffff12;background:transparent;color:#fff;text-align:right}.chat-inbox-avatar{position:relative;display:grid;place-items:center;width:49px;height:49px;min-width:49px;min-height:49px;flex:0 0 49px;box-sizing:border-box;overflow:hidden!important;isolation:isolate;clip-path:circle(50%);border:1px solid rgba(244,196,48,.35);border-radius:50%!important;background:linear-gradient(145deg,#294b72,#142b4d);color:#f4d66d;font-size:19px;font-weight:bold}.chat-inbox-avatar img{position:absolute!important;inset:0!important;display:block!important;width:100%!important;height:100%!important;min-width:100%!important;min-height:100%!important;max-width:none!important;max-height:none!important;box-sizing:border-box!important;object-fit:cover!important;object-position:center!important;border:0!important;border-radius:50%!important;clip-path:circle(50%)!important}.private-chat-avatar{display:block!important;width:42px!important;height:42px!important;min-width:42px!important;min-height:42px!important;flex:0 0 42px!important;box-sizing:border-box!important;overflow:hidden!important;object-fit:cover!important;object-position:center!important;border:1px solid rgba(244,196,48,.5)!important;border-radius:50%!important;clip-path:circle(50%)!important;background:#263e63}.private-chat-avatar[hidden]{display:none}.chat-inbox-copy{display:flex;flex:1;min-width:0;flex-direction:column;gap:7px}.chat-inbox-top{display:flex;align-items:center;justify-content:space-between;gap:8px}.chat-inbox-top strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}.chat-inbox-top small{flex:0 0 auto;color:#93a6c2;font-size:10px}.chat-inbox-preview{overflow:hidden;color:#aebbd2;font-size:12px;text-overflow:ellipsis;white-space:nowrap}.chat-inbox-presence{font-size:10px!important;white-space:nowrap}.chat-inbox-presence.online,.chat-presence.online{color:#55d69a!important}.chat-inbox-presence.offline,.chat-presence.offline{color:#aebbd2!important}.chat-presence{font-size:11px!important}.chat-inbox-unread{display:grid;place-items:center;min-width:21px;height:21px;padding:0 5px;border-radius:20px;background:#d93645;color:#fff;font-size:10px}.chat-inbox-empty{margin:auto;padding:35px 18px;color:#aebbd2;font-size:13px;text-align:center;line-height:1.8}@media(min-width:700px){.chat-inbox-overlay{padding:20px;background:#000b}.chat-inbox-card{width:min(560px,100%);height:min(780px,92dvh);border:1px solid rgba(244,196,48,.3);border-radius:20px}}';
document.head.appendChild(chatInboxStyle);
const notificationCenterStyle=document.createElement('style');
notificationCenterStyle.textContent='.mobile-notification-panel{position:absolute;top:calc(100% + 7px);left:0;z-index:6100;width:min(310px,calc(100vw - 24px));max-height:min(65vh,480px);overflow-y:auto;padding:10px;border:1px solid rgba(244,196,48,.42);border-radius:13px;background:rgba(8,21,47,.99);box-shadow:0 10px 28px #0007;direction:rtl}.mobile-notification-panel[hidden]{display:none!important}.mobile-notification-title{padding:4px 5px 10px;color:#f4d66d;font-size:13px;font-weight:bold;border-bottom:1px solid rgba(244,196,48,.18)}.mobile-notification-item{display:flex;align-items:center;gap:9px;width:100%;padding:10px 5px;border:0;border-bottom:1px solid rgba(255,255,255,.08);background:transparent;color:#fff;text-align:right;cursor:pointer}.mobile-notification-icon{display:grid;place-items:center;width:34px;height:34px;flex:0 0 34px;border-radius:10px;background:rgba(244,196,48,.13);font-size:17px}.mobile-notification-copy{display:flex;flex:1;min-width:0;flex-direction:column;gap:4px}.mobile-notification-copy strong{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mobile-notification-copy small{color:#b8c6dc;font-size:10px}.mobile-notification-count{padding:4px 7px;border-radius:20px;background:#d93645;color:#fff;font-size:10px}.mobile-notification-empty{margin:0;padding:18px 8px;color:#c4d1e5;font-size:12px;text-align:center}';
document.head.appendChild(notificationCenterStyle);


updateEntry();if(token)load().then(()=>{if(pendingChatPublicId)resumePendingChat()});
const sharedProfileId=new URLSearchParams(location.search).get('profile');if(sharedProfileId){overlay.style.display='flex';openPublicProfile(sharedProfileId)}
if(pendingChatPublicId&&!token){overlay.style.display='flex';view('Login');msg('سجّل الدخول لفتح المحادثة التي وصلتك.');}
startNotificationPolling();
})();