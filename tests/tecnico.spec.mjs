// o dia a dia do técnico: kits, ditado, hora e km, enviar, QR, repetir, busca e repor
import { test, expect, entrarDemo, janelaPorCima, ultimaOS, jsPDF } from './ajuda.mjs';

const SEM_CUSTO = /custo|margem|lucro|comiss/i;
const novaOSCurta = (app, o = {}) => app.evaluate(o => { openProdutor(produtores[0].id, { aba: 'visitas' }); openVisitaModal(null, { status: 'andamento', categoria: 'ordenha', motivo: 'teste', ...o }); }, o);
const novaOS = async (app, o) => { await novaOSCurta(app, o); await app.evaluate(() => OS_DOBRAS.forEach(d => abrirDobraOS(d[0]))); };
async function assinar(app) {
  const cv = app.locator('#os-assin-canvas');
  await cv.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await app.waitForTimeout(500);
  const b = await cv.boundingBox();
  await app.mouse.move(b.x + 40, b.y + 60); await app.mouse.down(); await app.mouse.move(b.x + 120, b.y + 30, { steps: 5 }); await app.mouse.move(b.x + 180, b.y + 70, { steps: 5 }); await app.mouse.up();
}
// guarda o que o app mandaria para o compartilhar do celular
const COMPARTILHAR = () => {
  window.__enviado = [];
  navigator.canShare = () => true;
  navigator.share = async d => { window.__enviado.push({ text: d.text, nome: d.files[0].name, tam: d.files[0].size, tipo: d.files[0].type }); };
};

// guarda tudo o que o app escreve nos PDFs
const espiarPdf = app => app.evaluate(() => { window.__textos = []; const o = registrarFontePdf; window.registrarFontePdf = d => { const x = o(d), t = x.text; x.text = function (s) { window.__textos.push([].concat(s).join(' ')); return t.apply(this, arguments); }; return x; }; });

test('kits: cadastro no Administrador e lançar na OS, na venda e no orçamento', async ({ app }) => {
  await entrarDemo(app);
  expect(await app.evaluate(() => kits.filter(k => k.atividade === 'leite').map(k => k.nome))).toEqual(['Revisão de ordenha', 'Troca de teteiras', 'Reparo de pulsador']);
  await app.evaluate(() => { abrirAdmin(); $('adm-sec-kits').open = true; renderKitsAdmin(); });
  await app.locator('#adm-kit-novo').click();
  await app.locator('#ke-nome').fill('Kit teste');
  for (const nome of ['canzil teste', 'bebedouro teste']) {
    await app.locator('#ke-itens .lvr-add').click();
    expect(await janelaPorCima(app)).toBe('modal-cat');
    await app.locator('#ct-busca').fill(nome);
    await app.locator('#ct-lista .pe-item', { hasText: new RegExp(nome, 'i') }).first().click();
  }
  await app.locator('#ke-itens .lvr-item').first().locator('.vr-n').fill('4');
  await app.locator('#ke-itens .lvr-item').first().locator('.vr-n').blur();
  await app.locator('#ke-salvar').click();
  await expect(app.locator('#adm-kits')).toContainText('Kit teste');
  expect(JSON.stringify(await app.evaluate(() => kits))).not.toMatch(/preco|custo|margem/i);
  // OS
  await novaOS(app);
  await app.locator('#os-add-kit').click();
  await app.locator('#kt-lista .pe-item', { hasText: 'Kit teste' }).click();
  await expect(app.locator('#os-pecas-lista .os-peca')).toHaveCount(2);
  expect(await app.evaluate(() => osPecas.map(p => [p.qtd, p.precoUnit > 0, r2(p.qtd * p.precoUnit) === p.valor]))).toEqual([[4, true, true], [1, true, true]]);
  await app.locator('#visita-cancel').click();
  // Venda rápida
  await app.evaluate(() => abrirVendaRapida({ produtorId: produtores[0].id }));
  await app.locator('#vr-kit').click();
  expect(await janelaPorCima(app)).toBe('modal-kit');
  await app.locator('#kt-lista .pe-item', { hasText: 'Kit teste' }).click();
  await expect(app.locator('#vr-itens .vr-item')).toHaveCount(2);
  expect(await app.evaluate(() => vr.itens.map(i => i.quantidade))).toEqual([4, 1]);
  await app.locator('#vr-cancelar').click();
  // orçamento
  await app.evaluate(() => abrirFormOrcamento(null, {}));
  await app.locator('#venda-kit').click();
  await app.locator('#kt-lista .pe-item', { hasText: 'Kit teste' }).click();
  expect(await app.evaluate(() => formItens.map(i => [i.quantidade, i.precoUnit > 0]))).toEqual([[4, true], [1, true]]);
  // exemplo sem peça ligada ao catálogo: entra só o nome, com um aviso discreto em cima das peças
  await novaOS(app);
  await expect(app.locator('#os-kit-aviso')).toBeHidden();
  await app.locator('#os-add-kit').click();
  await app.locator('#kt-lista .pe-item', { hasText: 'Reparo de pulsador' }).click();
  await expect(app.locator('#os-kit-aviso')).toHaveText('2 peças do kit sem preço');
  await expect(app.locator('#dialogo')).toBeHidden();
  await app.locator('#os-pecas-lista .pu').first().fill('10');
  await app.locator('#os-pecas-lista .pu').first().blur();
  await expect(app.locator('#os-kit-aviso')).toHaveText('1 peça do kit sem preço');
});

