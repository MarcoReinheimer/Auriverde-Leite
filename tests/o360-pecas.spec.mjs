// Ordenha360: peças com várias opções, quantidade pelos conjuntos, peça pendente com OS de volta, orçamento pela tarefa e cadastro com linha
import { test, expect, entrarDemo, jsPDF } from './ajuda.mjs';
import { readFileSync } from 'node:fs';

const EXEMPLO = JSON.parse(readFileSync(new URL('./ordenha360-aurora-exemplo.json', import.meta.url), 'utf8'));
const ID1 = 'o360_90001_20261118', ID2 = 'o360_90002_20261117';
const PECAS = { tetA: ['Teteira silicone A', 30], tetB: ['Teteira borracha B', 20], regua: ['Regulador de vácuo servo-assistido', 800], repA: ['Kit reparo pulsador A', 50], repB: ['Reparo de pulsador B', 40], mcl: ['Mangueira curta de leite', 5], mll: ['Mangueira de leite 14 mm', 9] };
async function comecar(app, o) {
  await entrarDemo(app, o);
  await app.evaluate(async P => {
    for (const [id, [descricao, preco]] of Object.entries(P)) await dbBruto.doc('pecas/' + id).set({ descricao, codigo: id.toUpperCase(), preco, unidade: 'un', categoria: 'ordenha', origem: 'Teste', criadoEm: 1 });
    gravar('set', 'produtores/ex1', { nome: 'Produtor Exemplo Um', cidade: 'Cidade Exemplo A', linha: 'Linha A', codigoAurora: '90001', atividades: ['leite'], criadoEm: 1 });
    gravar('set', 'produtores/ex2', { nome: 'Produtor Exemplo Dois', cidade: 'Cidade Exemplo B', linha: 'Linha B', codigoAurora: '90002', atividades: ['leite'], criadoEm: 1 });
  }, PECAS);
  await app.waitForFunction(() => ordensConfiavel && produtores.filter(p => /^ex\d/.test(p.id)).length === 2 && pecasCatalogo.some(p => p.id === 'mll'));
  await app.evaluate(() => carregarCatalogo());
}
async function previa(app, d = EXEMPLO) {
  await app.evaluate(d => { abrirAdmin(); $('adm-sec-o360').open = true; o3Previa(d); }, d);
  await expect(app.locator('#o3i-lista .o3i-card')).toHaveCount(d.relatorios.length);
  await expect(app.locator('#o3i-lista .o3-peca').first()).toBeVisible();
}
async function importar(app) {
  await previa(app);
  await app.locator('#o3i-importar').click();
  await app.locator('#dialogo-ok').click();
  await app.waitForFunction(() => ordensIndice.filter(o => o.ordenha360).length === 2);
}
async function abrirOS(app, pid, id) {
  await app.evaluate(p => openProdutor(p, { aba: 'visitas' }), pid);
  await app.waitForFunction(id => visitasConfiavel && visitas.some(v => v.id === id), id);
  await app.evaluate(id => concluirOSNoForm(visitas.find(v => v.id === id)), id);
  await expect(app.locator('#os-sec-o360')).toBeVisible();
  await app.evaluate(() => { OS_DOBRAS.forEach(d => abrirDobraOS(d[0])); osAssinaturaAtual = 'data:image/png;base64,iVBORw0KGgo='; $('visita-desc').value = 'Feito'; $('visita-data').value = addDaysISO(todayISO(), -1); });
}
const doc = (app, pid, id) => app.evaluate(([p, i]) => lerDocumento('produtores/' + p + '/visitas/' + i), [pid, id]);
const esperarDialogo = async (app, t, ok = true) => { await expect(app.locator('#dialogo-msg')).toContainText(t); await app.locator(ok ? '#dialogo-ok' : '#dialogo-cancelar').click(); };
const fecharDepois = app => app.evaluate(() => { document.querySelectorAll('.modal-backdrop').forEach(m => { if (m.id !== 'dialogo') m.hidden = true; }); });

