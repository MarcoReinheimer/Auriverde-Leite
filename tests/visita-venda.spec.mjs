// Visita de venda: criar pelos 3 caminhos, os 4 resultados, fora da manutenção, números de vendas, linha, TV e permissão
import { test, expect, entrarDemo, escolherProdutor, janelaPorCima } from './ajuda.mjs';

const SEM_CUSTO = /custo|margem|lucro|comiss/i;
const visita = app => app.evaluate(() => ordensIndice.filter(ehVV).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0))[0]);
const cabe = app => app.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.modal-backdrop')].filter(m => !m.hidden).every(m => { const c = m.firstElementChild; return c.scrollWidth <= c.clientWidth + 2; }));
// visita em andamento com dois produtos do catálogo
const emAndamento = async (app, extra = {}) => {
  await app.evaluate(async extra => {
    await carregarCatalogo();
    const prod = re => { const x = catCache.itens.find(i => re.test(i.descricao)); return { catId: x.id, pecaId: x.pecaId || null, descricao: nomeItemCatalogo(x), codigo: x.codigo || '', qtd: 1 }; };
    const c = { status: 'andamento', agendadaPara: todayISO(), horaInicio: '08:00', categoria: '', atividade: 'leite', tecnicoId: viewerId, motivo: 'Visita de venda', visitaVenda: { objetivo: 'demo', produtos: [prod(/CANZIL/), prod(/BEBEDOURO/)], orcamentoId: null, obs: 'gostou', resultado: null }, ...extra };
    abrirVV(vvNova(extra.pid || produtores[0].id, c, extra.id || 'vv_t1'));
  }, extra);
  await expect(app.locator('#modal-vv')).toBeVisible();
  await expect(app.locator('#vv-produtos .vv-prod')).toHaveCount(2);
};
// as permissões da pessoa da demonstração
const perm = (app, p) => app.evaluate(p => { Object.assign(acesso.perm, p); aplicarPermissoesNaTela(); renderHomeManut(); }, p);
const fecharTudo = app => app.evaluate(() => document.querySelectorAll('.modal-backdrop').forEach(m => { m.hidden = true; }));
const res = (app, r) => app.locator('#vv-res [data-r=' + r + ']').click();
const numerosManut = app => app.evaluate(() => {
  const p = painelManut(), d = (document.body.dataset.view = 'painel', $('pn-tec').value = '', dadosPainel());
  return JSON.stringify([p.atrasadas.length, p.esquecidas.length, p.hoje.length, p.semana.length, p.chamados.length, p.concluidasHoje, osVisiveis().length, d.conc, d.abertas, d.atrasadas, d.porTipo.map(x => [x.k, x.n]), d.atencao.length,
    planoGeral().map(x => [x.plano.vencidas, x.plano.breve]), produtores.map(x => [x.ultimaVisitaData, x.proximaRevisao])]);
});