test('ditado: microfone nos campos da OS', async ({ app }) => {
  await app.addInitScript(() => { window.SpeechRecognition = class { start() { window.__rec = this; } stop() { this.onend(); } }; });
  await entrarDemo(app);
  await novaOS(app);
  for (const [b, c] of [['os-mic-motivo', 'os-motivo'], ['os-mic-defeito', 'os-defeito'], ['os-mic-servico', 'visita-desc']]) {
    await app.locator('#' + b).click();
    expect(await app.evaluate(() => __rec.lang)).toBe('pt-BR');
    await app.evaluate(() => { __rec.onresult({ results: [[{ transcript: 'troquei a correia' }]] }); __rec.onend(); });
    await expect(app.locator('#' + c)).toHaveValue(/troquei a correia$/);
  }
});
test('ditado: sem reconhecimento de voz o botão não aparece', async ({ app }) => {
  await app.addInitScript(() => { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; });
  await entrarDemo(app);
  await novaOS(app);
  for (const b of ['os-mic-motivo', 'os-mic-defeito', 'os-mic-servico', 'an-mic']) expect(await app.evaluate(b => $(b).hidden, b)).toBe(true);
});

test('hora e km automáticos', async ({ app }) => {
  await app.addInitScript(() => {
    window.__gps = { latitude: -27, longitude: -53 };
    navigator.geolocation.getCurrentPosition = (ok, no) => (window.__gps ? ok({ coords: window.__gps }) : no({ code: 2 }));
  });
  await entrarDemo(app);
  await app.evaluate(() => { produtores.forEach(p => { delete p.lat; delete p.lng; }); });
  await novaOS(app);
  await app.evaluate(() => { $('os-mais').open = true; });
  await expect(app.locator('#os-hora-ini')).toHaveValue(/^\d\d:\d\d$/);
  await expect(app.locator('#os-km')).toHaveValue('');   // desligado: como hoje
  await app.locator('#os-km-gps').check();
  await expect(app.locator('#os-km-dica')).toContainText('Primeiro ponto do dia');
  await app.locator('#visita-save').click();
  await expect(app.locator('#modal-visita')).toBeHidden();
  // 2ª visita: 0,1 grau de latitude = 11,12 km em linha reta × 1,3 = 14,5
  await app.evaluate(() => { __gps = { latitude: -27.1, longitude: -53 }; openProdutor(produtores[1].id, { aba: 'visitas' }); openVisitaModal(null, { status: 'andamento', categoria: 'ordenha' }); $('os-mais').open = true; });
  await expect(app.locator('#os-km')).toHaveValue('14,5');
  await expect(app.locator('#os-km-dica')).toContainText('Aproximado');
  await app.locator('#visita-save').click();
  await expect(app.locator('#modal-visita')).toBeHidden();
  const o = await ultimaOS(app);
  expect([o.km, o.kmAproximado]).toEqual([14.5, true]);
  // reabrir não muda; corrigir à mão deixa de ser aproximado
  await app.waitForFunction(id => visitas.some(v => v.id === id), o.id);
  await app.evaluate(id => { openVisitaModal(visitas.find(v => v.id === id)); $('os-mais').open = true; }, o.id);
  await expect(app.locator('#os-km')).toHaveValue('14,5');
  await app.locator('#os-km').fill('20');
  await app.locator('#visita-save').click();
  await expect.poll(async () => { const x = await ultimaOS(app); return [x.km, x.kmAproximado]; }).toEqual([20, false]);
  // sem GPS fica em branco
  await app.evaluate(() => { __gps = null; openProdutor(produtores[2].id, { aba: 'visitas' }); openVisitaModal(null, { status: 'andamento' }); $('os-mais').open = true; });
  await expect(app.locator('#os-km-dica')).toContainText('Sem GPS');
  await expect(app.locator('#os-km')).toHaveValue('');
});

