// 6 meses de uso: abrir rápido, abrir sem "Entrar", esquecidas e faxina, etiqueta com equipamento rápido, OS curta e as ideias novas
import { test, expect, entrarDemo, escolherProdutor, abrirBloco, ultimaOS, jsPDF } from './ajuda.mjs';
import { semear6Meses } from './seis-meses.mjs';

const semDados = app => app.waitForFunction(() => acesso.estado === 'ativo' && !!dbBruto);
async function com6Meses(app, o) {
  await app.goto('/');
  await semDados(app);
  await semear6Meses(app, o);
  await app.reload();
  await semDados(app);
}
const pronto = app => app.waitForFunction(() => antigasProntas && vendasOk && restoLigado && !osRenderAgendado);

test('com 600 OS e 600 vendas, o Início aparece em menos de 2 s no celular com CPU 4x mais lenta', async ({ app }, info) => {
  test.skip(info.project.name !== 'celular', 'a medida é no celular');
  await com6Meses(app, { ordens: 600, vendas: 600 });
  if (await app.locator('#btn-entrar').isVisible()) await app.locator('#btn-entrar').click();
  await pronto(app);
  const cdp = await app.context().newCDPSession(app);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const tempos = [];
  for (let i = 0; i < 3; i++) {   // a melhor de 3: os outros testes rodam ao mesmo tempo
    const t0 = Date.now();
    await app.goto('/', { waitUntil: 'commit' });
    await app.waitForFunction(() => { const c = document.querySelector('#hm-hoje .os-card, #hm-atrasadas .os-card'); return !!c && c.getClientRects().length > 0; }, null, { polling: 'raf' });
    tempos.push(Date.now() - t0);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  info.annotations.push({ type: 'Início (ms)', description: tempos.join(', ') });
  expect(Math.min(...tempos)).toBeLessThan(2000);
});

test('na memória só as abertas e 90 dias; as antigas vêm sob demanda', async ({ app }) => {
  await com6Meses(app, {});
  await expect(app.locator('#view-home, #view-entrada').first()).toBeAttached();
  if (await app.locator('#btn-entrar').isVisible()) await app.locator('#btn-entrar').click();
  await pronto(app);
  const r = await app.evaluate(() => {
    const inteiras = ordensIndice.filter(o => !o._res), res = ordensIndice.filter(o => o._res);
    return { total: ordensIndice.length, fora: inteiras.filter(o => !osAtiva(o) && o.data < osCorte).length, res: res.length, comTexto: res.filter(o => o.descricao || o.pecas).length, prox: proximoNumeroOS(), plano: planoGeral().length };
  });
  expect([r.total, r.fora, r.comTexto, r.prox]).toEqual([644, 0, 0, 645]);
  expect(r.res).toBeGreaterThan(200);
  expect(r.plano).toBe(120);
  // Ordens: concluídas, de 40 em 40, e depois as antigas
  await app.evaluate(() => { Object.assign(osFiltro, { status: 'concluida', periodo: '', tipo: '', tecnico: '' }); abrirOrdens(true); });
  await expect(app.locator('#os-lista .os-card')).toHaveCount(40);
  for (let i = 0; i < 30 && await app.locator('#os-mais-btn').isVisible(); i++) { await app.locator('#os-mais-btn').click(); await expect(app.locator('#os-mais-btn')).toBeEnabled(); }
  const conc = await app.evaluate(() => ordensIndice.filter(o => daAtividade(o) && osConcluida(o)).length);
  await expect(app.locator('#os-lista .os-card')).toHaveCount(conc);
  expect(await app.evaluate(() => ordensIndice.some(o => o._res))).toBe(false);
  // saiu da tela: volta a ficar só o resumo
  await app.evaluate(() => showView('home'));
  expect(await app.evaluate(() => ordensIndice.filter(o => o._res).length)).toBe(r.res);
  // busca pelo número acha a antiga; o painel soma tudo
  await app.evaluate(() => { abrirBusca(); $('bt-busca').value = 'OS 5'; pintarBusca(); });
  await expect(app.locator('#bt-res')).toContainText('OS 0005');
  await app.evaluate(() => { $('modal-busca').hidden = true; pnPer = 'datas'; abrirPainel(); $('pn-de').value = addDaysISO(todayISO(), -200); $('pn-ate').value = todayISO(); renderPainel(); });
  await app.waitForFunction(() => !pnBuscando && !ordensIndice.some(o => o._res));
  expect(await app.evaluate(() => { const d = dadosPainel(); return d.porMes.reduce((s, x) => s + x.n, 0); })).toBe(await app.evaluate(() => ordensIndice.filter(osConcluida).length));
});

test('banco que só manda a janela: as antigas ficam no aparelho e funcionam sem internet', async ({ app }) => {
  await com6Meses(app, { produtores: 30, ordens: 120, vendas: 10 });
  if (await app.locator('#btn-entrar').isVisible()) await app.locator('#btn-entrar').click();
  await pronto(app);
  // imita o Supabase: a coleção responde por desde() e antigas()
  const r = await app.evaluate(async () => {
    const todas = (await dbRef.collection('ordens').get()).docs.map(d => ({ ...d.data(), id: d.id }));
    window.__pedidos = 0; window.__caiu = false;
    const real = dbRef, dentro = o => ['aberta', 'agendada', 'andamento'].includes(o.status) || o.data >= osCorte;
    dbRef = { doc: c => real.doc(c), collection: c => c !== 'ordens' ? real.collection(c) : {
      get: () => real.collection(c).get(),
      desde: () => ({ onSnapshot: f => { f({ docs: todas.filter(dentro).map(o => ({ id: o.id, data: () => clonar(o) })) }); return () => {}; } }),
      antigas: async (corte, f = {}) => { window.__pedidos++; if (window.__caiu) throw { code: 'unavailable' }; return todas.filter(o => !dentro(o) && (!f.de || o.data >= f.de)).map(clonar); } } };
    antigas.clear(); antigasProntas = antigasTentou = antigasIniciou = false; brutos.ordens = []; ordensConfiavel = false;
    iniciarOrdens(); await iniciarAntigas();
    for (let i = 0; i < 100 && !antigasProntas; i++) await new Promise(r => setTimeout(r, 50));
    await filaArquivo;
    const antes = ordensIndice.filter(o => o._res).length;
    // o app fecha e abre sem internet: o resumo e as OS inteiras vêm do aparelho
    window.__caiu = true; antigas.clear(); antigasProntas = antigasTentou = antigasIniciou = false;
    iniciarOrdens(); await iniciarAntigas();
    const resumo = ordensIndice.filter(o => o._res).length, ok = await montarAntigas(antigaMaisVelha());
    const inteiras = ordensIndice.filter(o => o.data < osCorte && !osAtiva(o) && o.descricao).length;
    soltarAntigas();
    return { total: todas.length, n: ordensIndice.length, antes, resumo, ok, inteiras, conf: ordensConfiavel };
  });
  expect([r.n, r.ok, r.conf]).toEqual([r.total, true, true]);
  expect(r.antes).toBeGreaterThan(30);
  expect([r.resumo, r.inteiras]).toEqual([r.antes, r.antes]);
});

test('abrir sem Entrar: na última atividade, e pelo QR ou aviso direto no lugar', async ({ app }) => {
  // primeiro acesso do aparelho: escolhe a atividade
  await app.goto('/');
  await app.locator('.ap-ativ.ativ-aves').click();
  await app.locator('#btn-entrar').click();
  await expect(app.locator('#view-home')).toBeVisible();
  // da segunda vez, direto
  await app.reload();
  await expect(app.locator('#view-home')).toBeVisible();
  expect(await app.evaluate(() => atividadeAtual)).toBe('aves');
  await app.locator('#ativ-bar-home .ativ-leite').click();
  await semDados(app);
  const ids = await app.evaluate(async () => {
    await gravar('set', 'produtores/px', { nome: 'Produtor QR', cidade: 'Xaxim', atividades: ['leite'], criadoEm: 1 });
    await gravar('set', 'produtores/px/equipamentos/ex', { tipo: 'ordenhadeira', marca: 'M', situacao: 'funcionando', criadoEm: 1 });
    await gravar('set', 'etiquetas/AV-0044', { produtorId: 'px', equipamentoId: 'ex', ligadaPor: 'x', ligadaEm: 1 });
    gravarOS('px', 'osx', { numero: 9, status: 'agendada', tipo: 'visita', categoria: 'ordenha', data: todayISO(), agendadaPara: todayISO(), motivo: 'do aviso', criadoEm: 1 });
    for (let i = 0; i < 60 && fila.length; i++) await new Promise(r => setTimeout(r, 50));
    return Object.keys(localStorage).filter(k => k.startsWith('auriverde_entrou_'));
  });
  expect(ids.length).toBe(1);
  await app.goto('/?q=AV0044');
  await expect(app.locator('#modal-equip-ver')).toBeVisible({ timeout: 15000 });
  await app.goto('/?abrir=' + encodeURIComponent('os:px:osx'));
  await expect(app.locator('#visita-list [data-os=osx]')).toBeVisible({ timeout: 15000 });
  // aparelho que nunca entrou: pelo QR também não passa pela escolha
  await app.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('auriverde_entrou_')).forEach(k => localStorage.removeItem(k)));
  await app.goto('/?q=AV0044');
  await expect(app.locator('#modal-equip-ver')).toBeVisible({ timeout: 15000 });
  await app.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('auriverde_entrou_')).forEach(k => localStorage.removeItem(k)));
  await app.goto('/');
  await expect(app.locator('#btn-entrar')).toBeVisible();
});