test('peça com várias opções: escolhe na prévia, o app lembra e dá para mudar na Administração', async ({ app }) => {
  await comecar(app);
  await previa(app);
  const c = app.locator('#o3i-lista .o3i-card').nth(0), tet = c.locator('.o3-peca[data-k=teteira]');
  await expect(tet).toContainText('8 × Teteiras');            // 4 × 2 conjuntos
  await expect(tet).toContainText('Tem 2 parecidas');
  await expect(c.locator('.o3-peca[data-k="valvula tip top"]')).toContainText('sem preço — conferir');
  await expect(app.locator('#o3i-lista .o3i-card').nth(1).locator('.o3-peca', { hasText: 'Regulador' })).toContainText('Trocar');   // só uma no catálogo: já vem
  await tet.getByText('Escolher peça').click();
  await expect(app.locator('#ct-titulo')).toHaveText('Escolher peça: Teteiras');
  await expect(app.locator('#ct-lista .pe-item:not(.avulsa)')).toHaveCount(2);
  expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await app.locator('#ct-lista .pe-item', { hasText: 'Teteira borracha B' }).click();
  await expect(tet).toContainText('Teteira borracha B');
  await expect(app.locator('#o3i-lista .o3i-card').nth(1).locator('.o3-peca[data-k=teteira]')).toContainText('lembrada');   // o outro relatório já usa
  await app.locator('#o3i-cancelar').click();
  // na próxima importação já vem certo
  await previa(app);
  await expect(tet).toContainText('Teteira borracha B');
  await expect(tet).toContainText('lembrada');
  await app.locator('#o3i-cancelar').click();
  // Administração → Ordenha360
  const l = app.locator('#o3-pecas .o3-peca[data-k=teteira]');
  await expect(l).toContainText('Teteira borracha B');
  await l.getByText('Trocar').click();
  await app.locator('#ct-lista .pe-item', { hasText: 'Teteira silicone A' }).click();
  await expect(l).toContainText('Teteira silicone A');
  expect(await app.evaluate(() => [o3PecasCfg.teteira.catId, o3Achar('TETEIRAS').x.id])).toEqual(['tetA', 'tetA']);
  await importar(app);
  const d = await doc(app, 'ex2', ID2), t = d.pecas.find(p => p.catId === 'tetA');
  expect([t.qtd, t.o360]).toEqual([12, ['Teteiras']]);
  expect(t.valor).toBeCloseTo(12 * t.precoUnit, 2);
  expect(t.precoUnit).toBeGreaterThan(0);
  await app.evaluate(() => { abrirAdmin(); $('adm-sec-o360').open = true; });
  await l.getByText('Tirar').click();
  await expect(l).toContainText('Ainda não escolhida');
});

test('a peça esquecida não volta, e quem não é Administrador não grava a escolha', async ({ app }) => {
  await comecar(app);
  expect(await app.evaluate(() => { aplicarO3Pecas({ id: 'o360Pecas', pecas: { teteira: null, 'copo coletor': { nome: 'Copo coletor', catId: 'x' } } }); return Object.keys(o3PecasCfg); })).toEqual(['copo coletor']);
  expect(await app.evaluate(() => { acesso.admin = false; o3PecasCfg = {}; o3Lembrar('Teteiras', catCache.porId.get('tetA')); return o3PecasCfg; })).toEqual({});
});

