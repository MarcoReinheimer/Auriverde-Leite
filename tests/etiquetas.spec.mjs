import { test, expect, entrarDemo, escolherProdutor, jsPDF } from './ajuda.mjs';

async function assinar(app) {
  const cv = app.locator('#os-assin-canvas');
  await cv.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await app.waitForTimeout(500);
  const b = await cv.boundingBox();
  await app.mouse.move(b.x + 20, b.y + 20); await app.mouse.down(); await app.mouse.move(b.x + 90, b.y + 50, { steps: 5 }); await app.mouse.up();
}
const ler = (app, id) => app.evaluate(id => listaAtual('etiquetas').find(e => e.id === id) || null, id);
// um equipamento de ordenha e um produtor que tem
const ordenha = app => app.evaluate(async () => {
  for (const p of produtores) { const e = (await lerColecao('produtores/' + p.id + '/equipamentos')).find(e => !e.arquivado && e.situacao !== 'desativado' && categoriaDoEquip(e) === 'ordenha'); if (e) return { pid: p.id, eid: e.id, nome: p.nome }; }
});

test('etiqueta nova é ligada ao equipamento', async ({ app }) => {
  await entrarDemo(app);
  const o = await ordenha(app);
  await app.goto('/?q=AV0037');
  await app.locator('[data-como=admin]').waitFor();
  await expect(app.locator('#modal-etiqueta')).toBeHidden();
  await app.locator('[data-como=admin]').click();
  await expect(app.locator('#etq-titulo')).toHaveText('Etiqueta nova AV-0037: de qual produtor e equipamento?', { timeout: 15000 });
  expect(app.url()).not.toContain('q=');
  await expect(app.locator('#etq-ligar')).toBeDisabled();
  await escolherProdutor(app, '#etq-busca', '#etq-lista', o.nome);
  await app.locator('.etq-eq').first().waitFor();
  await app.evaluate(async o => { const l = (await lerColecao('produtores/' + o.pid + '/equipamentos')).filter(e => !e.arquivado && e.situacao !== 'desativado'); document.querySelectorAll('.etq-eq')[l.findIndex(e => e.id === o.eid)].click(); }, o);
  await app.locator('#etq-ligar').click();
  await expect(app.locator('#modal-equip-ver')).toBeVisible({ timeout: 15000 });
  await expect(app.locator('#eqv-dados')).toContainText('AV-0037');
  const { id, ligadaEm, ...e } = await ler(app, 'AV-0037');
  expect(Math.abs(Date.now() - ligadaEm)).toBeLessThan(120000);
  expect(e).toEqual({ produtorId: o.pid, equipamentoId: o.eid, ligadaPor: await app.evaluate(() => viewerId) });
  // a mesma etiqueta não vai para outro equipamento, e o equipamento não ganha outra etiqueta
  await app.evaluate(() => { $('modal-equip-ver').hidden = true; abrirLigarEtiqueta('AV-0038'); });
  await escolherProdutor(app, '#etq-busca', '#etq-lista', o.nome);
  await app.locator('.etq-eq', { hasText: 'AV-0037' }).click();
  await app.locator('#etq-ligar').click();
  await expect(app.locator('#dialogo-msg')).toContainText('já tem a etiqueta AV-0037');
  await app.locator('#dialogo-ok').click();
  expect(await ler(app, 'AV-0038')).toBeNull();
  await app.locator('#etq-cancelar').click();
  // só o banco da demonstração
  expect(await app.evaluate(async () => [(await dbBruto.collection('etiquetas').get()).size, (await dbBruto.collection('demo_etiquetas').get()).size])).toEqual([0, 1]);
});

test('etiqueta nova com equipamento novo', async ({ app }) => {
  await entrarDemo(app);
  const o = await ordenha(app);
  await app.evaluate(() => abrirEtiqueta('AV-0050'));
  await escolherProdutor(app, '#etq-busca', '#etq-lista', o.nome);
  await app.locator('#etq-novo-equip').click();
  await expect(app.locator('#modal-equip')).toBeVisible();
  await app.locator('#eq-marca').fill('Marca Nova');
  await app.locator('#eq-salvar').click();
  await expect(app.locator('.etq-eq.on')).toContainText('Marca Nova');
  await app.locator('#etq-ligar').click();
  await expect(app.locator('#modal-equip-ver')).toBeVisible({ timeout: 15000 });
  await expect(app.locator('#eqv-dados')).toContainText('AV-0050');
  await expect(app.locator('#eqv-dados')).toContainText('Marca Nova');
});

