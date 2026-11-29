// cidades e linhas, aproveitar a linha, achar o produtor, mapa e rota do dia
import { test, expect, entrarDemo, jsPDF } from './ajuda.mjs';

// produtores inventados: 3 na Linha Um de Seara (um com revisão vencida, um vencendo, um com chamado), 1 em outra cidade
async function semear(app) {
  await app.evaluate(() => {
    const p = (id, o) => gravar('set', 'produtores/' + id, { nome: { z1: 'Alfredo Zonta', z2: 'Benjamin Kunz', z3: 'Clarice Wolff', z4: 'Dario Primaz' }[id], cidade: 'Seara', linha: 'Linha Um', atividades: ['leite'], criadoEm: 1, ...o });
    p('z1', { proximaRevisao: addDaysISO(todayISO(), -10), lat: -27.15, lng: -52.31 });
    p('z2', { proximaRevisao: addDaysISO(todayISO(), 25), lat: -27.10, lng: -52.31 });
    p('z3', { referencia: 'Depois da igreja', avisosAcesso: 'Cachorro solto', horariosOrdenha: ['05:30', '17:00'] });
    p('z4', { cidade: 'Xaxim', linha: 'Linha Um', proximaRevisao: addDaysISO(todayISO(), -3) });
    gravarOS('z3', 'ch1', { numero: 950, status: 'aberta', tipo: 'corretiva', categoria: 'ordenha', data: todayISO(), motivo: 'Vácuo baixo', urgencia: 'normal', criadoPor: viewerId, criadoEm: 1, historico: [] });
    gravar('set', 'anotacoes/an1', { texto: 'Benjamin Kunz trocar teteira', criadoPor: viewerId, criadoEm: Date.now(), situacao: 'aberta', osId: null });
  });
  await app.waitForFunction(() => produtores.some(p => p.id === 'z4') && anotacoesTodas.some(a => a.id === 'an1') && ordensIndice.some(o => o.id === 'ch1'));
}
const gps = async (app, acc = 12) => { await app.context().grantPermissions(['geolocation']); await app.context().setGeolocation({ latitude: -27.2, longitude: -52.4, accuracy: acc }); };

test('cidades e linhas: lista, nova linha no cadastro e juntar repetidas só com confirmação', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  await app.evaluate(() => ['Lh. um', 'LINHA  UM '].forEach((l, i) => gravar('set', 'produtores/y' + i, { nome: 'Rep ' + i, cidade: 'Seara', linha: l, telefone: '49', atividades: ['leite'], criadoEm: 1 })));
  // cadastro rápido: escolhe da lista e cria uma linha nova
  await app.evaluate(() => abrirCadastroRapido('Novo da Lista', () => {}));
  await app.locator('#cr-cidade').selectOption('Seara');
  await expect(app.locator('#cr-linha option', { hasText: 'Linha Um' }).first()).toBeAttached();
  await app.locator('#cr-linha').selectOption('__nova');
  await app.locator('#cr-linha-nova').fill('Linha  Dois');
  await app.locator('#cr-salvar').click();
  await expect(app.locator('#modal-cadastro-rapido')).toBeHidden();
  expect(await app.evaluate(() => { const p = produtoresTodos.find(x => x.nome === 'Novo da Lista'); return [p.cidade, p.linha]; })).toEqual(['Seara', 'Linha Dois']);
  // quem digita parecido cai na linha que já existe
  expect(await app.evaluate(() => [linhaDoNome('seara', 'lh. dois'), cidadeDoNome(' SEARA')])).toEqual(['Linha Dois', 'Seara']);
  // cadastro completo mostra o que está gravado
  await app.evaluate(() => abrirEditarProdutor('z1'));
  await expect(app.locator('#produtor-cidade-input')).toHaveValue('Seara');
  await expect(app.locator('#produtor-linha-input')).toHaveValue('Linha Um');
  await app.locator('#produtor-cancel').click();
  // Administração
  await app.evaluate(() => { abrirAdmin(); $('adm-sec-regioes').open = true; renderRegioesAdmin(); });
  await expect(app.locator('#reg-lista .reg-cid', { hasText: 'Seara' })).toContainText('produtores');
  const antes = await app.evaluate(() => JSON.stringify(produtoresTodos.find(p => p.id === 'y0')));
  await app.locator('#reg-juntar').click();
  const g = app.locator('#jl-lista .jl-grupo', { hasText: 'Lh. um' });
  await expect(g).toContainText('Linha Um (3 produtores)');
  expect(await app.evaluate(() => produtoresTodos.find(p => p.id === 'y0').linha)).toBe('Lh. um');   // nada muda antes de confirmar
  await g.getByText('Juntar', { exact: true }).click();
  await app.locator('#dialogo-cancelar').click();
  expect(await app.evaluate(() => JSON.stringify(produtoresTodos.find(p => p.id === 'y0')))).toBe(antes);
  await g.getByText('Juntar', { exact: true }).click();
  await app.locator('#dialogo-ok').click();
  await app.waitForFunction(() => ['y0', 'y1'].every(id => produtoresTodos.find(p => p.id === id).linha === 'Linha Um'));
  const dep = await app.evaluate(() => produtoresTodos.find(p => p.id === 'y0'));
  expect({ ...dep, linha: 'Lh. um' }).toEqual(JSON.parse(antes));   // só a linha mudou
  expect(await app.evaluate(() => produtoresTodos.find(p => p.id === 'z4').linha + produtoresTodos.find(p => p.id === 'z4').cidade)).toBe('Linha UmXaxim');
  await expect(app.locator('#jl-lista')).not.toContainText('Lh. um');
});