test('quantidade pelo número de conjuntos e pelos pulsadores citados', async ({ app }) => {
  await comecar(app);
  const q = await app.evaluate(() => {
    const x = (conjuntos, n) => ({ antes: { conjuntos, pulsadores: Array.from({ length: n }, (_, i) => ({ n: i + 1 })) } });
    const c = id => catCache.porId.get(id);
    return {
      tet: o3Qtd('Teteiras', null, x(6, 6), ['Trocar teteiras']), curta: o3Qtd('Mangueira curta de leite', null, x(3, 3), []), pulso: o3Qtd('Mangueira de pulso', null, x(3, 3), []), leite: o3Qtd('Mangueira de leite', null, x(3, 3), []),
      leiteCurta: o3Qtd('Mangueira de leite', c('mcl'), x(3, 3), []), leiteLonga: o3Qtd('Mangueira de leite', c('mll'), x(3, 3), []), vacuo: o3Qtd('Mangueira de vácuo', null, x(3, 3), ['Trocar mangueiras']),
      rep1: o3Qtd('Reparo do pulsador', null, x(4, 4), ['Revisão do pulsador 1 (Limp 4,7%, perto de 5%)']), rep2: o3Qtd('Reparo do pulsador', null, x(4, 4), ['Revisar os pulsadores 1 e 3']), rep4: o3Qtd('Reparo do pulsador', null, x(6, 6), ['Pulsadores 2 a 5']), soma: o3Qtd('Reparo do pulsador', null, x(4, 4), ['Pulsador 1', 'Pulsador 4']),
      base: o3Qtd('Borracha da base do pulsador', null, x(2, 2), ['Trocar as borrachas das bases dos pulsadores']), copo: o3Qtd('Copo coletor', null, x(2, 2), ['Trocar o copo coletor rachado']), valv: o3Qtd('Válvula tip top', null, x(3, 3), ['Conferir as válvulas']), semConj: o3Qtd('Teteiras', null, x(null, 0), [])
    };
  });
  expect(q).toEqual({ tet: 24, curta: 12, pulso: 12, leite: 1, leiteCurta: 12, leiteLonga: 1, vacuo: 1, rep1: 1, rep2: 2, rep4: 4, soma: 2, base: 2, copo: 1, valv: 1, semConj: 1 });
  await importar(app);
  const d = await doc(app, 'ex1', ID1), por = n => d.pecas.find(p => p.o360[0] === n).qtd;
  expect([por('Teteiras'), por('Reparo do pulsador'), por('Borracha da base do pulsador'), por('Copo coletor'), por('Válvula tip top')]).toEqual([8, 1, 2, 1, 1]);
});

test('na OS: aviso sem preço, escolher a peça, e não conclui com R$ 0,00 sem confirmar', async ({ app }) => {
  await comecar(app);
  await importar(app);
  await abrirOS(app, 'ex1', ID1);
  const peca = n => app.locator('#os-pecas-lista .os-peca').filter({ has: app.locator('[aria-label="Escolher peça: ' + n + '"]') });
  await expect(peca('Teteiras').locator('.o3-sempreco')).toBeVisible();
  await peca('Teteiras').getByText('Escolher peça').click();
  await app.locator('#ct-lista .pe-item', { hasText: 'Teteira silicone A' }).click();
  expect(await app.evaluate(() => { const x = osPecas.find(y => y.catId === 'tetA'); return [x.qtd, x.valor > 0, !!x.avulsa, x.o360]; })).toEqual([8, true, false, ['Teteiras']]);
  // digitar o preço tira o aviso
  await expect(peca('Copo coletor').locator('.o3-sempreco')).toBeVisible();
  await peca('Copo coletor').locator('.pu').fill('90');
  await expect(peca('Copo coletor').locator('.o3-sempreco')).toBeHidden();
  expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const t = app.locator('#o3-tarefas .o3-tarefa');
  for (let i = 0; i < 8; i++) await t.nth(i).getByText('Arrumado', { exact: true }).click();
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#dialogo-msg')).toContainText('Válvula tip top');
  await expect(app.locator('#dialogo-msg')).not.toContainText('Teteira');
  await esperarDialogo(app, 'Sem preço (R$ 0,00)', false);
  await expect(app.locator('#modal-visita')).toBeVisible();
  expect((await doc(app, 'ex1', ID1)).status).not.toBe('concluida');
  await app.locator('#visita-concluir').click();
  await esperarDialogo(app, 'Sem preço (R$ 0,00)');
  await esperarDialogo(app, 'Gerar o relatório de retorno', false);
  expect((await doc(app, 'ex1', ID1)).status).toBe('concluida');
  expect(await app.evaluate(() => ordensIndice.filter(o => o.ordenha360 && o.ordenha360.volta).length)).toBe(0);
});

