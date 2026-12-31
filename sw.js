// Guarda os arquivos do app no celular para abrir mesmo sem internet.
// Ao publicar uma versão nova do app, aumente o número abaixo.
var VERSAO = 'os-vlt-v3';
var CACHE_OCR = 'osvlt-ocr';       // leitor de prints (Tesseract): fica guardado para usar sem internet
var CACHE_SHARE = 'osvlt-share';   // print compartilhado: fica só até o app ler (e é apagado)
var ARQUIVOS = ['./', './index.html', './evidencia.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function(e) {
  e.waitUntil(caches.open(VERSAO).then(function(c) { return c.addAll(ARQUIVOS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function(e) {
  e.waitUntil(caches.keys().then(function(chaves) {
    return Promise.all(chaves.filter(function(k) { return k !== VERSAO && k !== CACHE_OCR && k !== CACHE_SHARE; })
      .map(function(k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

self.addEventListener('fetch', function(e) {
  var url = new URL(e.request.url);

  // "Compartilhar" do Android → recebe o print, guarda só até o app abrir e ler
  if (e.request.method === 'POST' && url.origin === self.location.origin && /\/share\/?$/.test(url.pathname)) {
    e.respondWith((async function() {
      try {
        var form = await e.request.formData();
        var arq = form.get('imagem');
        if (arq && arq.size) {
          var c = await caches.open(CACHE_SHARE);
          await c.put('compartilhado', new Response(arq, { headers: { 'Content-Type': arq.type || 'image/png' } }));
        }
      } catch (err) {}
      return Response.redirect('./?share=1', 303);
    })());
    return;
  }

  if (e.request.method !== 'GET') return;

  // Leitor de prints (Tesseract.js e dicionário de português): guarda na 1ª vez e usa sem internet
  if (/(^|\.)jsdelivr\.net$|tessdata\.projectnaptha\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(CACHE_OCR).then(function(c) {
      return c.match(e.request).then(function(r) {
        return r || fetch(e.request).then(function(resp) { if (resp.ok || resp.type === 'opaque') c.put(e.request, resp.clone()); return resp; });
      });
    }));
    return;
  }

  // Só os arquivos do próprio app passam por aqui (a planilha é outro endereço).
  // Rede primeiro (para pegar versão nova); sem internet, usa a cópia guardada.
  if (url.origin !== self.location.origin) return;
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
