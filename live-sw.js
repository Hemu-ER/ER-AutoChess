'use strict';
/* Online-only simulation: no cached JS, HTML, account responses or game state. */
self.addEventListener('install',()=>{});
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 if(event.request.mode!=='navigate'||event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>L.I.V.E.</title><body style="background:#0b1822;color:#d6e9ed;font:18px system-ui;text-align:center;padding:15vh 20px"><h1>L.I.V.E.</h1><p>연구 네트워크에 연결할 수 없습니다.</p><button onclick="location.reload()">다시 연결</button></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