test('peça pendente: cria a OS de volta com as peças, e concluir a volta fecha a tarefa da original', async ({ app }) => {
  await jsPDF(app);
  await comecar(app);
  await app.evaluate(() => { o3Lembrar('Teteiras', catCache.porId.get('tetB')); });
  await importar(app);
  await abrirOS(app, 'ex2', ID2);
  const t = app.locator('#o3-tarefas .o3-tarefa');
  for (let i = 0; i < 6; i++) await t.nth(i).getByText('Arrumado', { exact: true }).click();
  await t.nth(2).getByText('Peça pendente').click();                 // Trocar teteiras
  await t.nth(2).locator('input').fill('chega na sexta');
  await app.locator('#visita-concluir').click();
  await esperarDialogo(app, 'Sem preço');
  await esperarDialogo(app, 'Gerar o relatório de retorno', false);
  const V = 'vt_' + ID2 + '_t3';
  await app.waitForFunction(id => ordensIndice.some(o => o.id === id), V);
  await fecharDepois(app);
  const r = await app.evaluate(async ([o, v]) => {
    const a = await lerDocumento('produtores/ex2/visitas/' + o), b = await lerDocumento('produtores/ex2/visitas/' + v), venda = vendasTodas.find(x => x.osId === o);
    return { orig: [a.status, a.ordenha360.tarefas[2].sit, a.ordenha360.tarefas[2].voltaId, a.pecas.some(p => p.catId === 'tetB')], venda: venda ? venda.itens.some(i => /Teteira/.test(i.produto)) : false,
      volta: [b.status, b.categoria, b.motivo, b.prazoAurora, b.retornoDe, b.ordenha360.volta.os, b.ordenha360.tarefas.length, b.ordenha360.tarefas[0].sit], pecas: b.pecas.map(p => [p.catId, p.qtd]), numeros: [a.numero !== b.numero, b.numero > 0],
      agendar: paraAgendar().itens.some(x => x.o && x.o.id === v), tag: OS_EXTRAS.flatMap(m => m.resumo ? m.resumo(ordensIndice.find(x => x.id === v)) : []).map(x => x.txt).join(), n: o3Numeros(o3Todas().filter(x => x.produtorId === 'ex2')), relatorios: o3Todas().length };
  }, [ID2, V]);
  expect(r.orig).toEqual(['concluida', 'pendente', V, false]);
  expect(r.venda).toBe(false);                                         // a peça que ficou para a volta não é cobrada agora
  expect(r.volta).toEqual(['aberta', 'ordenha', 'Voltar: Trocar teteiras (chega na sexta)', '2026-12-17', ID2, ID2, 1, '']);
  expect(r.pecas).toEqual([['tetB', 12]]);
  expect(r.numeros).toEqual([true, true]);
  expect([r.agendar, r.relatorios]).toEqual([true, 2]);
  expect(r.tag).toContain('Ordenha360 · Aurora');
  expect([r.n.resol, r.n.pend]).toEqual([0, 1]);
  // o painel mostra a volta no que falta
  await app.evaluate(() => abrirO360());
  await expect(app.locator('#o3p-faltam')).toContainText('Voltar: Trocar teteiras');
  // concluir de novo não cria outra
  await abrirOS(app, 'ex2', ID2);
  await expect(t.nth(2)).toContainText('OS de volta:');
  await app.evaluate(() => { osStatus = 'concluida'; salvarOSDoForm(); });
  await app.waitForFunction(() => $('modal-visita').hidden);
  expect(await app.evaluate(() => ordensIndice.filter(o => o.ordenha360 && o.ordenha360.volta).length)).toBe(1);
  await fecharDepois(app);
  // conclui a volta
  await abrirOS(app, 'ex2', V);
  await expect(t).toHaveCount(1);
  await app.locator('#visita-concluir').click();
  await esperarDialogo(app, 'marcar 1 tarefa da Aurora');
  await t.nth(0).getByText('Arrumado', { exact: true }).click();
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#dialogo-msg')).toHaveText('Gerar o retorno complementar para a Aurora?');
  await app.evaluate(() => { window.__textos = []; const orig = registrarFontePdf; window.registrarFontePdf = d => { const x = orig(d), f = x.text; x.text = function (s) { window.__textos.push([].concat(s).join(' ')); return f.apply(this, arguments); }; return x; }; });
  await app.locator('#dialogo-ok').click();
  await expect(app.locator('#op-titulo')).toHaveText('Retorno complementar para a Aurora');
  const pdf = await app.evaluate(() => __textos.join('|'));
  for (const s of ['Retorno complementar para a Aurora', 'volta da OS', 'Trocar teteiras', 'Arrumado', '90002']) expect(pdf).toContain(s);
  for (const s of ['egulador', 'tip top', 'Ficou com o produtor', 'Medições']) expect(pdf).not.toContain(s);   // só o que foi feito na volta
  expect(pdf).not.toMatch(/R\$|custo|margem|comiss|pre[çc]o/i);
  await app.locator('#op-fechar').click();
  await fecharDepois(app);
  const f = await app.evaluate(async o => { const a = await lerDocumento('produtores/ex2/visitas/' + o); return [a.ordenha360.tarefas[2].sit, a.ordenha360.tarefas[0].sit, o3Numeros(o3Todas().filter(x => x.produtorId === 'ex2'))]; }, ID2);
  expect(f.slice(0, 2)).toEqual(['arrumado', 'arrumado']);
  expect([f[2].resol, f[2].pend]).toEqual([1, 0]);
  expect(await app.evaluate(() => vendasTodas.some(v => /^os_vt_/.test(v.id) && v.itens.some(i => /Teteira/.test(i.produto))))).toBe(true);
  // a original ganha o botão do complementar
  await app.evaluate(() => openProdutor('ex2', { aba: 'visitas' }));
  const cartao = app.locator('#visita-list [data-os="' + ID2 + '"]');
  await expect(cartao.getByText('Retorno complementar para a Aurora')).toBeVisible();
  await expect(cartao).toContainText('Peça pendente: OS');
  // a volta reaberta devolve a tarefa para pendente
  expect(await app.evaluate(([o, v]) => { const x = ordensIndice.find(y => y.id === v); gravarOS('ex2', v, { ...x, status: 'andamento' }, { status: 'andamento' }); return ordensIndice.find(y => y.id === o).ordenha360.tarefas[2].sit; }, [ID2, V])).toBe('pendente');
});