test('etiqueta ligada abre o equipamento, com a revisão igual ao adesivo', async ({ app }) => {
  await entrarDemo(app);
  const o = await ordenha(app);
  await app.evaluate(o => gravar('set', 'etiquetas/AV-0012', { produtorId: o.pid, equipamentoId: o.eid, ligadaPor: 'x', ligadaEm: 1 }), o);
  await app.goto('/?q=av0012');
  await app.locator('[data-como=admin]').click();
  await expect(app.locator('#modal-equip-ver')).toBeVisible({ timeout: 15000 });
  expect(await app.evaluate(() => eqVerId)).toBe(o.eid);
  await expect(app.locator('#eqv-dados')).toContainText('AV-0012');
  await expect(app.locator('#eqv-nova-os')).toBeVisible();
  await expect(app.locator('#eqv-trocar')).toBeVisible();
  await app.locator('#eqv-registrar').click();
  await expect(app.locator('#modal-visita')).toBeVisible();
  expect(await app.evaluate(() => [osStatus, osTipo, novaVisitaCategoria, osEquipSel])).toEqual(['andamento', 'preventiva', 'ordenha', [o.eid]]);
  expect(await app.locator('#revisao-itens > .check-chip').allTextContents()).toEqual(['Teteiras', 'Troca dos reparos de pulsadores', 'Mangueira do leite', 'Mangueira do vácuo principal', 'Mangueira do vácuo dupla', 'Coletor',
    'Reguladora de vácuo', 'Óleo da bomba', 'Regulagem dos pulsadores', 'Regulagem da máquina', 'Limpeza geral', 'Funcionamento geral', 'Outros']);
  // os itens antigos continuam (revisões antigas abrem com eles marcados)
  expect(await app.evaluate(() => document.querySelectorAll('#revisao-itens .check-chip').length === REVISAO_ITENS.length)).toBe(true);
  expect(await app.evaluate(() => { const antes = readRevisaoItens(); renderRevisaoItens({ correias: true }); const r = [readRevisaoItens().correias, document.querySelector('.check-mais').open]; renderRevisaoItens(antes); return r; })).toEqual([true, true]);
  await app.locator('#revisao-itens > .check-chip', { hasText: 'Teteiras' }).click();
  await assinar(app);
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#modal-revisao-ok')).toBeVisible();
  const d = await app.evaluate(() => [fmtDate(todayISO()), fmtDate(addMonthsISO(todayISO(), 6))]);
  await expect(app.locator('#rv-data')).toHaveText(d[0]);
  await expect(app.locator('#rv-prox')).toHaveText(d[1]);
  await app.locator('#rv-ok').click();
  await expect(app.locator('#modal-retorno')).toBeVisible();   // e segue como antes
  await app.evaluate(() => { document.querySelectorAll('.modal-backdrop').forEach(m => { m.hidden = true; }); return abrirEtiqueta('AV-0012'); });
  await expect(app.locator('#eqv-revisao')).toContainText(d[1]);
  await expect(app.locator('#eqv-historico')).toContainText('Teteiras');
});

