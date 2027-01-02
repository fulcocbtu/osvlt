// Guarda os arquivos do app no celular para abrir mesmo sem internet.
// Ao publicar uma versão nova do app, aumente o número abaixo.
var VERSAO = 'os-vlt-v10';
var ARQUIVOS = ['./', './index.html', './evidencia.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function(e) {
  e.waitUntil(caches.open(VERSAO).then(function(c) { return c.addAll(ARQUIVOS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function(e) {
  e.waitUntil(caches.keys().then(function(chaves) {
    return Promise.all(chaves.filter(function(k) { return k !== VERSAO; }).map(function(k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

// Só os arquivos do próprio app passam por aqui (a planilha é outro endereço).
// Rede primeiro (para pegar versão nova); sem internet, usa a cópia guardada.
self.addEventListener('fetch', function(e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then(function(r) {
      var copia = r.clone();
      caches.open(VERSAO).then(function(c) { c.put(e.request, copia); });
      return r;
    }).catch(function() {
      return caches.match(e.request, { ignoreSearch: true }).then(function(r) { return r || caches.match('./index.html'); });
    })
  );
});