test('agendar mostra o resto da linha e agenda todos no mesmo dia', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  await app.evaluate(() => abrirAgendar({ produtorId: 'z1', fixo: true, tipo: 'preventiva', categoria: 'ordenha', motivo: 'x' }));
  await expect(app.locator('#ag-linha-txt')).toHaveText('Na Linha Um · Seara também: 1 com revisão vencida ou vencendo em 30 dias, 1 chamado sem data, 1 anotação.');
  await app.locator('#ag-linha-btn').click();
  await expect(app.locator('#dialogo-msg')).toHaveText('Escolha o dia.');
  await app.locator('#dialogo-ok').click();
  await app.locator('#ag-quando button').nth(1).click();
  await app.locator('#ag-periodo button').first().click();
  await app.locator('#ag-linha-btn').click();
  await app.locator('#dialogo-ok').click();
  await expect(app.locator('#ag-linha')).toBeHidden();
  const r = await app.evaluate(() => { const d = addDaysISO(todayISO(), 1); return ordensIndice.filter(o => /^z[1-4]$/.test(o.produtorId) && o.agendadaPara === d).map(o => [o.produtorId, o.status, o.tipo, o.agendadaPeriodo, o.tecnicoId === viewerId].join()).sort(); });
  expect(r).toEqual(['z2,agendada,preventiva,manha,true', 'z2,agendada,visita,manha,true', 'z3,agendada,corretiva,manha,true']);
  expect(await app.evaluate(() => [anotacoesTodas.find(a => a.id === 'an1').situacao, ordensIndice.filter(o => o.produtorId === 'z3').length])).toEqual(['agendada', 1]);
  // a visita da própria janela continua no botão de baixo
  await app.locator('#ag-salvar').click();
  await expect(app.locator('#modal-agendado')).toBeVisible();
});

test('montar o dia da linha: tudo marcado, desmarca e agenda', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  await app.evaluate(() => abrirOrdens());
  await app.locator('#os-montar').click();
  await app.locator('#ml-cidade').selectOption({ label: 'Seara' });
  await app.locator('#ml-linha').selectOption({ label: 'Linha Um (4)' });
  await expect(app.locator('#ml-lista .ln-item')).toHaveCount(4);
  await expect(app.locator('#ml-lista input:checked')).toHaveCount(4);
  await app.locator('#ml-lista .ln-item', { hasText: 'Anotação' }).locator('input').uncheck();
  await expect(app.locator('#ml-agendar')).toHaveText('Agendar 3');
  const dia = await app.evaluate(() => addDaysISO(todayISO(), 5));
  await app.locator('#ml-dia').fill(dia);
  await app.locator('#ml-periodo').selectOption('tarde');
  await app.locator('#ml-agendar').click();
  await app.locator('#dialogo-ok').click();
  await expect(app.locator('#modal-montar')).toBeHidden();
  const r = await app.evaluate(d => ordensIndice.filter(o => o.agendadaPara === d && /^z/.test(o.produtorId)).map(o => o.produtorId + o.agendadaPeriodo).sort(), dia);
  expect(r).toEqual(['z1tarde', 'z2tarde', 'z3tarde']);
  expect(await app.evaluate(() => [anotacoesTodas.find(a => a.id === 'an1').situacao, itensDaLinha(chaveLinha(produtorPorId('z1')).chave).length])).toEqual(['aberta', 1]);
});