test('Ler QR do adesivo, e quem não é Administrador não troca', async ({ app }) => {
  await entrarDemo(app, { como: 'manutencao' });
  const o = await ordenha(app);
  await app.evaluate(o => gravar('set', 'etiquetas/AV-0020', { produtorId: o.pid, equipamentoId: o.eid, ligadaPor: 'x', ligadaEm: 1 }), o);
  expect(await app.evaluate(() => [lerLinkEtiqueta('https://exemplo.com/?q=AV0020'), lerLinkEtiqueta('./?q=AV-0020'), lerLinkEtiqueta('./?q=0020'), lerLinkEtiqueta('./?q=AV0'), lerLinkEtiqueta('texto'), lerLinkEtiqueta('./?q=AV1234')])).toEqual(['AV-0020', 'AV-0020', null, null, null, 'AV-1234']);
  expect(await app.evaluate(() => qrLido(linkDaEtiqueta('AV-0020')))).toBe(true);
  await expect(app.locator('#modal-equip-ver')).toBeVisible({ timeout: 15000 });
  await expect(app.locator('#eqv-trocar')).toBeHidden();
  await app.evaluate(() => { $('modal-equip-ver').hidden = true; abrirOrdens(); });
  await expect(app.locator('#os-ler-qr')).toBeVisible();
});

test('trocar etiqueta e Administração', async ({ app }) => {
  await jsPDF(app);
  await entrarDemo(app);
  const o = await ordenha(app);
  await app.evaluate(o => { gravar('set', 'etiquetas/AV-0007', { produtorId: o.pid, equipamentoId: o.eid, ligadaPor: 'x', ligadaEm: 1 }); return abrirEtiqueta('AV-0007'); }, o);
  await app.locator('#eqv-trocar').click();
  await app.locator('#etqt-num').fill('7');
  await app.locator('#etqt-ok').click();
  await expect(app.locator('#dialogo-msg')).toContainText('já foi usada');
  await app.locator('#dialogo-ok').click();
  await app.locator('#etqt-num').fill('av0301');
  await app.locator('#etqt-ok').click();
  await expect(app.locator('#eqv-dados')).toContainText('AV-0301');
  expect((await ler(app, 'AV-0007')).trocadaPor).toBe('AV-0301');
  // a antiga continua levando ao equipamento
  await app.evaluate(() => { $('modal-equip-ver').hidden = true; return abrirEtiqueta('AV-0007'); });
  await expect(app.locator('#modal-equip-ver')).toBeVisible({ timeout: 15000 });
  await app.evaluate(() => { $('modal-equip-ver').hidden = true; abrirAdmin(); $('adm-sec-etiquetas').open = true; });
  await expect(app.locator('#adm-etq-n')).toHaveText('1');
  await expect(app.locator('.etq-linha')).toHaveCount(2);
  await expect(app.locator('.etq-linha').last()).toContainText(o.nome);
  await expect(app.locator('#adm-etq-livre')).toHaveText('AV-0302');
  await app.locator('#adm-etq-busca').fill('0301');
  await expect(app.locator('.etq-linha')).toHaveCount(1);
  // etiqueta avulsa: um número por vez, sem repetir
  await app.evaluate(() => { window.__arq = []; window.__txt = []; window.__img = 0; window.baixarArquivo = async n => { window.__arq.push(n); }; const f = registrarFontePdf; window.registrarFontePdf = d => { const x = f(d), t = x.text, i = x.addImage; x.text = function (s) { window.__txt.push([].concat(s).join(' ')); return t.apply(this, arguments); }; x.addImage = function () { window.__img++; return i.apply(this, arguments); }; return x; }; });
  await app.locator('#adm-etq-qtd').fill('2');
  await app.locator('#adm-etq-avulsa').click();
  await expect(app.locator('#adm-etq-livre')).toHaveText('AV-0304');
  expect(await app.evaluate(() => [window.__arq, window.__txt.filter(t => /^AV-/.test(t)), window.__img])).toEqual([['etiqueta-AV-0302-a-AV-0303.pdf'], ['AV-0302', 'AV-0303'], 2]);
  // o QR impresso leva ao endereço certo
  const lido = await app.evaluate(async () => {
    const [qr, jsQR] = await Promise.all([carregarLib('qrcode.min.js', 'qrcode'), carregarLib('jsQR.min.js', 'jsQR')]);
    const cv = document.createElement('canvas'); cv.width = cv.height = 300; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 300, 300); c.fillStyle = '#000';
    desenharQr({ setFillColor() {}, rect: (x, y, w, h) => c.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h)) }, qr, linkDaEtiqueta('AV-0302'), 25, 25, 250);
    return jsQR(c.getImageData(0, 0, 300, 300).data, 300, 300).data;
  });
  expect(lido).toMatch(/\/\?q=AV0302$/);
  // contatos da página sem login
  await app.locator('.etq-c-fone').first().fill('123');
  await app.locator('#adm-etq-contatos-salvar').click();
  await expect(app.locator('#dialogo-msg')).toContainText('WhatsApp com DDD');
  await app.locator('#dialogo-ok').click();
  await app.locator('.etq-c-fone').first().fill('(49) 98888-7777');
  await app.locator('#adm-etq-contatos-salvar').click();
  expect(await app.evaluate(() => etqCfg.contatos[0])).toEqual({ nome: 'Marco', fone: '49988887777' });
});