test('concluir e enviar a OS ao produtor', async ({ app }) => {
  await app.addInitScript(COMPARTILHAR);
  await jsPDF(app);
  await entrarDemo(app);
  await espiarPdf(app);
  await novaOS(app);
  await app.locator('#visita-desc').fill('Serviço de teste');
  await app.evaluate(async () => { await carregarCatalogo(); porPecaNaOS(catCache.itens.find(x => /CANZIL/.test(x.descricao)), 2); renderPecasOS(); });
  await assinar(app);
  await app.locator('#visita-enviar').click();
  await expect.poll(() => app.evaluate(() => __enviado.length), { timeout: 20000 }).toBe(1);
  const e = await app.evaluate(() => __enviado[0]), o = await ultimaOS(app), textos = (await app.evaluate(() => __textos)).join('|');
  expect(o.status).toBe('concluida');
  expect(o.horaFim).toMatch(/^\d\d:\d\d$/);
  expect(e.text).toBe('Olá Adriana, segue a OS nº ' + String(o.numero).padStart(4, '0') + ' de hoje.');
  expect([e.tipo, e.tam > 5000]).toEqual(['application/pdf', true]);
  expect(textos).toMatch(/CANZIL TESTE/);
  expect(e.text + e.nome + textos).not.toMatch(SEM_CUSTO);
  // o retorno é perguntado só depois de fechar o PDF, e o envio não é oferecido de novo
  await expect(app.locator('#modal-retorno')).toBeHidden();
  await app.locator('#op-fechar').click();
  await app.locator('#lc-nao').click();
  await expect(app.locator('#modal-retorno')).toBeVisible();
  await app.locator('#rt-chips .os-chip').first().click();
  await expect(app.locator('#dialogo')).toBeHidden();
});

test('registrar e enviar a venda; salvar e enviar o orçamento', async ({ app }) => {
  await app.addInitScript(COMPARTILHAR);
  await jsPDF(app);
  await entrarDemo(app);
  await espiarPdf(app);
  const textos = async () => (await app.evaluate(() => window.__textos)).join('|');
  await app.evaluate(async () => {
    await carregarCatalogo();
    window.__item = () => ({ ...itemDoCatalogo(catCache.itens.find(x => /CANZIL/.test(x.descricao))), quantidade: 2 });
    abrirVendaRapida({ produtorId: produtores[0].id, itens: [__item()] });
  });
  await app.locator('#vr-enviar').click();
  await expect.poll(() => app.evaluate(() => __enviado.length), { timeout: 20000 }).toBe(1);
  expect(await app.evaluate(() => __enviado[0].text)).toMatch(/^Olá Adriana, segue a venda nº \d+ de hoje, no total de R\$/);
  expect(await textos()).toMatch(/CANZIL TESTE/);
  expect(await textos()).not.toMatch(SEM_CUSTO);
  await app.locator('#op-fechar').click();
  // formulário completo da venda
  await app.evaluate(() => abrirFormVenda(null, { produtorId: produtores[0].id, itens: [__item()] }));
  await app.locator('#venda-enviar').click();
  await expect.poll(() => app.evaluate(() => __enviado.length), { timeout: 20000 }).toBe(2);
  await app.locator('#op-fechar').click();
  // orçamento
  await app.evaluate(() => abrirFormOrcamento(null, { produtorId: produtores[0].id, itens: [__item()] }));
  await app.locator('#venda-enviar').click();
  await expect.poll(() => app.evaluate(() => __enviado.length), { timeout: 20000 }).toBe(3);
  expect(await app.evaluate(() => __enviado[2].text)).toMatch(/[Ss]egue o orçamento/);
  expect(await textos()).not.toMatch(SEM_CUSTO);
});

