// Deixa o app abrir sem internet. Guarda os arquivos do app e as bibliotecas
// (Excel, PDF, fontes). NUNCA guarda os dados do Supabase: esses vêm sempre do banco.
const VERSAO = 'posto66-v24';
// logo, ícone e fontes saíram de dentro do index.html para estes arquivos (img/ e fontes/)
const ESTATICOS = ['./img/logo.png', './img/favicon.png',
  './fontes/ibm-plex-sans-400.woff2', './fontes/ibm-plex-sans-500.woff2', './fontes/ibm-plex-sans-600.woff2', './fontes/ibm-plex-sans-700.woff2',
  './fontes/plex-pdf-normal.ttf', './fontes/plex-pdf-bold.ttf', './modelos/orcamento.xlsx', './modelos/orcamento-auriverde.xlsx'];
// o CSS e o JS do app saíram de dentro do index.html (versões compactadas, geradas pelo npm run build)
const ARQUIVOS = ['./', './index.html', './css/app.min.css', './js/app.min.js', './config.js', './lib/qrcode.min.js', './lib/jsQR.min.js', './lib/leaflet.js', './lib/leaflet.css', './supabase.js', './claude-supabase.js', './claude-local.js',
  './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'].concat(ESTATICOS);
const BIBLIOTECAS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && /\/(img|fontes)\//.test(url.pathname)) {
    // imagens e fontes quase nunca mudam: usa a guardada direto (abre mais rápido no 3G)
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req).then((resp) => { if (resp.ok) { const copia = resp.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); } return resp; }))
    );
  } else if (url.origin === self.location.origin) {
    // arquivos do app: tenta a versão nova; sem internet, usa a guardada
    e.respondWith(
      // o endereço com ?q= (adesivo) ou ?eq= é a mesma página: não guarda uma cópia para cada um
      fetch(req).then((r) => { if (r.ok && !(req.mode === 'navigate' && url.search)) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); } return r; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
    );
  } else if (BIBLIOTECAS.includes(url.hostname)) {
    // bibliotecas e fontes: usa a guardada; se não tiver, baixa e guarda
    e.respondWith(
      caches.match(req).then((r) => r || fetch(req).then((resp) => { const copia = resp.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); return resp; }))
    );
  }
  // qualquer outra coisa (Supabase, login): vai direto para a internet, sem guardar
});

// avisos no celular (Web Push): o servidor manda { titulo, texto, tela, tag }
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { texto: e.data ? e.data.text() : '' }; }
  const opcoes = { body: d.texto || '', icon: './icon-192.png', badge: './icon-192.png', lang: 'pt-BR', data: { tela: d.tela || '' } };
  if (d.tag) opcoes.tag = d.tag;
  e.waitUntil(self.registration.showNotification(d.titulo || 'Auriverde Posto 66', opcoes));
});
// toque no aviso: traz o app para frente (ou abre) na tela certa
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const tela = (e.notification.data && e.notification.data.tela) || '';
  const url = new URL('./' + (tela ? '?abrir=' + encodeURIComponent(tela) : ''), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((lista) => {
    const aberta = lista.find((c) => c.url.startsWith(self.registration.scope));
    if (aberta) { aberta.postMessage({ tipo: 'abrir', tela }); return aberta.focus(); }
    return self.clients.openWindow(url);
  }));
});