test('cria pela aba Venda: objetivo, produto sem custo, marcar dia', async ({ app }) => {
  await entrarDemo(app);
  await app.locator('.tab[data-tab=venda]').click();
  expect(await cabe(app)).toBe(true);
  await app.locator('#va-visita').click();
  expect(await janelaPorCima(app)).toBe('modal-vv');
  await escolherProdutor(app, '#vv-prod-busca', '#vv-prod-lista', 'Adriana');
  await app.locator('#vv-modo [data-m=dia]').click();
  await app.locator('#vv-quando .os-chip', { hasText: 'Amanhã' }).click();
  await app.locator('#vv-periodo .os-chip', { hasText: 'Tarde' }).click();
  await app.locator('#vv-objetivo .os-chip', { hasText: 'Demonstração' }).click();
  await app.locator('#vv-add').click();
  await app.locator('#ct-busca').fill('canzil');
  await expect(app.locator('#ct-lista')).not.toContainText(SEM_CUSTO);
  await app.locator('#ct-lista .pe-item', { hasText: /canzil teste/i }).first().click();
  await app.locator('#vv-obs').fill('quer ver funcionando');
  expect(await cabe(app)).toBe(true);
  for (const s of ['#os-pecas-lista', '#os-assin-pad', '#os-add-kit']) await expect(app.locator(s)).toBeHidden();
  await app.locator('#vv-salvar').click();
  await expect(app.locator('#agd-txt')).toContainText('Adriana');
  await app.locator('#agd-fechar').click();
  const o = await visita(app);
  expect([o.tipo, o.status, o.agendadaPeriodo, o.atividade, o.visitaVenda.objetivo, o.visitaVenda.produtos.length, o.pecas.length]).toEqual(['visitavenda', 'agendada', 'tarde', 'leite', 'demo', 1, 0]);
  expect(JSON.stringify(o)).not.toMatch(SEM_CUSTO);
  await expect(app.locator('#vv-abertas .os-card.vv')).toHaveCount(1);
  await expect(app.locator('#vv-abertas .vv-ic')).toHaveCount(1);
  // na agenda da semana (aba Manutenção), fora da lista de OS
  await app.evaluate(() => { abrirOrdens(); osDiaSel = addDaysISO(todayISO(), 1); if (inicioSemana(0) !== inicioSemana(0)) return; });
  expect(await app.evaluate(() => { const d = addDaysISO(todayISO(), 1); osSemana = d > addDaysISO(inicioSemana(0), 6) ? 1 : 0; osDiaSel = d; renderAgendaSemana(osVisiveis()); return document.querySelectorAll('.os-agenda-lista .os-card.vv').length; })).toBe(1);
  expect(await app.evaluate(() => document.querySelectorAll('#os-lista .os-card.vv').length)).toBe(0);
});

test('cria pelo + Novo → Venda (agora) e pela ficha → Agendar (sem data, depois marca o dia)', async ({ app }) => {
  await entrarDemo(app);
  await app.locator('#tab-novo').click();
  await app.locator('#novo-vr').click();
  await app.locator('#vr-agendar').click();
  expect(await janelaPorCima(app)).toBe('modal-vv');
  await escolherProdutor(app, '#vv-prod-busca', '#vv-prod-lista', 'Adriana');
  await app.locator('#vv-modo [data-m=agora]').click();
  await app.locator('#vv-salvar').click();
  await expect(app.locator('#vv-res-bloco')).toBeVisible();   // já abre para marcar o resultado
  let o = await visita(app);
  expect([o.status, /^\d\d:\d\d$/.test(o.horaInicio), o.data]).toEqual(['andamento', true, await app.evaluate(() => todayISO())]);
  await app.locator('#vv-fechar').click();
  await app.evaluate(() => openProdutor(produtores[2].id));
  await app.locator('#produtor-agendar').click();
  await expect(app.locator('#ag-escolha')).toBeVisible();
  await app.locator('#ag-e-venda').click();
  await expect(app.locator('#modal-agendar')).toBeHidden();
  await app.locator('#vv-modo [data-m=semdata]').click();
  await app.locator('#vv-salvar').click();
  await expect(app.locator('#modal-vv')).toBeHidden();
  o = await visita(app);
  expect([o.status, o.agendadaPara]).toEqual(['aberta', null]);
  // Para agendar, no Início: o carrinho e o botão Agendar
  await app.evaluate(() => { showView('home'); anVerTodos = true; renderListaAnotacoes(); });
  const linha = app.locator('#an-lista .an-item', { hasText: 'Visita de venda' });
  await expect(linha).toHaveCount(1);
  await linha.getByText('Agendar', { exact: true }).click();
  await app.locator('#vv-quando .os-chip', { hasText: 'Hoje' }).click();
  await app.locator('#vv-salvar').click();
  await app.locator('#agd-fechar').click();
  // Hoje, na rota e no mapa
  await expect(app.locator('#hm-vv .os-card.vv')).toHaveCount(2);
  const pid = o.produtorId;
  expect(await app.evaluate(pid => [ehVV(osDeHojePorProdutor()[pid]) || !!osDeHojePorProdutor()[pid], vvMapaTxt(vvDoProdutor(pid)).startsWith('Visita de venda')], pid)).toEqual([true, true]);
  expect(await cabe(app)).toBe(true);
});