test('QR do equipamento: etiqueta, leitura e só com login', async ({ app }) => {
  await jsPDF(app);
  await entrarDemo(app);
  await espiarPdf(app);
  const r = await app.evaluate(async () => {
    const pid = produtores[0].id, l = await lerColecao('produtores/' + pid + '/equipamentos'), eid = l[0].id;
    const b = await pdfEtiquetas(pid, l);
    // desenha o QR da etiqueta num quadro e lê de volta com o jsQR (o leitor de quem não tem BarcodeDetector)
    const qr = await carregarLib('qrcode.min.js', 'qrcode'), jsQR = await carregarLib('jsQR.min.js', 'jsQR');
    const q = qr(0, 'M'); q.addData(linkDoEquip(pid, eid)); q.make();
    const n = q.getModuleCount(), c = document.createElement('canvas'); c.width = c.height = (n + 8) * 4;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 4) * 4, (i + 4) * 4, 4, 4);
    const lido = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    return { pid, eid, tam: b.size, textos: __textos.join('|'), lido: lido && lido.data, volta: lido && lerLinkEquip(lido.data), link: linkDoEquip(pid, eid), nome: produtores[0].nome };
  });
  expect(r.tam).toBeGreaterThan(3000);
  expect(r.textos).toContain(r.nome);
  expect(r.textos).not.toMatch(SEM_CUSTO);
  expect([r.lido, r.volta]).toEqual([r.link, { pid: r.pid, eid: r.eid }]);
  expect(r.link).not.toContain(r.nome.split(' ')[0]);   // só códigos no endereço
  // pelo endereço: quem já entrou abre direto no equipamento
  await app.goto('/?eq=' + r.pid + '/' + r.eid);
  await expect(app.locator('#modal-equip-ver')).toBeVisible({ timeout: 15000 });
  expect(app.url()).not.toContain('eq=');
  await app.locator('#eqv-nova-os').click();
  await expect(app.locator('#modal-visita')).toBeVisible();
  expect(await app.evaluate(() => [osStatus, osEquipSel])).toEqual(['andamento', [r.eid]]);
  // QR de outra coisa
  expect(await app.evaluate(() => [lerLinkEquip('https://exemplo.com/'), lerLinkEquip('texto qualquer'), lerLinkEquip('./?eq=a/b/c')])).toEqual([null, null, null]);
});

test('Ler QR pela câmera abre o equipamento e desliga a câmera', async ({ app }) => {
  await entrarDemo(app);
  await app.evaluate(async () => {
    const pid = produtores[0].id, l = await lerColecao('produtores/' + pid + '/equipamentos');
    window.__eid = l[0].id; window.__parou = 0;
    const st = document.createElement('canvas').captureStream(); st.getTracks().forEach(t => { const s = t.stop.bind(t); t.stop = () => { window.__parou++; s(); }; });
    navigator.mediaDevices.getUserMedia = async () => st;
    $('qr-video').play = async () => {};
    window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code']; } async detect() { return [{ rawValue: linkDoEquip(pid, window.__eid) }]; } };
  });
  await app.locator('.ini-atalho', { hasText: 'Ler QR' }).click();
  await expect(app.locator('#modal-equip-ver')).toBeVisible({ timeout: 15000 });
  expect(await app.evaluate(() => [eqVerId === __eid, __parou, qrStream])).toEqual([true, 1, null]);
});

test('repetir a última OS usa o preço de hoje', async ({ app }) => {
  await entrarDemo(app);
  await app.evaluate(async () => {
    await carregarCatalogo();
    const pid = produtores[0].id, x = catCache.itens.find(x => /CANZIL/.test(x.descricao));
    await gravarOS(pid, 'osrep', { numero: 900, status: 'concluida', tipo: 'corretiva', categoria: 'conforto', data: todayISO(), motivo: 'Motivo antigo', descricao: 'Serviço antigo', defeito: 'x', maoDeObra: 999, equipamentos: [],
      pecas: [{ ...itemDoCatalogo(x), descricao: x.descricao, qtd: 3, precoUnit: 1, custoUnit: 1, valor: 3 }], totalPecas: 3, total: 1002, criadoEm: Date.now(), concluidaEm: Date.now() });
    openProdutor(pid);
  });
  await app.locator('#produtor-repetir').click();
  await expect(app.locator('#modal-visita')).toBeVisible();
  const r = await app.evaluate(() => ({ st: osStatus, cat: novaVisitaCategoria, tipo: osTipo, motivo: $('os-motivo').value, desc: $('visita-desc').value, mao: $('os-mao-obra').value, p: osPecas.map(p => [p.qtd, p.precoUnit]), hoje: itemDoCatalogo(catCache.itens.find(x => /CANZIL/.test(x.descricao))).precoUnit, base: osBase }));
  expect([r.st, r.cat, r.tipo, r.motivo, r.desc, r.mao, r.base]).toEqual(['andamento', 'conforto', 'corretiva', 'Motivo antigo', 'Serviço antigo', '', null]);
  expect(r.p).toEqual([[3, r.hoje]]);
  expect(r.hoje).toBeGreaterThan(1);
  await app.locator('#visita-cancel').click();
  expect(await app.evaluate(() => { const o = ordensIndice.find(o => o.id === 'osrep'); return [o.total, o.pecas[0].precoUnit]; })).toEqual([1002, 1]);   // a antiga não mudou
  // pela Manutenção
  await app.evaluate(() => abrirOrdens());
  await app.locator('#os-repetir').click();
  await expect(app.locator('#modal-escolher-produtor')).toBeVisible();
});

