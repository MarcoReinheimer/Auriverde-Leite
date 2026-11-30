/*
 * Auriverde Posto 66 · banco compartilhado (Supabase)
 * ------------------------------------------
 * O app foi escrito para rodar dentro do Claude, que fornece banco de dados,
 * identificação e downloads por meio de "window.claude". Este arquivo cria um
 * "window.claude" equivalente usando o Supabase:
 *   - user      → login com e-mail e senha (tela própria antes do app)
 *   - db        → tabela "docs" do Supabase, com atualização em tempo real
 *   - downloads → baixa o arquivo direto pelo navegador
 * As regras de quem pode ver e gravar o quê ficam no banco (arquivo supabase.sql).
 * Requer: config.js (endereço e chave) e supabase.js (biblioteca oficial).
 */
(function () {
  'use strict';

  const CFG = window.AURIVERDE_CONFIG || {};
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'auriverde-sessao' },
    realtime: { params: { eventsPerSecond: 20 } },
  });
  window.auriverdeSupabase = sb;

  // ================= utilidades =================
  const clonar = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
  const ehObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  function mesclar(alvo, fonte) {
    for (const k in fonte) {
      const v = fonte[k];
      if (ehObj(v) && ehObj(alvo[k])) mesclar(alvo[k], v);
      else alvo[k] = clonar(v);
    }
    return alvo;
  }
  const colecaoDe = (p) => p.split('/').slice(0, -1).join('/');
  const idDe = (p) => p.split('/').pop();
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // Traduz os erros do Supabase para os códigos que o app já entende:
  //  - sem internet / servidor fora → "unavailable" (o registro fica na fila e vai depois)
  //  - sem permissão / registro que não existe → "invalid_argument" (o app descarta e avisa)
  function traduzirErro(e) {
    const msg = String((e && (e.message || e.error_description)) || e || '');
    const code = e && e.code;
    let c = 'unavailable';
    if (code === '42501' || code === 'P0002' || code === '23505' || code === '22P02' || code === '23502' || /row-level security|permission denied/i.test(msg)) c = 'invalid_argument';
    // o pedido foi sem o login (ele venceu e o sinal não deixou renovar): não é recusa, fica na fila até renovar
    if (/permission denied for|jwt/i.test(msg) || /^PGRST30/.test(code || '')) c = 'unavailable';
    if (code === '54000' || /payload too large|request entity too large|413/i.test(msg)) c = 'quota_exceeded';
    const err = new Error(msg || c);
    err.code = c;
    err.original = e;
    return err;
  }
  async function exec(promessa) {
    let r;
    try { r = await promessa; } catch (e) { throw traduzirErro(e); }
    if (r && r.error) throw traduzirErro(r.error);
    return r ? r.data : null;
  }

  // Tela do setor (./?tv): um monitor ligado semanas seguidas, sem ninguém mexer
  const MODO_TV = /[?&]tv(=|&|$)/.test(location.search);
  // nela, uma busca presa na internet não pode segurar as próximas
  const comPrazoTv = (p) => (!MODO_TV ? p : Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('demorou demais')), 30000))]));

  // Adesivo de revisão (./?q=AV0037). Sem login mostra só o número e o pedido de manutenção pelo WhatsApp: nada do sistema.
  const ETQ = (() => {
    const m = /[?&]q=AV-?(\d{1,6})(?=&|$)/i.exec(location.search);
    return m && Number(m[1]) > 0 && !MODO_TV ? 'AV-' + String(Number(m[1])).padStart(4, '0') : '';
  })();
  // os mesmos números de antes da primeira mudança em Administração → Etiquetas
  const ETQ_CONTATOS = [{ nome: 'Marco', fone: '49999426835' }, { nome: 'Neudir', fone: '49991870269' }];
  let etqEntrar = false;   // tocou em "Sou técnico: entrar"

  // ================= login =================
  let sessao = null;
  let resolverSessao;
  const sessaoPronta = new Promise((res) => { resolverSessao = res; });
  let emRecuperacao = /type=recovery/.test(location.hash);

  function aoTerSessao(s) {
    fecharPaginaEtiqueta();
    if (sessao) { sessao = s; return; }
    sessao = s;
    // fora do aviso do login: chamadas ao Supabase dentro dele podem travar
    // a Tela do setor não grava nada, nem o nome do perfil (a espera dá tempo de o usuário da tela ser levado para o ./?tv)
    if (!MODO_TV) setTimeout(() => guardarPerfil(s), 5000);
    esconderLogin();
    resolverSessao(s);
  }
  // Sem internet, o Supabase pode não conseguir renovar o login. Nesse caso usamos
  // o login guardado no aparelho para abrir o app; o que for lançado vai para a fila.
  function sessaoGuardada() {
    try {
      const bruto = JSON.parse(localStorage.getItem('auriverde-sessao') || 'null');
      const s = bruto && (bruto.currentSession || bruto);
      return s && s.user && s.user.id ? s : null;
    } catch (e) { return null; }
  }
  async function guardarPerfil(s) {
    try {
      const u = s.user;
      const nome = (u.user_metadata && u.user_metadata.nome) || (u.email || '').split('@')[0];
      await sb.from('perfis').upsert({ id: u.id, nome, email: u.email }, { onConflict: 'id' });
    } catch (e) {}
  }

  sb.auth.onAuthStateChange((evento, s) => {
    if (evento === 'PASSWORD_RECOVERY') { emRecuperacao = true; mostrarLogin('nova-senha'); return; }
    if (evento === 'SIGNED_OUT') { location.reload(); return; }
    if (s && !sessao && !emRecuperacao) aoTerSessao(s);
    if (s && sessao) sessao = s;
  });

  async function iniciarLogin() {
    let s = null;
    try { const { data } = await sb.auth.getSession(); s = data && data.session; } catch (e) {}
    if (emRecuperacao) { mostrarLogin('nova-senha'); return; }
    // na Tela do setor vale também com o Wi-Fi ligado e a internet caída: se o login tivesse acabado de verdade, não estaria mais guardado
    if (!s && (!navigator.onLine || MODO_TV)) s = sessaoGuardada();
    if (s) aoTerSessao(s);
    else mostrarLogin('entrar');
  }

  // ---------- tela de login ----------
  // usa as cores e medidas do app (tokens do index.html), então segue o modo claro/escuro escolhido;
  // o valor depois da vírgula em cada var() só vale se o estilo do app não tiver carregado
  const CSS = `
  #av-login{position:fixed;inset:0;z-index:99999;overflow-y:auto;padding-bottom:32px;background:var(--bg,#F3F5F2);color:var(--ink,#16221B);font-family:var(--fonte,'IBM Plex Sans',system-ui,-apple-system,sans-serif)}
  #av-login[hidden]{display:none}
  #av-login .av-topo{display:flex;align-items:center;padding:calc(env(safe-area-inset-top,0px) + 10px) 16px 10px;background:var(--brand,#0B6B3A)}
  #av-login .av-logo{display:inline-flex;align-items:center;padding:4px 7px;border-radius:8px;background:#fff}
  #av-login .av-logo img{display:block;height:20px}
  #av-login .av-box{box-sizing:border-box;width:100%;max-width:400px;margin:0 auto;padding:24px 16px 0}
  #av-login h1{font-size:22px;font-weight:700;line-height:1.2;margin:0 0 4px}
  #av-login .av-sub{color:var(--ink-soft,#5A6A60);font-size:14px;margin:0 0 18px}
  #av-login .av-card{background:var(--surface,#fff);border:1px solid var(--line,#E1E7E2);border-radius:var(--raio,12px);padding:18px var(--pad,14px)}
  #av-login h2{font-size:17px;font-weight:600;margin:0 0 14px}
  #av-login label{display:block;font-size:13px;font-weight:600;color:var(--ink-soft,#5A6A60);margin:0 0 6px}
  #av-login input{box-sizing:border-box;width:100%;min-height:50px;margin-bottom:14px;padding:12px 14px;border:1.5px solid var(--line,#E1E7E2);border-radius:12px;background:var(--bg,#F3F5F2);color:var(--ink,#16221B);font:inherit;font-size:16px}
  #av-login input:focus{outline:none;border-color:var(--accent,#007A3D)}
  #av-login .av-btn{width:100%;min-height:50px;padding:12px;border:none;border-radius:12px;background:var(--accent,#007A3D);color:var(--accent-ink,#fff);font:inherit;font-size:16px;font-weight:600;cursor:pointer}
  #av-login .av-btn[disabled]{opacity:.6}
  #av-login .av-links{display:flex;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap}
  #av-login .av-link{min-height:40px;padding:8px 0;border:none;background:none;color:var(--accent-txt,#007A3D);font:inherit;font-size:14px;font-weight:600;cursor:pointer}
  #av-login .av-msg{font-size:14px;line-height:1.45;border-radius:10px;padding:10px 12px;margin-bottom:14px}
  #av-login .av-msg.erro{background:color-mix(in srgb,var(--tax,#B5412B) 12%,var(--surface,#fff));color:var(--tax,#B5412B)}
  #av-login .av-msg.ok{background:var(--accent-suave,#E3F1E9);color:var(--accent-txt,#007A3D)}
  #av-login .av-rodape{text-align:center;color:var(--ink-soft,#5A6A60);font-size:12.5px;margin-top:16px}
  #av-sair{position:fixed;right:14px;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);z-index:60;padding:9px 14px;border:1px solid var(--line,#E1E7E2);border-radius:999px;background:var(--surface,#fff);color:var(--ink-soft,#5A6A60);font:600 13px var(--fonte,'IBM Plex Sans',system-ui,sans-serif);cursor:pointer}
  body:not([data-view="entrada"]) #av-sair{display:none}
  #av-login.av-tv{display:flex;padding:0;background:#0B120E;color:#EEF4F0}
  #av-login.av-tv[hidden]{display:none}
  #av-login.av-tv .av-topo,#av-login.av-tv .av-box{display:none}
  #av-login .av-desc{display:none}
  #av-login .av-etq{display:none}
  #av-login.av-etq-on{padding:0}
  #av-login.av-etq-on .av-topo,#av-login.av-etq-on .av-box{display:none}
  #av-login.av-etq-on .av-etq{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;width:100%;max-width:440px;min-height:100%;margin:0 auto;padding:calc(env(safe-area-inset-top,0px) + 24px) 20px 24px;text-align:center}
  #av-login .av-etq img{width:220px;max-width:70%;padding:10px 14px;border-radius:12px;background:#fff}
  #av-login .av-etq-num{font-size:26px;font-weight:700;line-height:1.2}
  #av-login .av-etq-btn{box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:100%;min-height:68px;padding:14px 16px;border:none;border-radius:16px;background:#007A3D;color:#fff;font:inherit;font-size:20px;font-weight:700;line-height:1.25;text-decoration:none;cursor:pointer}
  #av-login .av-etq-op{display:flex;flex-direction:column;gap:12px;width:100%}
  #av-login .av-etq-op[hidden]{display:none}
  #av-login .av-etq-op .av-etq-btn{min-height:58px;background:var(--surface,#fff);color:var(--accent-txt,#007A3D);border:2px solid #007A3D}
  html.etq-publica body>*:not(#av-login){display:none!important}
  html.modo-tv #av-login [data-ir="criar"]{display:none}
  #av-login.av-tv .av-desc{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.5vh;padding:4vw;text-align:center}
  #av-login .av-desc-tit{font-size:6vw;font-weight:700;line-height:1.1}
  #av-login .av-desc-sub{font-size:3vw;color:#A5B5AB}
  #av-login .av-desc-btn{margin-top:2vh;padding:.5em 1.6em;border:none;border-radius:14px;background:#007A3D;color:#fff;font:inherit;font-size:max(20px,2.6vw);font-weight:700;cursor:pointer}
  `;
  let caixa = null;
  function montar() {
    if (caixa) return caixa;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    caixa = document.createElement('div');
    caixa.id = 'av-login';
    caixa.hidden = true;
    caixa.innerHTML =
      '<div class="av-topo"><span class="av-logo"><img alt="Auriverde Posto 66" src="img/logo.png"></span></div>' +
      '<div class="av-box">' +
      '<h1>Boas-vindas ao Auriverde Posto 66</h1><p class="av-sub">Manutenção e vendas: leite, aves e suínos</p>' +
      '<div class="av-card" id="av-card"></div>' +
      '<div class="av-rodape">Seus dados ficam protegidos: cada pessoa só vê o que tem permissão.</div>' +
      '</div>';
    document.body.appendChild(caixa);
    const sair = document.createElement('button');
    sair.id = 'av-sair';
    sair.type = 'button';
    sair.textContent = 'Sair da conta';
    sair.addEventListener('click', async () => { try { await sb.auth.signOut(); } catch (e) {} location.reload(); });
    document.body.appendChild(sair);
    return caixa;
  }
  function esconderLogin() { if (caixa) caixa.hidden = true; }

  const TELAS = {
    'entrar': () => `
      <h2>Entrar</h2><div id="av-m"></div>
      <label for="av-email">E-mail</label><input id="av-email" type="email" autocomplete="email" inputmode="email">
      <label for="av-senha">Senha</label><input id="av-senha" type="password" autocomplete="current-password">
      <button class="av-btn" id="av-ok" type="button">Entrar</button>
      <div class="av-links"><button class="av-link" data-ir="criar" type="button">Criar conta</button><button class="av-link" data-ir="esqueci" type="button">Esqueci a senha</button></div>`,
    'criar': () => `
      <h2>Criar conta</h2><div id="av-m"></div>
      <label for="av-nome">Seu nome</label><input id="av-nome" type="text" autocomplete="name">
      <label for="av-email">E-mail</label><input id="av-email" type="email" autocomplete="email" inputmode="email">
      <label for="av-senha">Senha (mínimo 6 caracteres)</label><input id="av-senha" type="password" autocomplete="new-password">
      <button class="av-btn" id="av-ok" type="button">Criar conta</button>
      <div class="av-links"><button class="av-link" data-ir="entrar" type="button">Já tenho conta</button></div>`,
    'esqueci': () => `
      <h2>Esqueci a senha</h2><div id="av-m"></div>
      <label for="av-email">E-mail da sua conta</label><input id="av-email" type="email" autocomplete="email" inputmode="email">
      <button class="av-btn" id="av-ok" type="button">Enviar link para trocar a senha</button>
      <div class="av-links"><button class="av-link" data-ir="entrar" type="button">Voltar</button></div>`,
    'nova-senha': () => `
      <h2>Nova senha</h2><div id="av-m"></div>
      <label for="av-senha">Digite a nova senha</label><input id="av-senha" type="password" autocomplete="new-password">
      <button class="av-btn" id="av-ok" type="button">Salvar nova senha</button>`,
  };
  function msg(texto, tipo) {
    const m = document.getElementById('av-m');
    if (!m) return;
    m.innerHTML = texto ? '<div class="av-msg ' + (tipo || 'erro') + '"></div>' : '';
    if (texto) m.firstChild.textContent = texto;
  }
  const val = (id) => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
  function mensagemAmigavel(e) {
    const t = String((e && e.message) || e || '');
    if (/Invalid login credentials/i.test(t)) return 'E-mail ou senha incorretos.';
    if (/Email not confirmed/i.test(t)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
    if (/User already registered/i.test(t)) return 'Já existe uma conta com esse e-mail. Toque em "Já tenho conta".';
    if (/Password should be at least/i.test(t)) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (/rate limit|too many/i.test(t)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    if (/Failed to fetch|NetworkError|network/i.test(t)) return 'Sem conexão com a internet. Confira o sinal e tente de novo.';
    if (/valid email|invalid format/i.test(t)) return 'Digite um e-mail válido.';
    return 'Não deu certo: ' + t;
  }
  async function acao(tela) {
    const btn = document.getElementById('av-ok');
    btn.disabled = true;
    msg('');
    try {
      if (tela === 'entrar') {
        const email = val('av-email'), senha = val('av-senha');
        if (!email || !senha) { msg('Preencha e-mail e senha.'); return; }
        const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
        if (data.session) aoTerSessao(data.session);
      } else if (tela === 'criar') {
        const nome = val('av-nome'), email = val('av-email'), senha = val('av-senha');
        if (!nome || !email || !senha) { msg('Preencha nome, e-mail e senha.'); return; }
        const { data, error } = await sb.auth.signUp({ email, password: senha, options: { data: { nome }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (data.session) aoTerSessao(data.session);
        else { mostrarLogin('entrar'); msg('Conta criada! Abra o e-mail que enviamos para confirmar e depois entre aqui.', 'ok'); }
      } else if (tela === 'esqueci') {
        const email = val('av-email');
        if (!email) { msg('Digite o seu e-mail.'); return; }
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
        if (error) throw error;
        msg('Pronto! Se esse e-mail tiver conta, chega um link para trocar a senha em alguns minutos.', 'ok');
      } else if (tela === 'nova-senha') {
        const senha = val('av-senha');
        if (senha.length < 6) { msg('A senha precisa ter pelo menos 6 caracteres.'); return; }
        const { error } = await sb.auth.updateUser({ password: senha });
        if (error) throw error;
        emRecuperacao = false;
        history.replaceState(null, '', location.pathname);
        const { data } = await sb.auth.getSession();
        if (data.session) aoTerSessao(data.session); else mostrarLogin('entrar');
      }
    } catch (e) {
      msg(mensagemAmigavel(e));
    } finally {
      const b = document.getElementById('av-ok');
      if (b) b.disabled = false;
    }
  }
  // Tela do setor sem login: aviso grande com o botão Entrar (o formulário volta a ser o aviso depois de 3 minutos parado)
  let tvForm = false, tvVolta = null;
  function mostrarDesconectada() {
    montar();
    caixa.hidden = false;
    caixa.classList.add('av-tv');
    if (caixa.querySelector('.av-desc')) return;
    const d = document.createElement('div');
    d.className = 'av-desc';
    const el = (tag, cls, txt) => { const e = document.createElement(tag); e.className = cls; e.textContent = txt; d.appendChild(e); return e; };
    el('div', 'av-desc-tit', 'Tela desconectada');
    el('div', 'av-desc-sub', 'Entre de novo com o usuário da tela');
    const b = el('button', 'av-desc-btn', 'Entrar');
    b.type = 'button';
    b.addEventListener('click', () => { tvForm = true; esperarForm(); mostrarLogin('entrar'); });
    caixa.appendChild(d);
    caixa.addEventListener('input', esperarForm);
  }
  function esperarForm() {
    clearTimeout(tvVolta);
    if (MODO_TV && tvForm) tvVolta = setTimeout(() => { tvForm = false; if (!sessao) mostrarLogin('entrar'); }, 180000);
  }
  // ---------- página do adesivo, sem login ----------
  function fecharPaginaEtiqueta() {
    document.documentElement.classList.remove('etq-publica');
    if (caixa) { caixa.classList.remove('av-etq-on'); const p = caixa.querySelector('.av-etq'); if (p) p.remove(); }
  }
  async function contatosEtiqueta() {
    try {
      const { data, error } = await sb.rpc('etiqueta_contatos');
      const l = !error && Array.isArray(data) ? data.filter((c) => c && /^\d{10,11}$/.test(String(c.fone))) : [];
      if (l.length) return l;
    } catch (e) {}
    return null;
  }
  function mostrarPaginaEtiqueta() {
    montar();
    document.documentElement.classList.add('etq-publica');
    caixa.hidden = false;
    caixa.classList.remove('av-tv');
    caixa.classList.add('av-etq-on');
    if (caixa.querySelector('.av-etq')) return;
    const pag = document.createElement('div');
    pag.className = 'av-etq';
    const logo = document.createElement('img');
    logo.src = 'img/logo.png';
    logo.alt = 'Auriverde Posto 66';
    const num = document.createElement('div');
    num.className = 'av-etq-num';
    num.textContent = 'Etiqueta ' + ETQ;
    const area = document.createElement('div');
    area.className = 'av-etq-op';
    const entrar = document.createElement('button');
    entrar.type = 'button';
    entrar.className = 'av-link';
    entrar.textContent = 'Sou técnico: entrar';
    entrar.addEventListener('click', () => { etqEntrar = true; mostrarLogin('entrar'); });
    const link = (c) => 'https://wa.me/55' + c.fone + '?text=' + encodeURIComponent('Olá, preciso de manutenção. Etiqueta ' + ETQ + '.');
    const botao = (texto, c) => {
      const a = document.createElement('a');
      a.className = 'av-etq-btn';
      a.href = link(c);
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = texto;
      return a;
    };
    // com mais de um técnico, o botão grande pergunta com quem falar
    const pintar = (l) => {
      area.innerHTML = '';
      if (l.length === 1) { area.appendChild(botao('Pedir manutenção pelo WhatsApp', l[0])); return; }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'av-etq-btn';
      b.style.cssText = 'background:#007A3D;color:#fff;min-height:68px';
      b.textContent = 'Pedir manutenção pelo WhatsApp';
      const op = document.createElement('div');
      op.className = 'av-etq-op';
      op.hidden = true;
      l.forEach((c) => op.appendChild(botao('Falar com ' + (c.nome || 'o técnico'), c)));
      b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', () => { op.hidden = !op.hidden; b.setAttribute('aria-expanded', String(!op.hidden)); });
      area.append(b, op);
    };
    pintar(ETQ_CONTATOS);
    contatosEtiqueta().then((l) => { if (l && JSON.stringify(l.map((c) => [c.nome, c.fone])) !== JSON.stringify(ETQ_CONTATOS.map((c) => [c.nome, c.fone]))) pintar(l); });
    pag.append(logo, num, area, entrar);
    caixa.appendChild(pag);
  }
  function mostrarLogin(tela) {
    const pronto = () => {
      if (ETQ && tela === 'entrar' && !etqEntrar) { mostrarPaginaEtiqueta(); return; }
      fecharPaginaEtiqueta();
      if (MODO_TV && tela === 'entrar' && !tvForm) { mostrarDesconectada(); return; }
      montar();
      caixa.classList.remove('av-tv');
      caixa.hidden = false;
      const card = caixa.querySelector('#av-card');
      card.innerHTML = TELAS[tela]();
      card.querySelector('#av-ok').addEventListener('click', () => acao(tela));
      card.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') acao(tela); }));
      card.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => mostrarLogin(b.dataset.ir)));
    };
    if (document.body) pronto(); else document.addEventListener('DOMContentLoaded', pronto, { once: true });
  }
  // o botão "Sair da conta" também existe com sessão (aparece só na tela de entrada)
  sessaoPronta.then(() => { if (document.body) montar(); else document.addEventListener('DOMContentLoaded', montar, { once: true }); });

  // ================= banco =================
  // cache por coleção: colecao -> { docs: Map(path -> dados), carregado: bool }
  const cache = new Map();
  const assinaturas = new Set(); // { colecao, consulta, fn, fnErro } ou { caminhoDoc, fn, fnErro }
  function cacheDe(colecao) {
    if (!cache.has(colecao)) cache.set(colecao, { docs: new Map(), carregado: false });
    return cache.get(colecao);
  }
  function snapDoc(caminho, dados) {
    const existe = dados !== undefined;
    return { id: idDe(caminho), ref: refDoc(caminho), exists: existe, data: () => (existe ? clonar(dados) : undefined) };
  }
  function montarConsulta(colecao, q) {
    const c = cacheDe(colecao);
    let docs = [];
    c.docs.forEach((dados, caminho) => docs.push(snapDoc(caminho, dados)));
    (q.filtros || []).forEach(([campo, op, valor]) => {
      docs = docs.filter((d) => {
        const v = (d.data() || {})[campo];
        switch (op) {
          case '==': return v === valor;
          case '!=': return v !== valor;
          case '<': return v < valor;
          case '<=': return v <= valor;
          case '>': return v > valor;
          case '>=': return v >= valor;
          case 'in': return Array.isArray(valor) && valor.includes(v);
          case 'array-contains': return Array.isArray(v) && v.includes(valor);
          default: return true;
        }
      });
    });
    (q.ordens || []).slice().reverse().forEach(([campo, dir]) => {
      docs.sort((a, b) => {
        const x = (a.data() || {})[campo], y = (b.data() || {})[campo];
        if (x === y) return 0;
        if (x === undefined || x === null) return 1;
        if (y === undefined || y === null) return -1;
        return (x > y ? 1 : -1) * (dir === 'desc' ? -1 : 1);
      });
    });
    if (q.limite) docs = docs.slice(0, q.limite);
    return { docs, size: docs.length, empty: docs.length === 0, metadata: { fromCache: false, hasPendingWrites: false }, forEach: (f) => docs.forEach(f) };
  }
  function avisar(colecao) {
    assinaturas.forEach((s) => {
      if (s.colecao === colecao && cacheDe(colecao).carregado) {
        try { s.fn(montarConsulta(colecao, s.consulta)); } catch (e) { console.error(e); }
      }
      if (s.caminhoDoc && colecaoDe(s.caminhoDoc) === colecao) {
        try { s.fn(snapDoc(s.caminhoDoc, cacheDe(colecao).docs.get(s.caminhoDoc))); } catch (e) { console.error(e); }
      }
    });
  }
  const carregando = new Map();
  // o que mudou enquanto a lista vinha do banco (gravado aqui ou por outra pessoa) vale por cima da lista
  function anotarMexida(colecao, caminho, dados) {
    if (!carregando.has(colecao) && !carregando.has(colecao + '|janela')) return;
    const c = cacheDe(colecao);
    (c.mexidos = c.mexidos || new Map()).set(caminho, dados);
  }
  function trocarCache(colecao, docs) {
    const c = cacheDe(colecao);
    (c.mexidos || new Map()).forEach((dados, caminho) => { if (dados === undefined) docs.delete(caminho); else docs.set(caminho, dados); });
    c.docs = docs;
    c.carregado = true;
    avisar(colecao);
  }
  function carregarColecao(colecao) {
    if (carregando.has(colecao)) return carregando.get(colecao);
    const p = (async () => {
      const pagina = 500;
      const todos = new Map();
      for (let de = 0; ; de += pagina) {
        const linhas = await exec(comPrazoTv(sb.from('docs').select('path,dados').eq('colecao', colecao).order('path').range(de, de + pagina - 1)));
        (linhas || []).forEach((l) => todos.set(l.path, l.dados));
        if (!linhas || linhas.length < pagina) break;
      }
      trocarCache(colecao, todos);
    })().finally(() => { carregando.delete(colecao); cacheDe(colecao).mexidos = null; });
    carregando.set(colecao, p);
    return p;
  }
  // Janela das OS: só as abertas e as de uma data para cá (o resto vem quando alguém precisa, por antigas())
  const ABERTAS = '(aberta,agendada,andamento)';
  async function lerPaginas(montar) {
    const pagina = 500, out = [];
    for (let de = 0; ; de += pagina) {
      const linhas = await exec(comPrazoTv(montar(sb.from('docs').select('path,dados')).order('path').range(de, de + pagina - 1)));
      out.push(...(linhas || []));
      if (!linhas || linhas.length < pagina) return out;
    }
  }
  function carregarJanela(colecao, corte) {
    const chave = colecao + '|janela';
    if (carregando.has(chave)) return carregando.get(chave);
    const p = (async () => {
      const linhas = await lerPaginas((q) => q.eq('colecao', colecao).or('dados->>data.gte.' + corte + ',dados->>data.is.null,dados->>data.eq.,dados->>status.in.' + ABERTAS));
      cacheDe(colecao).janela = corte;
      trocarCache(colecao, new Map(linhas.map((l) => [l.path, l.dados])));
    })().finally(() => { carregando.delete(chave); cacheDe(colecao).mexidos = null; });
    carregando.set(chave, p);
    return p;
  }
  const recarregar = (colecao) => (cacheDe(colecao).janela ? carregarJanela(colecao, cacheDe(colecao).janela) : carregarColecao(colecao));
  async function buscarDoc(caminho) {
    const linhas = await exec(sb.from('docs').select('path,dados').eq('path', caminho).limit(1));
    const dados = linhas && linhas[0] ? linhas[0].dados : undefined;
    const c = cacheDe(colecaoDe(caminho));
    if (dados === undefined) c.docs.delete(caminho); else c.docs.set(caminho, dados);
    anotarMexida(colecaoDe(caminho), caminho, dados);
    return dados;
  }
  function aplicarLocal(caminho, dados) {
    const colecao = colecaoDe(caminho);
    const c = cacheDe(colecao);
    if (dados === undefined) c.docs.delete(caminho); else c.docs.set(caminho, dados);
    anotarMexida(colecao, caminho, dados);
    avisar(colecao);
  }

  // ---------- tempo real ----------
  let canal = null;
  let caiu = false;
  function ligarTempoReal() {
    if (canal) return;
    canal = sb.channel('auriverde-docs')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, async (p) => {
        try {
          if (p.eventType === 'DELETE') {
            const caminho = p.old && p.old.path;
            if (caminho) aplicarLocal(caminho, undefined);
            return;
          }
          const linha = p.new || {};
          if (!linha.path) return;
          if (linha.dados === undefined || linha.dados === null) {
            // registro grande demais para vir pelo tempo real: busca direto
            const dados = await buscarDoc(linha.path);
            avisar(colecaoDe(linha.path));
            return void dados;
          }
          aplicarLocal(linha.path, linha.dados);
        } catch (e) {}
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          if (caiu) {
            caiu = false;
            // voltou a conexão: recarrega o que está na tela para não perder nada
            const vistas = new Set();
            assinaturas.forEach((s) => { const c = s.colecao || colecaoDe(s.caminhoDoc); if (!vistas.has(c)) { vistas.add(c); recarregar(c).catch(() => {}); } });
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          caiu = true;
        }
      });
  }

  function refDoc(caminho) {
    return {
      id: idDe(caminho),
      path: caminho,
      async get() { const dados = await buscarDoc(caminho); return snapDoc(caminho, dados); },
      async set(dados, opts) {
        let novo = clonar(dados || {});
        if (opts && opts.merge) {
          await exec(sb.from('docs').upsert({ path: caminho, dados: {} }, { onConflict: 'path', ignoreDuplicates: true }));
          await exec(sb.rpc('atualizar_doc', { p_path: caminho, p_campos: novo }));
          const atual = cacheDe(colecaoDe(caminho)).docs.get(caminho);
          novo = mesclar(clonar(atual || {}), novo);
        } else {
          await exec(sb.from('docs').upsert({ path: caminho, dados: novo }, { onConflict: 'path' }));
        }
        aplicarLocal(caminho, novo);
      },
      async update(campos) {
        await exec(sb.rpc('atualizar_doc', { p_path: caminho, p_campos: clonar(campos || {}) }));
        const atual = cacheDe(colecaoDe(caminho)).docs.get(caminho);
        if (atual !== undefined) aplicarLocal(caminho, mesclar(clonar(atual), campos || {}));
        else { await buscarDoc(caminho).catch(() => {}); avisar(colecaoDe(caminho)); }
      },
      async delete() {
        await exec(sb.from('docs').delete().eq('path', caminho));
        aplicarLocal(caminho, undefined);
      },
      collection(sub) { return refColecao(caminho + '/' + sub); },
      onSnapshot(fn, fnErro) {
        ligarTempoReal();
        const s = { caminhoDoc: caminho, fn, fnErro };
        assinaturas.add(s);
        buscarDoc(caminho).then((d) => { if (assinaturas.has(s)) fn(snapDoc(caminho, d)); })
          .catch((e) => { assinaturas.delete(s); if (fnErro) fnErro(e); });
        return () => assinaturas.delete(s);
      },
    };
  }
  function refColecao(colecao, consulta) {
    const q = consulta || { filtros: [], ordens: [], limite: 0 };
    return {
      id: idDe(colecao),
      path: colecao,
      doc(id) { return refDoc(colecao + '/' + (id || novoId())); },
      async add(dados) { const r = refDoc(colecao + '/' + novoId()); await r.set(dados); return r; },
      where(campo, op, valor) { return refColecao(colecao, { ...q, filtros: q.filtros.concat([[campo, op, valor]]) }); },
      orderBy(campo, dir) { return refColecao(colecao, { ...q, ordens: q.ordens.concat([[campo, dir || 'asc']]) }); },
      limit(n) { return refColecao(colecao, { ...q, limite: n }); },
      // só as abertas e as de "data" para cá
      desde(data) { return refColecao(colecao, { ...q, desde: data }); },
      // o que ficou de fora do desde(): direto do banco, sem guardar na memória
      async antigas(data, f = {}) {
        const linhas = await lerPaginas((c) => {
          let r = c.eq('colecao', colecao).lt('dados->>data', data).neq('dados->>data', '').or('dados->>status.is.null,dados->>status.not.in.' + ABERTAS);
          if (f.de) r = r.gte('dados->>data', f.de);
          if (f.pid) r = r.eq('dados->>produtorId', f.pid);
          return r;
        });
        return linhas.map((l) => ({ ...l.dados, id: idDe(l.path) }));
      },
      async get() { await carregarColecao(colecao); return montarConsulta(colecao, q); },
      onSnapshot(fn, fnErro) {
        ligarTempoReal();
        const s = { colecao, consulta: q, fn, fnErro };
        assinaturas.add(s);
        const c = cacheDe(colecao);
        if (c.carregado) setTimeout(() => { if (assinaturas.has(s)) fn(montarConsulta(colecao, q)); }, 0);
        (q.desde ? carregarJanela(colecao, q.desde) : carregarColecao(colecao)).catch((e) => { if (assinaturas.has(s)) { assinaturas.delete(s); if (fnErro) fnErro(e); } });
        return () => assinaturas.delete(s);
      },
    };
  }
  const db = Object.freeze({
    doc: (caminho) => refDoc(caminho),
    collection: (colecao) => refColecao(colecao),
    async acquire() { return { release() {} }; },
  });

  // ================= fotos (Supabase Storage, bucket privado "fotos") =================
  // enviar → true (subiu) ou false (o Storage recusou: sem o bucket, sem permissão, arquivo grande…);
  // baixar → Blob ou null (não existe). Sem internet, os dois dão erro "unavailable" e o app tenta de novo depois.
  const BUCKET = 'fotos';
  function recusadoNoStorage(e) {
    const n = Number(e && e.statusCode) || Number(e && e.status) || 0;
    if (/"?exp"? claim|jwt|invalid token/i.test(String(e && e.message))) return false;   // login vencido: renova e tenta de novo
    return n >= 400 && n < 500 && n !== 401 && n !== 408 && n !== 429;
  }
  async function noStorage(promessa) {
    let r;
    try { r = await promessa; } catch (e) { throw traduzirErro({ message: 'unavailable' }); }
    if (!r.error) return { ok: true, data: r.data };
    let erro = r.error;
    // o download devolve o motivo dentro da resposta
    if (erro.originalError && erro.originalError.json) { try { const j = await erro.originalError.json(); erro = { message: j.message || erro.message, statusCode: j.statusCode, status: erro.originalError.status }; } catch (e) {} }
    if (recusadoNoStorage(erro)) return { ok: false, erro };
    throw traduzirErro({ message: 'unavailable' });
  }
  window.auriverdeFotos = Object.freeze({
    async enviar(caminho, blob) { return (await noStorage(sb.storage.from(BUCKET).upload(caminho, blob, { contentType: blob.type || 'image/jpeg', upsert: true, cacheControl: '31536000' }))).ok; },
    async baixar(caminho) { const r = await noStorage(sb.storage.from(BUCKET).download(caminho)); return r.ok ? r.data : null; },
    async apagar(caminho) { return (await noStorage(sb.storage.from(BUCKET).remove([caminho]))).ok; },
    // os caminhos de todas as fotos do banco (sem baixar as fotos), para "Mover fotos para o Storage"
    async caminhos() {
      const todos = [];
      for (let de = 0; ; de += 1000) {
        const l = await exec(sb.from('docs').select('path').like('path', 'produtores/%/fotos/%').order('path').range(de, de + 999));
        (l || []).forEach((x) => todos.push(x.path));
        if (!l || l.length < 1000) return todos;
      }
    },
  });

  // ================= usuário =================
  const perfisCache = new Map();
  let donoCache = null;
  function nomeDaSessao() {
    const u = sessao && sessao.user;
    return (u && ((u.user_metadata && u.user_metadata.nome) || (u.email || '').split('@')[0])) || '';
  }
  const user = Object.freeze({
    async me() { const u = sessao.user; return { id: u.id, name: nomeDaSessao(), guest: false }; },
    async id() { return sessao.user.id; },
    async isOwner() {
      if (donoCache !== null) return donoCache;
      try { donoCache = !!(await exec(sb.rpc('eh_dono'))); } catch (e) { return false; }
      return donoCache;
    },
    async canEdit() {
      try { return !!(await exec(sb.rpc('eh_admin'))); } catch (e) { return false; }
    },
    async can(nome) {
      if (nome === 'data.write') { try { return !!(await exec(sb.rpc('eh_ativo'))); } catch (e) { return null; } }
      return null;
    },
    async profiles(ids) {
      const out = {};
      const faltam = (ids || []).filter((id) => UUID.test(String(id)) && !perfisCache.has(id));
      if (faltam.length) {
        try {
          const linhas = await exec(sb.from('perfis').select('id,nome').in('id', faltam));
          (linhas || []).forEach((l) => perfisCache.set(l.id, l.nome || ''));
        } catch (e) {}
      }
      (ids || []).forEach((id) => {
        let nome = perfisCache.get(id) || '';
        if (sessao && id === sessao.user.id && !nome) nome = nomeDaSessao();
        out[id] = { id, name: nome };
      });
      return out;
    },
    async search(texto) {
      try {
        let q = sb.from('perfis').select('id,nome').order('nome').limit(20);
        if (texto) q = q.ilike('nome', '%' + String(texto).replace(/[%_]/g, '') + '%');
        const linhas = await exec(q);
        return (linhas || []).map((l) => { perfisCache.set(l.id, l.nome || ''); return { id: l.id, name: l.nome || '' }; });
      } catch (e) { return []; }
    },
  });

  // ================= downloads =================
  const downloads = Object.freeze({
    async save({ filename, data }) {
      if (!filename || data == null) { const e = new Error('bad_request'); e.code = 'bad_request'; throw e; }
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return { status: 'saved' };
    },
  });
  const permissions = Object.freeze({ async state(n) { return n ? 'granted' : {}; }, async request() { return {}; } });

  // ================= window.claude =================
  const capacidades = { db, user, downloads, permissions };
  window.claude = Object.freeze({
    async use(nome) {
      if (nome === 'db' || nome === 'user') await sessaoPronta;
      return capacidades[nome] || null;
    },
  });

  iniciarLogin();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();