test('Agendar manutenção continua igual (sem a escolha fora da ficha)', async ({ app }) => {
  await entrarDemo(app);
  await app.locator('#tab-novo').click();
  await app.locator('#novo-agendar').click();
  await expect(app.locator('#ag-escolha')).toBeHidden();
  expect(await app.locator('#ag-tipo .os-chip').allTextContents()).toEqual(['Visita', 'Preventiva', 'Corretiva', 'Instalação']);
  await app.locator('#ag-cancelar').click();
  await app.evaluate(() => { openProdutor(produtores[0].id, { aba: 'visitas' }); openVisitaModal(null, {}); });
  expect(await app.evaluate(() => document.querySelector('#modal-visita').innerText.includes('Visita de venda'))).toBe(false);
});

test('Vendeu: Venda rápida com os produtos, ligada à visita; aparece na ficha e nos números', async ({ app }) => {
  await entrarDemo(app);
  await emAndamento(app);
  await res(app, 'vendeu');
  await expect(app.locator('#modal-vr')).toBeVisible();
  await expect(app.locator('#vr-itens .vr-item')).toHaveCount(2);
  expect((await visita(app)).status).toBe('andamento');   // só conclui quando a venda é salva
  await app.locator('#vr-salvar').click();
  await expect.poll(async () => (await visita(app)).status).toBe('concluida');
  const o = await visita(app);
  const v = await app.evaluate(id => vendasTodas.find(x => x.visitaId === id), o.id);
  expect([o.visitaVenda.resultado.tipo, o.visitaVenda.resultado.vendaId === v.id, v.itens.length, /^\d\d:\d\d$/.test(o.horaFim)]).toEqual(['vendeu', true, 2, true]);
  await fecharTudo(app);
  await app.evaluate(() => openProdutor(produtores[0].id, { aba: 'compras' }));
  await expect(app.locator('#ficha-vv-lista')).toContainText('Vendeu');
  await app.locator('#ficha-vv-lista .sa-item').first().click();
  await expect(app.locator('#vv-resultado')).toContainText('Vendeu');
  await expect(app.locator('#vv-reabrir')).toBeHidden();
  await app.locator('#vv-resultado').getByText('Ver a venda').click();
  await expect(app.locator('#view-venda')).toBeVisible();
  // números: resumo de vendas e painel
  await app.evaluate(() => { abrirVendas(); $('vendas-resumo').open = true; });
  await expect(app.locator('#vendas-vv')).toContainText('1virou venda');
  await expect(app.locator('#vendas-vv')).toContainText(await app.evaluate(v => fmt(v), v.valorTotal));
  await expect(app.locator('#vendas-vv')).not.toContainText(SEM_CUSTO);
  await app.evaluate(() => abrirPainel());
  await expect(app.locator('#pn-vv')).toContainText('Por vendedor');
  await expect(app.locator('#pn-vv')).toContainText('Por mês');
  await expect(app.locator('#pn-vv')).toContainText('1virou venda');
  expect(await cabe(app)).toBe(true);
  // venda cancelada não conta mais
  await app.evaluate(id => gravar('update', 'vendas/' + id, { cancelada: true }), v.id);
  expect(await app.evaluate(() => vvNumeros(vvFeitas(vvLer())).vendas)).toBe(0);
});

test('Vendeu sem salvar a venda: a visita continua aberta; "Mais opções" também liga', async ({ app }) => {
  await entrarDemo(app);
  await emAndamento(app);
  await res(app, 'vendeu');
  await app.locator('#vr-cancelar').click();
  expect((await visita(app)).status).toBe('andamento');
  await app.evaluate(() => abrirVV(vvPorId('vv_t1')));
  await res(app, 'vendeu');
  await app.locator('#vr-mais-opcoes').click();
  await app.locator('#venda-salvar').click();
  await expect.poll(async () => (await visita(app)).status).toBe('concluida');
  expect(await app.evaluate(() => vendasTodas.filter(v => v.visitaId === 'vv_t1').length)).toBe(1);
  // a próxima venda não fica ligada por engano
  await app.evaluate(() => abrirFormVenda(null, {}));
  expect(await app.evaluate(() => formVisita)).toBe(null);
});