test('busca única', async ({ app }) => {
  await entrarDemo(app);
  await app.locator('.hero-busca').click();
  const grupos = async t => { await app.locator('#bt-busca').fill(t); return app.evaluate(() => [...document.querySelectorAll('#bt-res .ct-sec')].map(x => x.textContent.replace(/ \(.*/, ''))); };
  expect(await grupos('adriana')).toContain('Produtores');
  expect(await grupos('quilombo')).toContain('Cidades e linhas');
  expect(await grupos('12')).toContain('Ordens de serviço');
  expect(await grupos('os 12')).toEqual(['Ordens de serviço']);
  expect(await grupos('venda 4')).toEqual(['Vendas']);
  await expect.poll(() => grupos('canzil')).toContain('Peças');
  expect(await app.locator('#bt-res').innerText()).not.toMatch(SEM_CUSTO);
  expect(await grupos('zzzz')).toEqual([]);
  await grupos('adriana');
  await app.locator('#bt-res .bt-item').first().click();
  expect(await app.evaluate(() => document.body.dataset.view)).toBe('produtor');
  // pela barra das outras telas, e a cidade abre a lista já filtrada
  await app.locator('.topo-busca').click();
  await app.locator('#bt-busca').fill('quilombo');
  await app.locator('#bt-res .bt-item', { hasText: 'Cidade' }).click();
  await expect(app.locator('#produtor-busca')).toHaveValue(/quilombo/i);
});

test('repor no carro', async ({ app }) => {
  await entrarDemo(app);
  await app.evaluate(async () => {
    const t = viewerId, d = todayISO(), m = (id, o) => gravar('set', 'estoque/' + t + '/movs/' + id, { itemId: 'p_x', pecaId: 'x', descricao: 'Teteira teste', unidade: 'un', em: Date.now(), data: d, ...o });
    m('m1', { delta: -4, tipo: 'os' }); m('m2', { delta: -2, tipo: 'venda' }); m('m3', { delta: 1, tipo: 'os' }); m('m4', { delta: -9, tipo: 'saida' }); m('m5', { delta: -7, tipo: 'os', data: addDaysISO(d, -30) }); m('m6', { delta: 5, tipo: 'entrada' });
    await gravarOS(produtores[0].id, 'osand', { numero: 901, status: 'andamento', tipo: 'corretiva', categoria: 'ordenha', data: d, tecnicoId: t, pecas: [{ pecaId: 'y', descricao: 'Mangueira teste', qtd: 3, unidade: 'm', precoUnit: 5, custoUnit: 2, valor: 15 }] });
    abrirEstoque('mais');
  });
  await app.waitForTimeout(500);
  await app.locator('#es-repor').click();
  await expect(app.locator('#esp-texto')).toHaveValue(/• Mangueira teste: 3 m\n[^]*• Teteira teste: 5 un\n/);
  const t = await app.locator('#esp-texto').inputValue();
  expect(t).not.toMatch(SEM_CUSTO); expect(t).not.toContain('R$');
  await app.locator('#esp-semana [data-s="-1"]').click();
  await expect(app.locator('#esp-texto')).not.toHaveValue(/Teteira teste/);
  await app.locator('#esp-fechar').click();
  await app.locator('#es-pedido').click();
  await expect(app.locator('#esp-tit')).toHaveText('Pedido para a filial');
  await expect(app.locator('#esp-semana')).toBeHidden();
});