test('OS esquecidas e faxina da semana', async ({ app }) => {
  await entrarDemo(app);
  await app.evaluate(() => {
    const os = (id, dias, n) => gravarOS(produtores[0].id, id, { numero: n, status: 'agendada', tipo: 'corretiva', categoria: 'ordenha', data: addDaysISO(todayISO(), -dias), agendadaPara: addDaysISO(todayISO(), -dias), motivo: 'm' + n, tecnicoId: viewerId, criadoPor: viewerId, criadoEm: Date.now() });
    os('e1', 40, 901); os('e2', 60, 902); os('e3', 90, 903); os('e4', 31, 904); os('a1', 30, 905);
    showView('home');
  });
  await expect(app.locator('#hm-esquecidas-n')).toHaveText('4');
  expect(await app.evaluate(() => $('hm-sec-esquecidas').open)).toBe(false);
  await expect(app.locator('#hm-atrasadas .os-card[data-abre=a1], #hm-atrasadas .os-card')).not.toHaveCount(0);
  expect(await app.evaluate(() => { const p = painelManut(true); return [p.atrasadas.some(o => o.id === 'a1'), p.atrasadas.some(o => /^e\d/.test(o.id))]; })).toEqual([true, false]);
  // o contador da aba: hoje + atrasadas até 30 dias
  expect(await app.evaluate(() => { aoMudarOrdens(); const p = painelManut(); return $('tab-os-n').textContent === String(p.atrasadas.length + p.hoje.length); })).toBe(true);
  // segunda-feira
  await app.evaluate(() => { Date.prototype.getDay = () => 2; renderHomeManut(); });
  await expect(app.locator('#fax-card')).toBeHidden();
  await app.evaluate(() => { Date.prototype.getDay = () => 1; renderHomeManut(); });
  await expect(app.locator('#fax-card')).toBeVisible();
  await app.locator('#fax-abrir').click();
  await expect(app.locator('#fax-lista .fax-item')).toHaveCount(4);
  const item = id => app.locator('.fax-item[data-os=' + id + ']');
  await item('e1').getByText('Concluir (já foi feita)').click();
  await app.locator('#faxa-ok').click();
  await expect(app.locator('#fax-lista .fax-item')).toHaveCount(3);
  // cancelar pede o motivo
  await item('e2').getByText('Cancelar', { exact: true }).click();
  await app.locator('#faxa-ok').click();
  await expect(app.locator('#dialogo-msg')).toHaveText('Escreva por que foi cancelada.');
  await app.locator('#dialogo-ok').click();
  await app.locator('#faxa-motivo').fill('produtor vendeu as vacas');
  await app.locator('#faxa-ok').click();
  await expect(app.locator('#fax-lista .fax-item')).toHaveCount(2);
  // várias de uma vez
  await app.locator('#fax-todas').check();
  await expect(app.locator('#fax-varias-n')).toHaveText('2 marcadas');
  await app.locator('#fax-varias [data-fax=reagendar]').click();
  await app.locator('#faxa-ok').click();
  await expect(app.locator('#fax-lista .fax-item')).toHaveCount(0);
  const r = await app.evaluate(async () => { const g = id => ordensIndice.find(o => o.id === id), v = async id => lerDocumento('produtores/' + produtores[0].id + '/visitas/' + id);
    return [g('e1').status, g('e1').data === addDaysISO(todayISO(), -40), g('e2').status, (await v('e2')).canceladaMotivo, g('e3').status, g('e3').agendadaPara, g('e4').agendadaPara, addDaysISO(todayISO(), 1)]; });
  expect(r.slice(0, 5)).toEqual(['concluida', true, 'cancelada', 'produtor vendeu as vacas', 'agendada']);
  expect([r[5], r[6]]).toEqual([r[7], r[7]]);
  await app.locator('#fax-fechar').click();
  await expect(app.locator('#fax-card')).toBeHidden();
  await expect(app.locator('#hm-sec-esquecidas')).toBeHidden();
});