test('Fez orçamento: já preenchido e ligado; a venda dele conta como da visita', async ({ app }) => {
  await entrarDemo(app);
  await emAndamento(app);
  await res(app, 'orcamento');
  await expect(app.locator('#view-venda-form')).toBeVisible();
  expect(await app.evaluate(() => [formModo, formItens.length, formItens.every(i => i.precoUnit > 0), vendaProdutorId === produtores[0].id])).toEqual(['orcamento', 2, true, true]);
  await app.locator('#venda-salvar').click();
  await expect.poll(async () => (await visita(app)).status).toBe('concluida');
  const o = await visita(app), r = o.visitaVenda.resultado;
  expect([r.tipo, await app.evaluate(id => orcamentosTodos.find(x => x.id === id).visitaId, r.orcamentoId)]).toEqual(['orcamento', o.id]);
  expect(await app.evaluate(() => { const n = vvNumeros(vvFeitas(vvLer())); return [n.orcs, n.vendas]; })).toEqual([1, 0]);
  await app.evaluate(id => gravar('set', 'vendas/orc_' + id, { produtorId: produtores[0].id, data: todayISO(), itens: [], valorTotal: 500, origem: 'orcamento', orcamentoId: id, criadoPor: viewerId, criadoEm: Date.now() }), r.orcamentoId);
  expect(await app.evaluate(() => { const n = vvNumeros(vvFeitas(vvLer())); return [n.orcs, n.vendas, n.valor]; })).toEqual([1, 1, 500]);
});

test('Vai pensar: cria a volta na data ou sem data, uma só', async ({ app }) => {
  await entrarDemo(app);
  await emAndamento(app);
  await res(app, 'pensar');
  await expect(app.locator('#vv-pensar')).toContainText('Voltar quando?');
  await app.locator('#vv-volta .os-chip', { hasText: '15 dias' }).click();
  await expect(app.locator('#modal-vv')).toBeHidden();
  let l = await app.evaluate(() => [vvPorId('vv_t1'), vvPorId('vvv_vv_t1')]);
  expect([l[0].status, l[0].visitaVenda.resultado.tipo, l[0].visitaVenda.resultado.voltaId, l[1].status, l[1].retornoDe, l[1].visitaVenda.produtos.length, l[1].visitaVenda.resultado]).toEqual(['concluida', 'pensar', 'vvv_vv_t1', 'agendada', 'vv_t1', 2, null]);
  expect(l[1].agendadaPara).toBe(l[0].visitaVenda.resultado.voltaPara);
  // reabre e muda de ideia: a volta é a mesma, agora sem data
  await app.evaluate(() => abrirVV(vvPorId('vv_t1')));
  await app.locator('#vv-reabrir').click();
  await app.locator('#dialogo-ok').click();
  await expect(app.locator('#vv-res-bloco')).toBeVisible();
  await res(app, 'pensar');
  await app.locator('#vv-volta .os-chip', { hasText: 'Sem data' }).click();
  l = await app.evaluate(() => ordensIndice.filter(ehVV).map(o => [o.id, o.status]).sort());
  expect(l).toEqual([['vv_t1', 'concluida'], ['vvv_vv_t1', 'aberta']]);
});

