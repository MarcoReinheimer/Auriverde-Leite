import { test, expect, entrarDemo, abrirBloco, escolherProdutor, janelaPorCima, ultimaOS } from './ajuda.mjs';

test.describe('entrar', () => {
  for (const [id, nome] of [['leite', 'Leite'], ['aves', 'Aves'], ['suinos', 'Suínos']]) {
    test('em ' + nome, async ({ app }) => {
      await entrarDemo(app, { atividade: id });
      expect(await app.evaluate(() => atividadeAtual)).toBe(id);
      await expect(app.locator('#ativ-bar-home .ativ-op.on')).toHaveText(nome);
    });
  }
});

test.describe('Manutenção', () => {
  async function abrir(app, modo) {
    await entrarDemo(app);
    await app.locator('.tab-novo').click();
    await app.locator('#novo-agendar').click();
    await escolherProdutor(app, '#ag-prod-busca', '#ag-prod-lista', 'Adriana');
    await app.locator('#ag-modo [data-m=' + modo + ']').click();
    await app.locator('#ag-motivo').fill('teste automático');
  }
  test('Agora', async ({ app }) => {
    await abrir(app, 'agora');
    await app.locator('#ag-salvar').click();
    await expect(app.locator('#modal-visita')).toBeVisible();
    await expect(app.locator('#os-status-toggle .os-chip.on')).toHaveText('Em andamento');
    await expect(app.locator('#os-agendada')).toBeHidden();
    await app.locator('#visita-save').click();
    await expect(app.locator('#modal-visita')).toBeHidden();
    const o = await ultimaOS(app);
    expect([o.status, o.motivo]).toEqual(['andamento', 'teste automático']);
  });
  test('Marcar dia', async ({ app }) => {
    await abrir(app, 'dia');
    await app.locator('#ag-quando button').nth(1).click();
    await app.locator('#ag-salvar').click();
    await expect(app.locator('#modal-agendado')).toBeVisible();
    const o = await ultimaOS(app);
    expect([o.status, o.motivo]).toEqual(['agendada', 'teste automático']);
    expect(o.agendadaPara > (await app.evaluate(() => todayISO()))).toBe(true);
  });
  test('Sem data', async ({ app }) => {
    await abrir(app, 'semdata');
    await app.locator('#ag-salvar').click();
    await expect(app.locator('#modal-agendar')).toBeHidden();
    const o = await ultimaOS(app);
    expect([o.status, o.motivo]).toEqual(['aberta', 'teste automático']);
  });
});

test('concluir uma OS com peça e assinatura', async ({ app }) => {
  await entrarDemo(app);
  await app.evaluate(() => { openProdutor(produtores[0].id, { aba: 'visitas' }); openVisitaModal(null, { status: 'andamento', categoria: 'ordenha', motivo: 'teste' }); });
  await abrirBloco(app, 'pecas', 'frases');
  await app.locator('#os-add-peca').click();
  await app.locator('#ct-busca').fill('canzil');
  await app.locator('#ct-lista .pe-item', { hasText: /canzil teste/i }).click();
  await expect(app.locator('#os-pecas-lista .os-peca')).toHaveCount(1);
  // sem assinatura não conclui
  await app.locator('#os-frases-servico .os-frase').first().click();
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#dialogo-msg')).toHaveText('Para concluir, falta a assinatura do produtor.');
  await app.locator('#dialogo-ok').click();
  const cv = app.locator('#os-assin-canvas');
  await cv.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await app.waitForTimeout(500);
  const b = await cv.boundingBox();
  await app.mouse.move(b.x + 40, b.y + 60); await app.mouse.down(); await app.mouse.move(b.x + 120, b.y + 30, { steps: 5 }); await app.mouse.move(b.x + 180, b.y + 70, { steps: 5 }); await app.mouse.up();
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#modal-visita')).toBeHidden();
  const o = await ultimaOS(app);
  expect([o.status, o.pecas.length, o.temAssinatura, o.totalPecas > 0]).toEqual(['concluida', 1, true, true]);
});

test('Venda rápida com 2 produtos do catálogo e equipamento na ficha', async ({ app }) => {
  await entrarDemo(app);
  await app.locator('.tab[data-tab=venda]').click();
  await app.locator('#va-rapida').click();
  await escolherProdutor(app, '#vr-prod-busca', '#vr-prod-lista', 'Adriana');
  for (const nome of ['ventilador teste', 'canzil teste']) {
    await app.locator('#vr-add').click();
    await expect(app.locator('#modal-cat')).toBeVisible();
    expect(await janelaPorCima(app)).toBe('modal-cat');
    await app.locator('#ct-busca').fill(nome);
    await app.locator('#ct-lista .pe-item', { hasText: new RegExp(nome, 'i') }).first().click();
    await expect(app.locator('#modal-cat')).toBeHidden();
  }
  await expect(app.locator('#vr-itens .vr-item')).toHaveCount(2);
  const pid = await app.evaluate(() => vr.pid);
  await app.locator('#vr-salvar').click();
  await expect(app.locator('#modal-vr')).toBeHidden();
  const v = await app.evaluate(() => vendasTodas.slice().sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0))[0]);
  expect(v.itens.length).toBe(2);
  expect(v.valorTotal).toBeGreaterThan(1900);
  // o ventilador vendido aparece na ficha do produtor
  await app.evaluate(p => { openProdutor(p, { aba: 'visitas' }); manutSub = 'equip'; renderManutSub(); }, pid);
  await expect(app.locator('#equip-list', { hasText: /ventilador teste/i })).toBeVisible();
});