test('etiqueta nova em produtor sem equipamento: um toque cria e liga', async ({ app }) => {
  await entrarDemo(app);
  await app.evaluate(() => { gravar('set', 'produtores/pn', { nome: 'Zeferino Novo', cidade: 'Seara', atividades: ['leite'], criadoEm: 1 }); gravar('set', 'produtores/pa', { nome: 'Amelia Aves', cidade: 'Seara', atividades: ['aves'], criadoEm: 1 }); });
  await app.evaluate(() => abrirEtiqueta('AV-0077'));
  await escolherProdutor(app, '#etq-busca', '#etq-lista', 'Amelia');
  await expect(app.locator('.etq-tipo[data-tipo=comedouro]')).toBeVisible();
  await expect(app.locator('.etq-tipo[data-tipo=ordenhadeira]')).toHaveCount(0);
  await app.locator('#etq-cancelar').click();
  await app.evaluate(() => abrirEtiqueta('AV-0077'));
  await app.waitForTimeout(300);
  await escolherProdutor(app, '#etq-busca', '#etq-lista', 'Zeferino');
  for (const t of ['ordenhadeira', 'resfriador', 'bomba']) await expect(app.locator('.etq-tipo[data-tipo=' + t + ']')).toBeVisible();
  await app.locator('.etq-tipo[data-tipo=resfriador]').click();
  await expect(app.locator('#modal-etiqueta')).toBeHidden();
  await expect(app.locator('#modal-equip-ver')).toBeVisible({ timeout: 15000 });
  await expect(app.locator('#eqv-dados')).toContainText('AV-0077');
  const r = await app.evaluate(async () => { const l = await lerColecao('produtores/pn/equipamentos'); const e = etiquetas.find(x => x.id === 'AV-0077'); return [l.length, l[0].tipo, l[0].marca, e.equipamentoId === l[0].id]; });
  expect(r).toEqual([1, 'resfriador', '', true]);
});