test('Não vendeu: motivo num toque e "Outro" com texto', async ({ app }) => {
  await entrarDemo(app);
  await emAndamento(app);
  await res(app, 'nao');
  expect(await app.locator('#vv-motivos .os-chip').allTextContents()).toEqual(['Preço', 'Já tem', 'Sem dinheiro agora', 'Comprou de outro', 'Outro']);
  await app.locator('#vv-motivos .os-chip', { hasText: 'Sem dinheiro agora' }).click();
  expect((await app.evaluate(() => vvResTxt(vvPorId('vv_t1'))))).toBe('Não vendeu: Sem dinheiro agora');
  await emAndamento(app, { id: 'vv_t2' });
  await res(app, 'nao');
  await app.locator('#vv-motivos .os-chip', { hasText: 'Outro' }).last().click();
  await app.locator('#vv-outro-ok').click();
  await expect(app.locator('#dialogo-msg')).toHaveText('Escreva o motivo.');
  await app.locator('#dialogo-ok').click();
  await app.locator('#vv-outro-txt').fill('vai trocar de ramo');
  await app.locator('#vv-outro-ok').click();
  expect((await app.evaluate(() => vvResTxt(vvPorId('vv_t2'))))).toBe('Não vendeu: vai trocar de ramo');
  await app.evaluate(() => abrirPainel());
  await expect(app.locator('#pn-vv')).toContainText('Por que não vendeu');
  await expect(app.locator('#pn-vv')).toContainText('vai trocar de ramo');
});

test('não entra em nenhum número de manutenção, nem na lista de OS da ficha', async ({ app }) => {
  await entrarDemo(app);
  await app.waitForFunction(() => ordensConfiavel && planoGeral().length > 0);
  const antes = await numerosManut(app);
  await app.evaluate(() => {
    const c = (id, e) => vvNova(produtores[0].id, { status: 'agendada', agendadaPara: addDaysISO(todayISO(), -3), categoria: '', atividade: 'leite', tecnicoId: viewerId, motivo: 'Visita de venda', visitaVenda: { objetivo: 'demo', produtos: [], resultado: null }, ...e }, id);
    c('a'); c('b', { agendadaPara: addDaysISO(todayISO(), -40) }); c('c', { agendadaPara: todayISO() }); c('d', { agendadaPara: addDaysISO(todayISO(), 2) }); c('e', { status: 'aberta', agendadaPara: null });
    c('f', { status: 'concluida', data: todayISO(), concluidaEm: Date.now() }); c('g', { status: 'andamento', agendadaPara: todayISO() });
  });
  await app.waitForTimeout(400);
  expect(await numerosManut(app)).toBe(antes);
  expect(await app.evaluate(() => [vvDoDia().map(o => o.id).sort().join(), limpForaGeral().length >= 0])).toEqual(['a,b,c,g', true]);
  await app.evaluate(() => openProdutor(produtores[0].id, { aba: 'visitas' }));
  await app.waitForFunction(() => visitasConfiavel);
  expect(await app.evaluate(() => [visitas.some(ehVV), visitasBrutas.filter(ehVV).length, document.querySelectorAll('#visita-list [data-os=a]').length])).toEqual([false, 7, 0]);
  expect(await app.evaluate(() => textoResumoMes(produtores[0], visitas, mesAtualISO()))).not.toContain('Visita de venda');
  // continuam tudo lá depois de conferir o índice
  await app.waitForTimeout(600);
  expect(await app.evaluate(() => ordensIndice.filter(ehVV).length)).toBe(7);
});