test('volta que fica pendente de novo: cria outra, e a última fecha a primeira', async ({ app }) => {
  await comecar(app);
  await importar(app);
  const r = await app.evaluate(async id => {
    const base = () => ordensIndice.find(o => o.id === id);
    const fim = async (osId, sit) => { const o = ordensIndice.find(x => x.id === osId), d = { ...o.ordenha360, tarefas: o.ordenha360.tarefas.map((t, i) => ({ ...t, sit: i ? 'arrumado' : sit, ...(sit === 'pendente' && !i ? { voltaId: 'vt_' + osId + '_t1' } : {}) })) }, m = { status: 'concluida', concluidaEm: Date.now(), ordenha360: d };
      await gravarOS('ex2', osId, { ...o, ...m }, m); if (sit === 'pendente') o3CriarVoltas('ex2', { ...o, ...m, id: osId }, [{ t: { ...d.tarefas[0], sit: 'pendente' }, id: 'vt_' + osId + '_t1', pecas: [] }]); };
    const n = () => { const x = o3Numeros([base()]); return [x.resol, x.pend]; };
    await fim(id, 'pendente'); const a = n();
    await fim('vt_' + id + '_t1', 'pendente'); const b = n(), abertas = o3VoltasAbertas(base()).map(o => o.id);
    await fim('vt_vt_' + id + '_t1_t1', 'arrumado'); const c = n();
    return { a, b, abertas, c, sit: base().ordenha360.tarefas[0].sit };
  }, ID2);
  expect(r).toEqual({ a: [0, 1], b: [0, 1], abertas: ['vt_vt_' + ID2 + '_t1_t1'], c: [1, 0], sit: 'arrumado' });
});

