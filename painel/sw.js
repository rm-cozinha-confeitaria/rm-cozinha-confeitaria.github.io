/* Notificações do painel (v0.13.0). O envio chega sem conteúdo; o texto é buscado no servidor com a chave deste aparelho.
   Não guarda páginas nem intercepta a navegação. */
var CAIXA = 'rm-avisos', CFG = 'cfg.json';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

function ler() { return caches.open(CAIXA).then(function (c) { return c.match(CFG); }).then(function (r) { return r ? r.json() : null; }).catch(function () { return null; }); }
function gravar(o) { return caches.open(CAIXA).then(function (c) { return c.put(CFG, new Response(JSON.stringify(o))); }); }
function api(cfg, action, payload) {
  var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 15000);
  return fetch(cfg.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, payload: payload }), redirect: 'follow', signal: ctl.signal })
    .then(function (r) { return r.json(); }).then(function (r) { clearTimeout(t); if (!r.ok) throw r.error; return r.data; }, function (e) { clearTimeout(t); throw e; });
}
function mostrar(a) {
  return self.registration.showNotification(a.titulo, { body: a.corpo || '', tag: a.tag, icon: '../icones/icone-192.png', badge: '../icones/icone-192.png', lang: 'pt-BR', data: { url: a.url || '#inicio' } });
}
// iPhone e Android exigem mostrar algo a cada envio: sem internet para buscar o texto, sai um aviso genérico
var GENERICO = { titulo: 'RM Cozinha & Confeitaria', corpo: 'Há novidade nos pedidos. Toque para abrir o painel.', tag: 'rm-generico', url: '#inicio' };
self.addEventListener('push', function (e) {
  e.waitUntil(ler().then(function (cfg) {
    if (!cfg) return mostrar(GENERICO);
    return api(cfg, 'public.avisos', { chave: cfg.chave, desde: cfg.desde || '' }).then(function (r) {
      var l = r.avisos || []; if (!l.length) return mostrar(GENERICO);
      return Promise.all(l.map(mostrar)).then(function () { cfg.desde = l[l.length - 1].id; return gravar(cfg); });
    }).catch(function () { return mostrar(GENERICO); });
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '#inicio', destino = new URL(url, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
    var j = l.filter(function (c) { return c.url.indexOf(self.registration.scope) === 0; })[0];
    if (!j) return self.clients.openWindow(destino);
    j.postMessage({ abrir: url });
    return j.focus ? j.focus() : null;
  }));
});
self.addEventListener('pushsubscriptionchange', function (e) {
  e.waitUntil(ler().then(function (cfg) {
    if (!cfg) return;
    return self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cfg.vapid }).then(function (s) { return api(cfg, 'public.avisosRenovar', { chave: cfg.chave, endpoint: s.endpoint }); });
  }).catch(function () {}));
});