test('Montar o dia da linha: visita sem data, "vai pensar" e orçamento em aberto', async ({ app }) => {
  await entrarDemo(app);
  const chave = await app.evaluate(() => {
    const p = produtores[0];
    [['px1', 'Um'], ['px2', 'Dois'], ['px3', 'Três']].forEach(([id, nome]) => gravar('set', 'produtores/' + id, { nome: 'Linha ' + nome, linha: p.linha, cidade: p.cidade, atividades: ['leite'], criadoEm: 1 }));
    const base = { categoria: '', atividade: 'leite', tecnicoId: viewerId, motivo: 'Visita de venda' };
    vvNova('px1', { ...base, status: 'aberta', visitaVenda: { objetivo: 'demo', produtos: [], resultado: null } }, 'v1');
    vvNova('px2', { ...base, status: 'concluida', data: todayISO(), concluidaEm: 1, visitaVenda: { objetivo: 'demo', produtos: [], resultado: { tipo: 'pensar' } } }, 'v2');
    gravar('set', 'orcamentos/oz', { produtorId: 'px3', produtorNome: 'Linha Três', data: todayISO(), validoAte: addDaysISO(todayISO(), 10), itens: [{ produto: 'x', quantidade: 1, precoUnit: 10 }], total: 10, situacao: 'enviado', numero: 77, criadoPor: viewerId });
    return chaveLinha(p).chave;
  });
  await app.waitForFunction(() => orcamentosTodos.some(o => o.id === 'oz') && produtores.some(p => p.id === 'px3'));
  await app.evaluate(c => abrirMontar(c), chave);
  for (const t of ['Visita de venda', 'Vai pensar desde', 'Orçamento nº 77 em aberto']) await expect(app.locator('#ml-lista')).toContainText(t);
  await expect(app.locator('#ml-lista')).not.toContainText(SEM_CUSTO);
  await app.evaluate(() => { ml.sel = new Set(ml.l.filter(x => ['vv', 'orc'].includes(x.tipo)).map(x => x.k)); mlPintar(); });
  await app.locator('#ml-agendar').click();
  await app.locator('#dialogo-ok').click();
  await expect(app.locator('#modal-montar')).toBeHidden();
  const l = await app.evaluate(() => ordensIndice.filter(o => ehVV(o) && /^px/.test(o.produtorId) && statusOS(o) === 'agendada').map(o => [o.produtorId, o.visitaVenda.orcamentoId || ''].join()).sort());
  expect(l).toEqual(['px1,', 'px2,', 'px3,oz']);
  // não sugere de novo
  expect(await app.evaluate(c => itensDaLinha(c).filter(x => /^px/.test(x.p.id) && ['vv', 'orc'].includes(x.tipo)).length, chave)).toBe(0);
});

test('técnico sem permissão de venda não vê a opção nem a visita', async ({ app }) => {
  await entrarDemo(app, { como: 'manutencao' });
  await perm(app, { vendas: 0 });
  expect(await app.evaluate(() => [nivel('vendas'), nivel('visitas')])).toEqual([0, 2]);
  await app.evaluate(() => { const p = produtores[0]; gravar('set', 'ordens/vx', { numero: 999, tipo: 'visitavenda', status: 'agendada', agendadaPara: todayISO(), data: todayISO(), produtorId: p.id, produtorNome: p.nome, atividade: 'leite', visitaVenda: { objetivo: 'demo' }, criadoEm: Date.now(), tecnicoId: viewerId }); });
  await app.waitForFunction(() => ordensIndice.some(o => o.id === 'vx'));
  await app.evaluate(() => showView('home'));
  expect(await app.evaluate(() => [vvVisiveis().length, vvLer().length, osVisiveis().some(ehVV), document.querySelectorAll('.os-card.vv').length])).toEqual([0, 0, false, 0]);
  await app.locator('#tab-novo').click();
  await expect(app.locator('#novo-vr')).toBeHidden();
  await app.locator('#novo-cancelar').click();
  await app.evaluate(() => openProdutor(produtores[0].id));
  await app.locator('#produtor-agendar').click();
  await expect(app.locator('#modal-agendar')).toBeVisible();
  await expect(app.locator('#ag-escolha')).toBeHidden();
  await app.locator('#ag-cancelar').click();
  await app.evaluate(() => abrirVV(vvPorId('vx')));
  await expect(app.locator('#dialogo-msg')).toHaveText('Você não tem permissão para visitas de venda.');
  await app.locator('#dialogo-ok').click();
  await app.evaluate(() => { const p = produtores[0]; abrirMontar(chaveLinha(p).chave); });
  expect(await app.evaluate(() => ml.l.some(x => ['vv', 'orc'].includes(x.tipo)))).toBe(false);
});