test('catálogo de uma OS de Suínos abre em Suínos', async ({ app }) => {
  await entrarDemo(app);
  await app.evaluate(() => { openProdutor(produtores[0].id, { aba: 'visitas' }); openVisitaModal(null, { status: 'andamento', categoria: 'suinos' }); });
  await abrirBloco(app, 'pecas', 'frases');
  await app.locator('#os-add-peca').click();
  await expect(app.locator('#ct-ativ .ativ-op.on')).toHaveText('Suínos');
  expect(await janelaPorCima(app)).toBe('modal-cat');
});

test('kit de aspersão: 50 m, 1 linha e 10 postes', async ({ app }) => {
  await entrarDemo(app);
  const kit = () => app.evaluate(() => Object.fromEntries(ccTabela.map(i => [i.descricao, ccQtd[i.id] || 0])));
  await app.evaluate(() => abrirConfiguradorConforto());
  await app.evaluate(() => trocarFornConforto('kit'));
  await expect(app.locator('#cz-pista')).toBeVisible();
  // já abre com a conta feita, sem tocar em nada
  expect((await kit())['BICO DE ASPERSÃO']).toBe(32);
  await app.locator('#cz-p-metros').fill('50'); await app.locator('#cz-p-linhas').fill('1'); await app.locator('#cz-p-postes').fill('10');
  const k = await kit();
  expect([k['BICO DE ASPERSÃO'], k['ABRAÇADEIRA 50MM'], k['CONSOLE DE FIXAÇÃO'], k['CANO GALVANIZADO 1/2" (BARRA DE 6 M)'], k['BOMBA DE ASPERSÃO ALTA VAZÃO 3CV'], k['BOMBA DE ASPERSÃO 1,5CV'], k['VENTILADOR MX COM INVERSOR 1,5CV']])
    .toEqual([32, 33, 10, 1, 1, 0, 5]);
  // na próxima vez, a última medida já vem preenchida
  await app.locator('#cz-p-metros').fill('18');
  await app.reload();
  await expect(app.locator('#view-home')).toBeVisible();   // quem já entrou abre direto
  await app.evaluate(async () => { await abrirConfiguradorConforto(); await trocarFornConforto('kit'); });
  await expect(app.locator('#cz-p-metros')).toHaveValue('18');
  const k2 = await kit();
  expect([k2['BICO DE ASPERSÃO'], k2['BOMBA DE ASPERSÃO ALTA VAZÃO 3CV'], k2['BOMBA DE ASPERSÃO 1,5CV'], k2['CONSOLE DE FIXAÇÃO']]).toEqual([12, 0, 1, 10]);
});

test('abre todas as telas sem erro', async ({ app }) => {
  test.setTimeout(150000);
  await entrarDemo(app);
  const passos = {
    home: "showView('home')", ordens: 'abrirOrdens()', produtores: "showView('produtores')", mais: "document.querySelector('.tab[data-tab=mais]').click()", setor: "abrirSetor('manutencao')",
    preventivas: "pvFiltro='proximas'; abrirPreventivas('home')", painel: "$('mais-painel').click()", estoque: "$('mais-estoque').click()", calctec: "$('mais-calctec').click()",
    encaminhamentos: "abrirEncaminhamentos()", calc: "showView('calc')", historico: "showView('historico')", rota: 'abrirRota()', vendas: 'abrirVendas({daAba:true})',
    'venda-form': 'abrirFormVenda(null)', venda: "formAberto=false; abrirVendaDetalhe(vendas[0].id,'vendas')", orcamento: "abrirOrcamento(orcamentosTodos[0].id,'orcamentos')", medias: "$('mais-medias').click()", admin: 'abrirAdmin()',
    produtor: "openProdutor(produtores[2].id)"
  };
  for (const [tela, js] of Object.entries(passos)) {
    await app.evaluate(js);
    await app.waitForTimeout(350);
    expect(await app.evaluate(() => document.body.dataset.view), tela).toBe(tela);
    expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth), tela + ' rola de lado').toBeLessThanOrEqual(0);
  }
  for (const aba of ['visitas', 'compras']) { await app.evaluate(a => openProdutor(produtores[2].id, { aba: a }), aba); await app.waitForTimeout(250); }
  await app.evaluate(() => document.querySelector('.tab[data-tab=mais]').click());
  await expect(app.locator('#sobre-fila')).toHaveText('Tudo enviado');
  await expect(app.locator('#sobre-espaco')).not.toHaveText('');
});