test('agrupar por linha fica lembrado no aparelho', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  await app.evaluate(() => showView('home'));
  await app.locator('#an-agrupar').click();
  const cab = app.locator('#an-lista .an-linha-cab', { hasText: 'Linha Um · Seara' });
  await expect(cab).toContainText('Linha Um · Seara (3)');
  await cab.getByText('Ver', { exact: true }).click();
  await expect(app.locator('#an-lista .an-grupo')).toContainText('Alfredo Zonta');
  await app.evaluate(() => { $('hm-sec-prev').open = true; });
  await app.locator('#hm-prev-agrupar').click();
  await expect(app.locator('#hm-prev .prev-linha', { hasText: 'Linha Um · Xaxim (1)' })).toBeVisible();
  await app.reload();
  await expect(app.locator('#an-agrupar')).toHaveAttribute('aria-pressed', 'true');
  await expect(app.locator('#an-lista .an-linha-cab', { hasText: 'Linha Um · Seara' })).toBeVisible();
  await app.locator('#an-agrupar').click();
  await expect(app.locator('#an-lista .an-linha-cab')).toHaveCount(0);
});

test('concluir pergunta a localização: precisão ruim avisa, boa salva', async ({ app }) => {
  await gps(app, 350);
  await entrarDemo(app);
  await semear(app);
  await app.evaluate(() => { openProdutor('z3', { aba: 'visitas' }); openVisitaModal(null, { status: 'andamento', categoria: 'ordenha', motivo: 'teste' }); $('visita-desc').value = 'Feito'; });
  // na OS: aviso de acesso, horário da ordenha e como chegar
  await expect(app.locator('#os-acesso')).toContainText('Cachorro solto · Ordenha às 05:30 e 17:00');
  await app.evaluate(() => { osAssinaturaAtual = 'data:image/png;base64,iVBORw0KGgo='; });
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#lc-txt')).toHaveText('Salvar a localização daqui como a de Clarice Wolff?');
  await app.locator('#lc-sim').click();
  await expect(app.locator('#lc-st')).toContainText('precisão de 350 m');
  expect(await app.evaluate(() => produtorPorId('z3').lat == null)).toBe(true);
  await gps(app, 12);
  await app.locator('#lc-sim').click();
  await expect(app.locator('#modal-local')).toBeHidden();
  await expect(app.locator('#modal-retorno')).toBeVisible();   // e segue como antes
  expect(await app.evaluate(() => { const p = produtorPorId('z3'); return [p.lat, p.lng, p.referencia, p.linha]; })).toEqual([-27.2, -52.4, 'Depois da igreja', 'Linha Um']);
  // já tem localização: não pergunta; na ficha, pede confirmação antes de trocar
  expect(await app.evaluate(() => { let ok = false; perguntarLocal('z3', {}, () => { ok = true; }); return ok; })).toBe(true);
  await app.evaluate(() => { $('modal-retorno').hidden = true; openProdutor('z3'); $('ficha-acesso').open = true; });
  await app.locator('#ficha-estou-aqui').click();
  await expect(app.locator('#dialogo-msg')).toContainText('já tem uma localização');
  await app.locator('#dialogo-cancelar').click();
  await expect(app.locator('#modal-local')).toBeHidden();
});