test('OS em andamento: no celular, fechado o que está preenchido ou é opcional', async ({ app }, info) => {
  await entrarDemo(app);
  await app.evaluate(() => { openProdutor(produtores[0].id, { aba: 'visitas' }); openVisitaModal(null, { status: 'andamento', categoria: 'ordenha', motivo: 'Vácuo baixo' }); });
  const curta = info.project.name === 'celular';
  await expect(app.locator('#modal-visita .os-form')).toHaveClass(curta ? /os-curta/ : /^(?!.*os-curta)/);
  if (!curta) { await expect(app.locator('#os-add-peca')).toBeVisible(); return; }
  await expect(app.locator('#os-add-peca')).toBeHidden();
  await expect(app.locator('#visita-desc')).toBeVisible();
  await expect(app.locator('#os-assin-canvas')).toBeVisible();
  const tit = id => app.locator('#' + id + ' > .dobra-tit');
  await expect(tit('os-sec-chamado')).toContainText('Vácuo baixo');
  await expect(tit('os-sec-fotos')).toContainText('Fotos (0)');
  await app.evaluate(() => { osPecas.push({ descricao: 'Teteira', qtd: 3, precoUnit: 45, valor: 135, unidade: 'un' }, { descricao: 'Anel', qtd: 1, precoUnit: 10, valor: 10, unidade: 'un' }); renderPecasOS(); });
  await expect(tit('os-sec-pecas')).toHaveText(/Peças \(2 · R\$\s145\)/);
  expect(await app.evaluate(() => { const s = $('modal-visita').querySelector('.modal-sheet'); return s.scrollHeight / s.clientHeight; }), 'telas de altura').toBeLessThan(2.5);
  await tit('os-sec-pecas').click();
  await expect(app.locator('#os-add-peca')).toBeVisible();
  await tit('os-sec-pecas').click();
  await expect(app.locator('#os-add-peca')).toBeHidden();
  await tit('os-frases-bloco').click();
  await app.locator('#os-frases-servico .os-frase').first().click();
  await expect(app.locator('#visita-desc')).not.toHaveValue('');
  expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('produtor ausente: pede a foto do local, conclui e sai escrito no PDF', async ({ app }) => {
  await jsPDF(app);
  await entrarDemo(app);
  await app.evaluate(() => { openProdutor(produtores[0].id, { aba: 'visitas' }); openVisitaModal(null, { status: 'andamento', categoria: 'ordenha', motivo: 'teste' }); $('visita-desc').value = 'Regulei a máquina'; });
  await app.locator('#os-ausente').check();
  await expect(app.locator('#os-assin-pad')).toBeHidden();
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#dialogo-msg')).toHaveText('Para concluir, falta a foto do local (produtor ausente).');
  await app.locator('#dialogo-ok').click();
  await app.evaluate(() => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(0, 0, 40, 30); const u = c.toDataURL('image/jpeg'); fotosForm.push({ id: 'fx1', full: u, mini: u, w: 40, h: 30, nova: true }); renderFotosForm(); });
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#modal-visita')).toBeHidden();
  const o = await ultimaOS(app);
  expect([o.status, o.produtorAusente, o.temAssinatura, o.fotosN]).toEqual(['concluida', true, false, 1]);
  await app.evaluate(() => { window.__textos = []; const orig = registrarFontePdf; window.registrarFontePdf = d => { const x = orig(d), t = x.text; x.text = function (s) { window.__textos.push([].concat(s).join(' ')); return t.apply(this, arguments); }; return x; }; });
  await app.evaluate(async id => { const v = await osCompleta(currentProdutorId, id); await gerarPdfOS({ ...v, id }, currentProdutorId); }, o.id);
  expect(await app.evaluate(() => __textos.join('|'))).toContain('PRODUTOR AUSENTE');
});

test('troca repetida, garantias vencendo, resumo do mês e revisões em Para agendar', async ({ app }) => {
  await entrarDemo(app);
  // 3 vezes a mesma peça em 60 dias
  await app.evaluate(() => {
    const pid = produtores[0].id, peca = d => [{ descricao: d, qtd: 1, precoUnit: 987.65, valor: 987.65, custoUnit: 543.21, unidade: 'un' }];
    const os = (id, dias, d) => gravarOS(pid, id, { numero: 800, status: 'concluida', tipo: 'corretiva', categoria: 'ordenha', data: addDaysISO(todayISO(), -dias), concluidaEm: Date.now() - dias * 86400000, vendaRemovida: true, pecas: peca(d), descricao: 'x', criadoEm: 1 });
    os('t1', 50, 'Diafragma'); os('t2', 20, 'Diafragma'); os('t3', 70, 'Óleo'); os('t4', 30, 'Óleo');
    openProdutor(pid, { aba: 'visitas' });
  });
  await app.waitForFunction(() => visitasConfiavel && visitas.some(v => v.id === 't4'));
  await app.evaluate(() => openVisitaModal(null, { status: 'andamento', categoria: 'ordenha' }));
  await expect(app.locator('#os-repetida')).toBeHidden();
  await app.evaluate(() => { osPecas.push({ descricao: 'diafragma', qtd: 1, precoUnit: 1, valor: 1 }, { descricao: 'Óleo', qtd: 1, precoUnit: 1, valor: 1 }); renderPecasOS(); });
  await expect(app.locator('#os-repetida')).toContainText('Troca repetida: confira vácuo e pulsação');
  await expect(app.locator('#os-repetida')).not.toContainText('Óleo');
  await app.evaluate(() => { $('modal-visita').hidden = true; });
  // resumo do mês: sem nenhum valor
  const txt = await app.evaluate(() => textoResumoMes(produtorPorId(currentProdutorId), visitas, addDaysISO(todayISO(), -20).slice(0, 7)));
  expect(txt).toContain('1 Diafragma');
  expect(txt).not.toMatch(/R\$|987|543|custo|margem|comiss/i);
  await app.evaluate(() => ativarAbaFicha('dados'));
  await app.locator('#ficha-resumo-mes').click();
  await expect(app.locator('#rm-texto')).toHaveValue(/Próxima visita/);
  await app.locator('#rm-fechar').click();
  // garantias
  await app.evaluate(() => {
    const v = vendasTodas.find(x => (x.itens || []).some(i => i.equipamentoId)), i = v.itens.find(i => i.equipamentoId);
    gravar('update', 'produtores/' + v.produtorId + '/equipamentos/' + i.equipamentoId, { garantiaAte: addDaysISO(todayISO(), 12), marca: 'MarcaGar' });
  });
  await app.evaluate(() => document.querySelector('.tab[data-tab=mais]').click());
  await app.locator('#mais-garantias').click();
  await expect(app.locator('#gar-lista .gar-item', { hasText: 'MarcaGar' })).toContainText('12 dias');
  await app.locator('#gar-lista .gar-item', { hasText: 'MarcaGar' }).getByText('Agendar revisão').click();
  await expect(app.locator('#modal-agendar')).toBeVisible();
  await app.evaluate(() => { $('modal-agendar').hidden = true; });
  // revisões vencidas: entram sozinhas, por linha e cidade, e saem quando a visita é marcada
  await app.evaluate(() => { [['r1', 'Seara'], ['r2', 'Seara'], ['r3', 'Xaxim']].forEach(([id, cidade]) => gravar('set', 'produtores/' + id, { nome: 'Rev ' + id, linha: 'Linha 1', cidade, atividades: ['leite'], proximaRevisao: addDaysISO(todayISO(), -5), criadoEm: 1 })); showView('home'); anVerTodos = true; renderListaAnotacoes(); });
  await expect(app.locator('#an-lista', { hasText: '2 revisões vencidas · Linha 1 · Seara' })).toBeVisible();
  const r = await app.evaluate(async () => {
    const antes = revisoesParaAgendar().flatMap(g => g.l.map(p => p.id)).filter(id => /^r\d$/.test(id)).sort();
    const s = montarSugestao(viewerId), dia = id => s.dias.findIndex(d => d.itens.some(i => i.p.id === id));
    await gravarAgendamento('r1', null, { status: 'agendada', agendadaPara: addDaysISO(todayISO(), 1), tecnicoId: viewerId, tipo: 'preventiva', categoria: 'ordenha', motivo: 'x' });
    const depois = revisoesParaAgendar().flatMap(g => g.l.map(p => p.id)).filter(id => /^r\d$/.test(id)).sort();
    return { antes, depois, juntos: dia('r1') >= 0 && dia('r1') === dia('r2') };
  });
  expect(r).toEqual({ antes: ['r1', 'r2', 'r3'], depois: ['r2', 'r3'], juntos: true });
});

test('kit com peça fora do catálogo: o Administrador vê quais são e liga', async ({ app }) => {
  await entrarDemo(app);
  await app.evaluate(() => { abrirAdmin(); $('adm-sec-kits').open = true; renderKitsAdmin(); });
  const kit = app.locator('#adm-kits .kit-soltas').first();
  const antes = await kit.locator('.kit-solta').count();
  expect(antes).toBeGreaterThan(0);
  await kit.getByText('Ligar ao catálogo').first().click();
  await app.locator('#ct-busca').fill('canzil');
  await app.locator('#ct-lista .pe-item', { hasText: /canzil teste/i }).first().click();
  await expect(app.locator('#adm-kits .kit-soltas').first().locator('.kit-solta')).toHaveCount(antes - 1);
});