test('vendedor sem manutenção: agenda pela ficha, vê no Início e conclui; nada de custo', async ({ app }) => {
  await entrarDemo(app, { como: 'manutencao' });
  await perm(app, { vendas: 2, visitas: 0, produtores: 1, custos: 0, comissoes: 0 });
  expect(await app.evaluate(() => [nivel('vendas') >= 2, nivel('visitas')])).toEqual([true, 0]);
  await app.evaluate(() => openProdutor(produtores[0].id));
  await app.locator('#produtor-agendar').click();
  expect(await janelaPorCima(app)).toBe('modal-vv');
  await app.locator('#vv-quando .os-chip', { hasText: 'Hoje' }).click();
  await app.locator('#vv-salvar').click();
  await app.locator('#agd-fechar').click();
  await app.evaluate(() => showView('home'));
  await expect(app.locator('#ini-vv .os-card.vv')).toHaveCount(1);
  await app.locator('#ini-vv').getByText('Concluir').click();
  await res(app, 'nao');
  await app.locator('#vv-motivos .os-chip', { hasText: 'Já tem' }).click();
  await expect(app.locator('#ini-vv')).toBeHidden();
  expect((await visita(app)).status).toBe('concluida');
  expect(await cabe(app)).toBe(true);
});

test('Aves: a visita respeita a atividade', async ({ app }) => {
  await entrarDemo(app, { atividade: 'aves' });
  await app.evaluate(() => { const p = produtores[0]; abrirVV(null, { produtorId: p.id, modo: 'dia' }); vv.data = todayISO(); vvPintar(); });
  await app.locator('#vv-ativ .ativ-aves').click();
  await app.locator('#vv-salvar').click();
  await app.locator('#agd-fechar').click();
  const o = await visita(app);
  expect([o.atividade, o.categoria]).toEqual(['aves', 'aves']);
  await app.evaluate(() => abrirVendas());
  await expect(app.locator('#vv-abertas .os-card.vv')).toHaveCount(1);
  await app.evaluate(() => { mudarAtividade('leite'); abrirVendas(); });
  await expect(app.locator('#vv-abertas')).toBeHidden();
});

test('km automático na visita', async ({ app }) => {
  await app.addInitScript(() => { navigator.geolocation.getCurrentPosition = ok => ok({ coords: { latitude: -27, longitude: -53 } }); localStorage.setItem('auriverde_km_gps', 'true'); });
  await entrarDemo(app);
  await app.evaluate(() => { produtores.forEach(p => { delete p.lat; delete p.lng; }); gravarLS(KM_DIA_KEY, { data: todayISO(), pontos: [{ lat: -27.1, lng: -53, nome: 'a saída', osId: null, em: 1 }] }); });
  await emAndamento(app);
  await expect(app.locator('#vv-km')).toHaveValue(/^14/);
  await app.locator('#vv-salvar').click();
  const o = await visita(app);
  expect([o.km > 14, o.kmAproximado]).toEqual([true, true]);
});

test('TV: aparece separada, com o carrinho, sem valor e fora dos números', async ({ app }) => {
  await entrarDemo(app);
  const t = await app.evaluate(() => {
    const antes = tvDados(), n = d => JSON.stringify([d.atrasadas.length, d.hojeTodas.length, d.feitasHoje.length, d.chamados.length, d.osAmanha.length, d.grade.total]);
    const c = (id, e) => vvNova(produtores[0].id, { status: 'agendada', agendadaPara: todayISO(), categoria: '', atividade: 'leite', tecnicoId: viewerId, motivo: 'Visita de venda: demonstração', visitaVenda: { objetivo: 'demo', produtos: [], obs: 'R$ 999,00 de custo', resultado: null }, ...e }, id);
    c('a'); c('b', { status: 'aberta', agendadaPara: null }); c('c', { agendadaPara: antes.amanha });
    const d = tvDados(), txt = b => b.map(x => x.el.textContent).join('|'), html = b => b.map(x => x.el.innerHTML).join('');
    return { igual: n(antes) === n(d), hoje: txt(tvBlocosAtrasadas(d)), pend: txt(tvBlocosPendencias(d)), sem: txt(tvBlocosSemana(d)), ic: html(tvBlocosAtrasadas(d)).includes('i-shopping-cart') };
  });
  expect([t.igual, t.ic]).toEqual([true, true]);
  for (const k of ['hoje', 'pend', 'sem']) { expect(t[k]).toContain('Visita'); expect(t[k]).toContain('Visita de venda: demonstração'); expect(t[k]).not.toMatch(/R\$|custo|999/); }
});