test('como chegar e mandar localização; nada disso no PDF', async ({ app }) => {
  await jsPDF(app);
  await entrarDemo(app);
  await semear(app);
  await app.evaluate(() => { window.__abriu = []; window.open = u => { window.__abriu.push(u); return {}; }; openProdutor('z3'); });
  await app.locator('#produtor-chegar').click();
  expect(decodeURIComponent(await app.locator('#cg-google').getAttribute('href'))).toContain('destination=Depois da igreja, Linha Um, Seara');
  expect(await app.locator('#cg-waze').getAttribute('href')).toContain('waze.com/ul?q=');
  await app.locator('#cg-mandar').click();
  const t = decodeURIComponent(await app.evaluate(() => __abriu[0]));
  expect(t).toContain('Referência: Depois da igreja');
  expect(t).toContain('Acesso: Cachorro solto');
  expect(t).not.toMatch(/R\$|revis|venda|custo|05:30/i);
  expect(await app.evaluate(() => linksChegar(produtorPorId('z1')).waze)).toContain('ll=-27.15,-52.31');
  // foto da entrada no cadastro, mostrada na ficha
  await app.evaluate(() => { abrirEditarProdutor('z3'); const c = document.createElement('canvas'); c.width = 40; c.height = 30; const u = c.toDataURL('image/jpeg'); fotosForm.push({ id: 'fe1', full: u, mini: u, w: 40, h: 30, nova: true }); renderFotosForm(); });
  await app.locator('#produtor-save').click();
  await expect(app.locator('#modal-produtor')).toBeHidden();
  await app.evaluate(() => { $('ficha-acesso').open = true; });
  await expect(app.locator('#ficha-acesso-foto')).toBeVisible();
  expect(await app.evaluate(() => { const p = produtorPorId('z3'); return [p.fotoEntrada.id, p.avisosAcesso, p.horariosOrdenha.length, p.linha]; })).toEqual(['fe1', 'Cachorro solto', 2, 'Linha Um']);
  await app.evaluate(() => { window.__textos = []; const orig = registrarFontePdf; window.registrarFontePdf = d => { const x = orig(d), f = x.text; x.text = function (s) { window.__textos.push([].concat(s).join(' ')); return f.apply(this, arguments); }; return x; }; });
  await app.evaluate(async () => { const v = { id: 'x', numero: 1, status: 'concluida', tipo: 'visita', categoria: 'ordenha', data: todayISO(), descricao: 'ok', pecas: [], total: 0 }; await gerarPdfOS(v, 'z3', null); });
  expect(await app.evaluate(() => __textos.join('|'))).not.toMatch(/Cachorro|05:30|Depois da igreja/);
});

test('mapa abre sem erro, com os pinos, os filtros e a lista sem localização', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  await app.evaluate(() => document.querySelector('.tab[data-tab=mais]').click());
  await app.locator('#mais-mapa').click();
  await expect(app.locator('#mp-mapa .mp-pino')).toHaveCount(2);
  await expect(app.locator('#mp-mapa .mp-pino.ruim')).toHaveCount(1);
  await expect(app.locator('#mp-mapa .mp-pino.atencao')).toHaveCount(1);
  await expect(app.locator('#mp-mapa .leaflet-control-attribution')).toContainText('OpenStreetMap');
  await app.evaluate(() => { $('mp-sem').open = true; });
  await expect(app.locator('#mp-sem-lista .prev-linha', { hasText: 'Linha Um · Seara (1)' })).toBeVisible();
  // tocar no pino
  await app.locator('#mp-mapa .leaflet-marker-icon[title*="Alfredo"]').click();
  await expect(app.locator('.mp-pop')).toContainText('Revisão vencida');
  await app.locator('.mp-pop').getByText('Agendar').click();
  await expect(app.locator('#modal-agendar')).toBeVisible();
  await app.locator('#ag-cancelar').click();
  await app.locator('#mp-ativ').selectOption('aves');
  await expect(app.locator('#mp-mapa .mp-pino')).toHaveCount(0);
  await app.locator('#mp-ativ').selectOption('');
  expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // sem internet: avisa e mostra a lista por linha
  await app.context().setOffline(true);
  await expect(app.locator('#mp-aviso')).toContainText('Sem internet');
  await expect(app.locator('#mp-mapa')).toBeHidden();
  await expect(app.locator('#mp-por-linha')).toContainText('Alfredo Zonta');
  await app.context().setOffline(false);
  await expect(app.locator('#mp-mapa')).toBeVisible();
});