test('a OS já importada antes (sem os campos novos) continua funcionando', async ({ app }) => {
  await comecar(app);
  await app.evaluate(async () => {
    const t = (id, texto, pecas) => ({ id, texto, pecas, sit: '', obs: '' });
    await gravarOS('ex1', 'o360_90001_20260901', { numero: 700, status: 'aberta', tipo: 'corretiva', categoria: 'ordenha', atividade: 'leite', data: todayISO(), motivo: 'Avaliação Aurora', urgencia: 'normal', equipamentos: [], equipamentosNomes: {}, fotos: [], maoDeObra: 0, totalPecas: 10, total: 10,
      pecas: [{ pecaId: null, catId: null, descricao: 'Teteiras', unidade: 'un', qtd: 1, precoUnit: 0, valor: 0, avulsa: true, custoUnit: 0, margem: 17 }, { pecaId: null, catId: null, descricao: 'Óleo do técnico', unidade: 'un', qtd: 1, precoUnit: 10, valor: 10, avulsa: true, custoUnit: 0, margem: 17 }],
      prazoAurora: '', ordenha360: { codigo: '90001', dataAvaliacao: '2026-09-01', prazo: '', antes: { conjuntos: 2 }, tarefas: [t('t1', 'Trocar teteiras', ['Teteiras']), t('t2', 'Medir a bomba', [])], doProdutor: [], alertas: [], folhas: [], depois: {} }, criadoEm: 1 });
  });
  await abrirOS(app, 'ex1', 'o360_90001_20260901');
  await expect(app.locator('#os-pecas-lista [aria-label="Escolher peça: Teteiras"]')).toBeVisible();
  expect(await app.evaluate(() => osPecas.map(p => [p.qtd, p.valor]))).toEqual([[1, 0], [1, 10]]);   // nada recalculado ao abrir
  const t = app.locator('#o3-tarefas .o3-tarefa');
  await t.nth(0).getByText('Peça pendente').click();
  await t.nth(1).getByText('Arrumado', { exact: true }).click();
  await app.locator('#visita-concluir').click();
  await esperarDialogo(app, 'Gerar o relatório de retorno', false);
  const r = await app.evaluate(async () => { const a = await lerDocumento('produtores/ex1/visitas/o360_90001_20260901'), b = await lerDocumento('produtores/ex1/visitas/vt_o360_90001_20260901_t1'); return [a.status, a.pecas.map(p => p.descricao), b.pecas.map(p => p.descricao)]; });
  expect(r).toEqual(['concluida', ['Óleo do técnico'], ['Teteiras']]);
});