// sem login: um banco de mentira, para o app abrir pela tela de entrada de verdade
async function semLogin(page, contatos) {
  const pedidos = [];
  await page.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.AURIVERDE_CONFIG = { supabaseUrl: 'https://banco.teste', supabaseKey: 'chave-de-teste-0000000000000000' };" }));
  await page.route('https://banco.teste/**', r => {
    const cab = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() !== 'OPTIONS') pedidos.push(new URL(r.request().url()).pathname);
    return r.fulfill(contatos ? { json: contatos, headers: cab } : { status: 404, json: { message: 'não existe' }, headers: cab });
  });
  return pedidos;
}
test('sem login não mostra nada do sistema', async ({ app }) => {
  // este aparelho já tem cópias de dados (alguém usou antes): nada disso pode aparecer
  await entrarDemo(app);
  const nome = await app.evaluate(() => produtores[0].nome);
  await app.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('auriverde_demo_espelho_')) localStorage.setItem(k.replace('_demo', ''), localStorage.getItem(k)); });
  const pedidos = await semLogin(app);
  await app.goto('/?q=AV0037');
  await expect(app.locator('.av-etq-num')).toHaveText('Etiqueta AV-0037');
  const texto = () => app.evaluate(() => document.body.innerText.replace(/\s*\n+\s*/g, '|').trim());
  await app.waitForTimeout(1500);
  expect(await texto()).toBe('Etiqueta AV-0037|Pedir manutenção pelo WhatsApp|Sou técnico: entrar');
  await expect(app.locator('.av-etq img')).toBeVisible();
  expect(await texto()).not.toContain(nome);
  expect(await app.evaluate(() => [...document.body.children].filter(e => e.id !== 'av-login' && e.getClientRects().length).length)).toBe(0);
  expect(pedidos).toEqual(['/rest/v1/rpc/etiqueta_contatos']);   // não pediu mais nada ao banco
  await app.locator('.av-etq-btn', { hasText: 'Pedir manutenção' }).click();
  const links = await app.locator('a.av-etq-btn').evaluateAll(l => l.map(a => [a.textContent, decodeURIComponent(a.href)]));
  expect(links).toEqual([['Falar com Marco', 'https://wa.me/5549999426835?text=Olá, preciso de manutenção. Etiqueta AV-0037.'], ['Falar com Neudir', 'https://wa.me/5549991870269?text=Olá, preciso de manutenção. Etiqueta AV-0037.']]);
  expect(await app.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // técnico: vai para a tela de entrar, e a etiqueta continua no endereço
  await app.locator('.av-etq .av-link').click();
  await expect(app.locator('#av-email')).toBeVisible();
  await expect(app.locator('.av-etq')).toHaveCount(0);
  expect(app.url()).toContain('?q=AV0037');
  // sem etiqueta no endereço: a entrada de sempre
  await app.goto('/');
  await expect(app.locator('#av-email')).toBeVisible();
});
test('sem login, com um contato só, o botão já abre o WhatsApp', async ({ app }) => {
  await semLogin(app, [{ nome: 'Plantão', fone: '4933334444' }]);
  await app.goto('/?q=AV-0301');
  await expect(app.locator('a.av-etq-btn')).toHaveText('Pedir manutenção pelo WhatsApp');
  expect(decodeURIComponent(await app.locator('a.av-etq-btn').getAttribute('href'))).toBe('https://wa.me/554933334444?text=Olá, preciso de manutenção. Etiqueta AV-0301.');
});