test('rota do dia: pela distância, km aproximado, 9 paradas por vez e arrastar', async ({ app }) => {
  await gps(app);
  await entrarDemo(app);
  await app.evaluate(() => {
    for (let i = 0; i < 12; i++) gravar('set', 'produtores/r' + i, { nome: 'Rota ' + i, cidade: 'Seara', linha: 'Linha ' + i, atividades: ['leite'], lat: -27.2 - (12 - i) * 0.01, lng: -52.4, criadoEm: 1 });
    rota = { data: todayISO(), paradas: Array.from({ length: 12 }, (_, i) => 'r' + i), feitas: [], ordem: '' };
    salvarRota();
  });
  await app.waitForFunction(() => produtores.filter(p => /^r\d+$/.test(p.id)).length === 12 && rota.paradas.length === 12);
  await app.evaluate(() => abrirRota());   // com o GPS liberado, já abre na ordem da distância
  await app.waitForFunction(() => rota.ordem === 'perto');
  expect(await app.evaluate(() => rota.paradas.slice(0, 3))).toEqual(['r11', 'r10', 'r9']);
  await expect(app.locator('#rota-km')).toContainText('km aprox.');
  await expect(app.locator('#rota-lista .rota-trecho').first()).toHaveText('1,4 km aprox.');
  const l = app.locator('#rota-google-tudo a');
  await expect(l).toHaveText(['Google Maps: paradas 1 a 9', 'Google Maps: paradas 10 a 12']);
  expect(decodeURIComponent(await l.nth(1).getAttribute('href'))).toContain('origin=-27.29');
  // arrastar a primeira para baixo da segunda
  const pega = app.locator('#rota-lista .rota-item').first().locator('.rota-pega');
  await pega.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await app.waitForTimeout(300);
  const a = await pega.boundingBox(), b = await app.locator('#rota-lista .rota-item').nth(1).boundingBox();
  await app.mouse.move(a.x + 20, a.y + 20); await app.mouse.down(); await app.mouse.move(a.x + 20, b.y + b.height * 0.6, { steps: 6 }); await app.mouse.move(a.x + 20, b.y + b.height * 0.8, { steps: 3 }); await app.mouse.up();
  await app.waitForFunction(() => rota.ordem === 'manual');
  expect(await app.evaluate(() => rota.paradas.slice(0, 2))).toEqual(['r10', 'r11']);
  expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('técnico da linha e dia da região são sugeridos', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  const dia = await app.evaluate(() => { const d = addDaysISO(todayISO(), 3); gravarRegioes({ ...cfgDaLista(), dias: { [viewerId]: { [diaSemanaISO(d)]: 'Seara' } } }); return d; });
  await app.evaluate(() => { const c = cfgDaLista(); c.cidades.find(x => x.nome === 'Seara').linhas.find(l => l.nome === 'Linha Um').tecnicoId = tecnicosManut()[0].id; gravarRegioes(c); });
  expect(await app.evaluate(() => [tecnicoDaLinha(produtorPorId('z1')) === tecnicosManut()[0].id, tecnicoDaLinha(produtorPorId('z4'))])).toEqual([true, null]);
  expect(await app.evaluate(() => proximoDiaDaRegiao(produtorPorId('z1'), viewerId))).toBe(dia);
  // chamado novo da linha
  await app.evaluate(() => abrirChamado({ produtorId: 'z1', motivo: 'teste' }));
  await expect(app.locator('#ch-tec-field')).toBeVisible();
  await app.locator('#ch-salvar').click();
  await app.locator('#dialogo-ok').click();
  expect(await app.evaluate(() => ordensIndice.find(o => o.produtorId === 'z1' && o.status === 'aberta').tecnicoId === tecnicosManut()[0].id)).toBe(true);
  // marcar dia: o chip do dia da região
  await app.evaluate(() => abrirAgendar({ produtorId: 'z1', fixo: true, tecnicoId: viewerId }));
  const chip = app.locator('#ag-quando .ag-regiao');
  await expect(chip).toContainText('Dia de Seara');
  await chip.click();
  expect(await app.evaluate(() => ag.data)).toBe(dia);
  // a semana sugerida põe a linha no dia da região (se for dia de trabalho) ou junta a linha em outro dia
  const r = await app.evaluate(d => { const s = montarSugestao(viewerId), dias = s.dias.filter(y => y.itens.some(i => /^z[12]$/.test(i.p.id))); return { n: dias.length, noDia: dias.some(y => y.data === d), temDia: s.dias.some(y => y.data === d) }; }, dia);
  expect(r.n).toBe(1);
});