test('orçamento pela tarefa: já vem com a peça, a tarefa mostra o número e a peça não é cobrada duas vezes', async ({ app }) => {
  await comecar(app);
  await importar(app);
  await abrirOS(app, 'ex2', ID2);
  const t = app.locator('#o3-tarefas .o3-tarefa');
  await t.nth(0).getByText('Arrumado', { exact: true }).click();
  await t.nth(0).getByText('Fazer orçamento').click();
  await expect(app.locator('#view-venda-form')).toBeVisible();
  await expect(app.locator('#venda-form-titulo')).toHaveText('Novo orçamento');
  const i = await app.evaluate(() => [vendaProdutorId, formItens.length, formItens[0].produto, formItens[0].quantidade, formItens[0].precoUnit > 0, 'o360' in formItens[0]]);
  expect(i).toEqual(['ex2', 1, 'Regulador de vácuo servo-assistido (REGUA)', 1, true, false]);
  expect((await doc(app, 'ex2', ID2)).ordenha360.tarefas[0].sit).toBe('arrumado');   // o que já estava marcado foi guardado
  await app.locator('#venda-salvar').click();
  await expect(app.locator('#view-orcamento')).toBeVisible();
  const n = await app.evaluate(id => { const o = orcamentosTodos.find(x => x.o360 && x.o360.osId === id); return [o.numero, o.produtorId, o.o360.tarefa]; }, ID2);
  expect(n.slice(1)).toEqual(['ex2', 't1']);
  await abrirOS(app, 'ex2', ID2);
  await expect(t.nth(0)).toContainText('Orçamento nº ' + n[0]);
  await expect(t.nth(1)).toContainText('Fazer orçamento');
  expect(await app.evaluate(() => { const t = o3F.tarefas[0]; return [t.orcNumero > 0, !!t.orcId]; })).toEqual([true, true]);
  for (let k = 1; k < 6; k++) await t.nth(k).getByText('Arrumado', { exact: true }).click();
  await app.locator('#visita-concluir').click();
  await esperarDialogo(app, 'já estão em orçamento: Regulador de vácuo servo-assistido');
  await esperarDialogo(app, 'Sem preço');
  await esperarDialogo(app, 'Gerar o relatório de retorno', false);
  expect(await app.evaluate(id => { const x = vendasTodas.find(y => y.osId === id); return x ? x.itens.map(i => i.produto).join('|') : ''; }, ID2)).not.toContain('Regulador');
});

test('sem permissão de vender não aparece "Fazer orçamento"', async ({ app }) => {
  await comecar(app);
  await importar(app);
  await app.evaluate(() => { const o = nivel; nivel = m => m === 'vendas' ? 1 : o(m); });
  await abrirOS(app, 'ex2', ID2);
  await expect(app.locator('#o3-tarefas .o3-tarefa')).toHaveCount(6);
  await expect(app.locator('#o3-tarefas').getByText('Fazer orçamento')).toHaveCount(0);
});

test('"+ Cadastrar" da importação pede a linha, com as linhas da cidade', async ({ app }) => {
  await comecar(app);
  await app.evaluate(() => { gravar('set', 'produtores/ex4', { nome: 'Vizinho', cidade: 'Cidade Exemplo C', linha: 'Linha Pronta', atividades: ['leite'], criadoEm: 1 }); });
  await previa(app, { ...EXEMPLO, relatorios: [{ ...EXEMPLO.relatorios[0], codigoAurora: '90077', produtor: 'Novo da Aurora', municipio: 'CIDADE EXEMPLO C' }] });
  const c = app.locator('#o3i-lista .o3i-card').first();
  await c.getByText('+ Cadastrar').click();
  await expect(app.locator('#cr-cidade')).toHaveValue('Cidade Exemplo C');
  expect(await app.locator('#cr-linha option').allTextContents()).toContain('Linha Pronta');
  await app.locator('#cr-salvar').click();
  await esperarDialogo(app, 'Falta a linha', false);               // "Escolher a linha"
  await expect(app.locator('#modal-cadastro-rapido')).toBeVisible();
  await app.locator('#cr-linha').selectOption('Linha Pronta');
  await app.locator('#cr-salvar').click();
  await expect(c).toContainText('escolhido por você');
  expect(await app.evaluate(() => { const p = produtores.find(x => x.nome === 'Novo da Aurora'); return [p.linha, p.cidade, p.codigoAurora]; })).toEqual(['Linha Pronta', 'Cidade Exemplo C', '90077']);
  await app.locator('#o3i-importar').click();
  await app.locator('#dialogo-ok').click();
  // já cai no "Montar o dia da linha"
  await app.evaluate(() => abrirMontar(chaveLinha(produtores.find(x => x.nome === 'Novo da Aurora')).chave));
  await expect(app.locator('#ml-lista')).toContainText('Novo da Aurora');
});
