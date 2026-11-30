// Ordenha360 (Aurora): importar, não duplicar, produtor não reconhecido, visita, PDF de retorno, painel e lançar na mão
import { test, expect, entrarDemo, jsPDF } from './ajuda.mjs';
import { readFileSync } from 'node:fs';

const ARQ = new URL('./ordenha360-aurora-exemplo.json', import.meta.url);
const EXEMPLO = JSON.parse(readFileSync(ARQ, 'utf8'));
const ID1 = 'o360_90001_20261118', ID2 = 'o360_90002_20261117';
const arquivo = (d = EXEMPLO) => ({ name: 'ordenha360.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) });
// um pelo código (nome diferente de propósito); o outro pelo nome e município, sem acento nem maiúscula
async function semear(app, quais = ['um', 'dois']) {
  await app.evaluate(q => {
    if (q.includes('um')) gravar('set', 'produtores/ex1', { nome: 'Fulano do Cadastro', cidade: 'Outra Cidade', linha: 'Linha A', codigoAurora: '90001', atividades: ['leite'], criadoEm: 1 });
    if (q.includes('dois')) gravar('set', 'produtores/ex2', { nome: 'PRODUTOR exêmplo Dóis', cidade: 'cidade exemplo b', linha: 'Linha B', atividades: ['leite'], criadoEm: 1 });
  }, quais);
  await app.waitForFunction(n => ordensConfiavel && produtores.filter(p => /^ex\d/.test(p.id)).length === n, quais.length);
}
async function previa(app, d) {
  await app.evaluate(() => { abrirAdmin(); $('adm-sec-o360').open = true; });
  await app.locator('#o3-arq').setInputFiles(arquivo(d));
}
const texto = JSON.stringify(EXEMPLO, null, 2), cerca = '```';
const colar = async (app, t) => { await app.locator('#o3c-texto').fill(t); await app.locator('#o3c-conferir').click(); };
const aviso = async (app, t) => { await expect(app.locator('#dialogo-msg')).toContainText(t); await app.locator('#dialogo-ok').click(); await expect(app.locator('#dialogo')).toBeHidden(); };
async function importar(app) { await previa(app); await app.locator('#o3i-importar').click(); await app.locator('#dialogo-ok').click(); await app.waitForFunction(() => ordensIndice.filter(o => o.ordenha360).length === 2); }

test('importa o exemplo: 2 relatórios viram OS, e de novo não duplica', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  await previa(app);
  const c = app.locator('#o3i-lista .o3i-card');
  await expect(c).toHaveCount(2);
  await expect(c.nth(0)).toContainText('Produtor: Fulano do Cadastro');
  await expect(c.nth(0)).toContainText('pelo código da Aurora');
  await expect(c.nth(1)).toContainText('pelo nome e município');
  await expect(c.nth(1)).toContainText('prazo 17/12/2026');
  await expect(c.nth(1)).toContainText('Para o técnico (6)');
  await expect(c.nth(1)).toContainText('Do produtor (3)');
  await expect(c.nth(1)).toContainText('Alertas (2)');
  expect(await app.evaluate(() => ordensIndice.some(o => o.ordenha360))).toBe(false);   // nada antes de confirmar
  await app.locator('#o3i-importar').click();
  await expect(app.locator('#dialogo-msg')).toContainText('2 OS criadas');
  await app.locator('#dialogo-ok').click();
  const r = await app.evaluate(async ([a, b]) => {
    const o = ordensIndice.find(x => x.id === b), v = await lerDocumento('produtores/ex2/visitas/' + b), um = ordensIndice.find(x => x.id === a);
    return { o: [o.produtorId, o.status, o.tipo, o.categoria, o.motivo, o.prazoAurora], um: [um.produtorId, um.prazoAurora], t: v.ordenha360.tarefas.length, dp: v.ordenha360.doProdutor.length, antes: [v.ordenha360.antes.vacuo, v.ordenha360.antes.queda, v.ordenha360.antes.bomba, v.ordenha360.antes.regulador, v.ordenha360.antes.ccs, v.ordenha360.antes.pulsadores.length, v.ordenha360.antes.pulsadores[0].limp],
      avulsas: v.pecas.filter(p => p.avulsa).every(p => !p.precoUnit && !p.valor), pecas: v.pecas.length, cod: produtorPorId('ex2').codigoAurora, nome: produtorPorId('ex2').nome, agendar: paraAgendar().itens.filter(x => x.o && x.o.ordenha360).length };
  }, [ID1, ID2]);
  expect(r).toEqual({ o: ['ex2', 'aberta', 'corretiva', 'ordenha', 'Avaliação Aurora de 17/11/2026', '2026-12-17'], um: ['ex1', ''], t: 6, dp: 3, antes: [47, 4.1, 366, 300, 555, 3, 2.7], avulsas: true, pecas: 6, cod: '90002', nome: 'PRODUTOR exêmplo Dóis', agendar: 2 });
  // de novo: já importado
  await previa(app);
  await expect(c.nth(0)).toContainText('Já importado');
  await expect(c.nth(1)).toContainText('Já importado');
  await expect(app.locator('#o3i-importar')).toBeDisabled();
  await app.locator('#o3i-cancelar').click();
  // nem chamando direto
  expect(await app.evaluate(async r => { const x = o3Ler(r); return [await o3Criar(x, 'ex1'), ordensIndice.filter(o => o.ordenha360).length]; }, EXEMPLO.relatorios[0])).toEqual([false, 2]);
  // a busca única acha pelo código da Aurora
  await app.evaluate(() => { abrirBusca(); $('bt-busca').value = '90002'; pintarBusca(); });
  await expect(app.locator('#bt-res')).toContainText('Aurora 90002');
});

test('produtor não reconhecido: escolhe ou cadastra já preenchido; arquivo errado não passa', async ({ app }) => {
  await entrarDemo(app);
  await semear(app, ['um']);
  await app.evaluate(() => gravar('set', 'produtores/ex3', { nome: 'Produtor Exemplo Dois', cidade: 'Cidade Trocada', atividades: ['leite'], criadoEm: 1 }));
  await previa(app, { tipo: 'outra-coisa', versao: 1, relatorios: [] });
  await expect(app.locator('#dialogo-msg')).toHaveText('Este arquivo não é do Ordenha360 da Aurora.');
  await app.locator('#dialogo-ok').click();
  await previa(app, { ...EXEMPLO, versao: 2 });
  await expect(app.locator('#dialogo-msg')).toContainText('versão 2');
  await app.locator('#dialogo-ok').click();
  await previa(app);
  const c = app.locator('#o3i-lista .o3i-card').nth(1);
  await expect(c).toContainText('Produtor não reconhecido: mesmo nome em outro município.');
  await expect(app.locator('#o3i-importar')).toHaveText('Importar 1');
  await c.getByText('+ Cadastrar').click();
  await expect(app.locator('#cr-nome')).toHaveValue('Produtor Exemplo Dois');
  await expect(app.locator('#cr-cidade')).toHaveValue('Cidade Exemplo B');
  await app.locator('#cr-linha').selectOption({ label: '+ Nova linha' });
  await app.locator('#cr-linha-nova').fill('Linha Nova');
  await app.locator('#cr-salvar').click();
  if (await app.locator('#dialogo').isVisible()) await app.locator('#dialogo-ok').click();   // nome parecido: confirma
  await expect(c).toContainText('escolhido por você');
  await expect(app.locator('#o3i-importar')).toHaveText('Importar 2');
  await app.locator('#o3i-importar').click();
  await app.locator('#dialogo-ok').click();
  expect(await app.evaluate(id => { const o = ordensIndice.find(x => x.id === id), p = produtorPorId(o.produtorId); return [p.cidade, p.codigoAurora]; }, ID2)).toEqual(['Cidade Exemplo B', '90002']);
});

test('na visita: tarefas, antes e depois com o que passa do limite, e o PDF de retorno', async ({ app }) => {
  await jsPDF(app);
  await entrarDemo(app);
  await semear(app);
  await importar(app);
  await app.evaluate(() => { auroraContato = { nome: 'Contato Aurora', fone: '(49) 9 9999-0000', email: 'contato@exemplo.com' }; openProdutor('ex2', { aba: 'visitas' }); });
  await app.waitForFunction(id => visitasConfiavel && visitas.some(v => v.id === id), ID2);
  await app.evaluate(id => concluirOSNoForm(visitas.find(v => v.id === id)), ID2);
  await expect(app.locator('#os-sec-o360')).toBeVisible();
  await expect(app.locator('#o3-cab')).toContainText('Ordenha360 · Aurora');
  await expect(app.locator('#o3-outros')).toContainText('Fazer piso na sala do resfriador');
  await app.evaluate(() => OS_DOBRAS.forEach(d => abrirDobraOS(d[0])));
  // antes: queda 4,1 e vácuo do pulsador 1 (43,8 contra 47) passam do limite; pulsador 2 com 60 pulsos, não
  const foras = await app.evaluate(() => o3Linhas(o3F.d).filter(l => l.foraA).map(l => (l.n ? 'p' + l.n + ' ' : '') + l.k));
  expect(foras).toEqual(['queda', 'p1 vacuo', 'p2 vacuo', 'p3 pulsos']);
  await app.locator('#o3-med input[data-k=vacuo][data-n=""]').fill('45');
  await app.locator('#o3-med input[data-k=limp][data-n="1"]').fill('6,2');
  await expect(app.locator('#o3-med input[data-k=limp][data-n="1"]')).toHaveClass(/o3-fora/);
  await app.locator('#o3-med input[data-k=limp][data-n="1"]').fill('1,5');
  await expect(app.locator('#o3-med input[data-k=limp][data-n="1"]')).not.toHaveClass(/o3-fora/);
  await app.locator('#o3-med input[data-k=pulsos][data-n="3"]').fill('60');
  await app.locator('#o3-med input[data-k=vacuo][data-n="2"]').fill('42');
  await expect(app.locator('#o3-med input[data-k=vacuo][data-n="2"]')).toHaveClass(/o3-fora/);
  // tarefas: falta marcar não conclui
  await app.evaluate(() => { osAssinaturaAtual = 'data:image/png;base64,iVBORw0KGgo='; $('visita-desc').value = 'Feito'; $('visita-data').value = addDaysISO(todayISO(), -1); });
  const t = app.locator('#o3-tarefas .o3-tarefa');
  await expect(t).toHaveCount(6);
  for (let i = 0; i < 5; i++) await t.nth(i).getByText('Arrumado', { exact: true }).click();
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#dialogo-msg')).toContainText('marcar 1 tarefa da Aurora');
  await app.locator('#dialogo-ok').click();
  await t.nth(0).getByText('Peça pendente').click();
  await t.nth(0).locator('input').fill('chega na sexta');
  await t.nth(5).getByText('Produtor não quis').click();
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#dialogo-msg')).toContainText('Sem preço (R$ 0,00)');   // as peças continuam avulsas
  await app.locator('#dialogo-ok').click();
  await expect(app.locator('#dialogo-msg')).toHaveText('Gerar o relatório de retorno para a Aurora?');
  await app.evaluate(() => { window.__textos = []; const orig = registrarFontePdf; window.registrarFontePdf = d => { const x = orig(d), f = x.text; x.text = function (s) { window.__textos.push([].concat(s).join(' ')); return f.apply(this, arguments); }; return x; }; });
  await app.locator('#dialogo-ok').click();
  await expect(app.locator('#op-titulo')).toHaveText('Retorno para a Aurora');
  await expect(app.locator('#op-email')).toBeVisible();
  await expect(app.locator('#op-whats')).toContainText('Mandar para a Aurora');
  const pdf = (await app.evaluate(() => __textos.join('|')));
  for (const s of ['Relatório de retorno para a Aurora', '90002', '17/11/2026', 'Arrumado', 'Peça pendente', 'Produtor não quis', 'Obs.: chega na sexta', 'Antes', 'Depois', 'Pulsador 3']) expect(pdf).toContain(s);
  expect(pdf).not.toMatch(/R\$|custo|margem|comiss|pre[çc]o/i);
  expect(await app.evaluate(() => osPdfAtual.blob.size)).toBeGreaterThan(3000);
  await app.locator('#op-fechar').click();
  await expect(app.locator('#modal-retorno')).toBeVisible();   // e segue como antes
  const g = await app.evaluate(async id => { const v = await lerDocumento('produtores/ex2/visitas/' + id); return [v.status, v.ordenha360.tarefas[0].sit, v.ordenha360.tarefas[0].obs, v.ordenha360.depois.vacuo, v.ordenha360.antes.queda, v.ordenha360.textoOriginal.length > 50]; }, ID2);
  expect(g).toEqual(['concluida', 'pendente', 'chega na sexta', 45, 4.1, true]);
  // não é da Aurora: o PDF da OS comum continua com o botão do produtor
  await app.evaluate(() => { $('modal-retorno').hidden = true; osPdfAtual = { ...osPdfAtual, aurora: false }; mostrarPdfOS(); });
  await expect(app.locator('#op-email')).toBeHidden();
});

test('prazo da Aurora: amarelo em 7 dias, vermelho vencido, no Início, no Para agendar e na TV', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  await importar(app);
  const r = await app.evaluate(([a, b]) => {
    const põe = (id, pid, n, st) => { const o = ordensIndice.find(x => x.id === id); gravar('update', 'ordens/' + id, { prazoAurora: addDaysISO(todayISO(), n), ...(st ? { status: st, agendadaPara: todayISO() } : {}) }); };
    põe(a, 'ex1', -2); põe(b, 'ex2', 5);
    showView('home'); anVerTodos = true; renderListaAnotacoes();
    const l = [a, b].map(id => { const z = o3Prazo(ordensIndice.find(o => o.id === id)); return z.cls; });
    const tv = ordensIndice.filter(o => [a, b].includes(o.id)).map(o => tvPrazoCls({ ...o, ordenha360: undefined })).sort();
    const c = cartaoOS(ordensIndice.find(o => o.id === a), 'home');
    return { l, tv, card: c.className.includes('o3-card-venc'), tag: c.textContent.includes('Ordenha360 · Aurora'), longe: o3Prazo({ ordenha360: {}, prazoAurora: addDaysISO(todayISO(), 8), status: 'aberta' }).cls, feita: o3Prazo({ ordenha360: {}, prazoAurora: addDaysISO(todayISO(), -8), status: 'concluida' }) };
  }, [ID1, ID2]);
  expect(r).toEqual({ l: ['venc', 'breve'], tv: ['atencao', 'ruim'], card: true, tag: true, longe: '', feita: null });
  await expect(app.locator('#an-lista .an-item.o3-card-venc')).toContainText('prazo da Aurora vencido');
  await expect(app.locator('#an-lista .an-item.o3-card-breve')).toContainText('(5 dias)');
});

test('painel Ordenha360 e lançar na mão', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  await importar(app);
  await app.evaluate(() => document.querySelector('.tab[data-tab=mais]').click());
  await app.locator('#mais-o360').click();
  await expect(app.locator('#o3p-kpis .pn-kpi').first()).toContainText('2');
  await expect(app.locator('#o3p-faltam .an-linha-cab', { hasText: 'Linha B' })).toContainText('Montar o dia da linha');
  await expect(app.locator('#o3p-portec')).toContainText('Técnica Aurora Exemplo');
  expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // montar o dia já traz a OS da Aurora
  await app.locator('#o3p-faltam .an-linha-cab', { hasText: 'Linha B' }).getByText('Montar o dia da linha').click();
  await expect(app.locator('#ml-lista')).toContainText('Avaliação Aurora de 17/11/2026');
  await app.locator('#ml-fechar').click();
  // na mão
  await app.evaluate(() => abrirOrdens());
  await app.locator('#os-o360').click();
  await app.locator('#o3f-prod-busca').click();
  await app.locator('#o3f-prod-busca').fill('Fulano');
  await app.locator('#o3f-prod-lista .picker-item', { hasText: 'Fulano' }).first().click();
  await expect(app.locator('#o3f-codigoAurora')).toHaveValue('90001');
  await app.locator('#o3f-dataAvaliacao').fill('2026-11-20');
  await app.locator('#o3f-o-vacuoUnidadeFinal').fill('44,5');
  await app.locator('#o3f-puls input').nth(3).fill('5,4');
  await app.locator('#o3f-rapidos').getByText('Trocar teteiras').click();
  await app.locator('#o3f-add-item').click();
  await app.locator('#o3f-itens input').last().fill('Limpar a sala');
  await app.locator('#o3f-itens select').last().selectOption('produtor');
  await app.evaluate(() => { const c = document.createElement('canvas'); c.width = 30; c.height = 40; const u = c.toDataURL('image/jpeg'); fotosForm.push({ id: 'folha1', full: u, mini: u, w: 30, h: 40, nova: true }); renderFotosForm(); });
  await app.locator('#o3f-salvar').click();
  await expect(app.locator('#modal-o360-form')).toBeHidden();
  const r = await app.evaluate(async () => { const v = await lerDocumento('produtores/ex1/visitas/o360_90001_20261120'), d = v.ordenha360; return [v.status, v.motivo, d.antes.vacuo, d.antes.pulsadores.length, d.antes.pulsadores[0].limp, d.tarefas[0].texto, d.doProdutor[0], d.folhas.length, v.fotos.length, fotoCtx === FOTO_CTX_VISITA]; });
  expect(r).toEqual(['aberta', 'Avaliação Aurora de 20/11/2026', 44.5, 1, 5.4, 'Trocar teteiras', 'Limpar a sala', 1, 0, true]);
  // o mesmo de novo não entra
  await app.locator('#os-o360').click();
  await app.locator('#o3f-prod-busca').click();
  await app.locator('#o3f-prod-busca').fill('Fulano');
  await app.locator('#o3f-prod-lista .picker-item', { hasText: 'Fulano' }).first().click();
  await app.locator('#o3f-dataAvaliacao').fill('2026-11-20');
  await app.locator('#o3f-rapidos').getByText('Medir a bomba').click();
  await app.locator('#o3f-salvar').click();
  await expect(app.locator('#dialogo-msg')).toContainText('já foi importado');
});

test('iPhone: o campo aceita qualquer arquivo e o app confere o conteúdo (.json e .txt)', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  for (const id of ['o3-arq', 'o3c-arq']) expect(await app.locator('#' + id).getAttribute('accept')).toBeNull();
  await app.evaluate(() => { abrirAdmin(); $('adm-sec-o360').open = true; });
  const por = (name, mimeType, t) => app.locator('#o3-arq').setInputFiles({ name, mimeType, buffer: Buffer.from(t) });
  await por('vazio.json', 'application/json', '  ');
  await aviso(app, 'O arquivo está vazio.');
  await por('foto.jpg', 'image/jpeg', '\u00ff\u00d8 foto');
  await aviso(app, 'Este arquivo não é do Ordenha360 da Aurora.');
  await por('cortado.json', '', texto.slice(0, 700));
  await aviso(app, 'O arquivo está cortado: falta o final.');
  for (const [n, m] of [['aurora.json', ''], ['aurora.json', 'application/octet-stream'], ['aurora.txt', 'text/plain']]) {
    await por(n, m, '\uFEFF' + texto);
    await expect(app.locator('#o3i-lista .o3i-card')).toHaveCount(2);
    await app.locator('#o3i-cancelar').click();
    await expect(app.locator('#modal-o360')).toBeHidden();
  }
});

test('colar o texto: com e sem as marcas, cortado, vazio, de outra coisa e de outra versão', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  await app.evaluate(() => { abrirAdmin(); $('adm-sec-o360').open = true; });
  await app.locator('#o3-colar').click();
  await expect(app.locator('#modal-o360-ler')).toBeVisible();
  await expect(app.locator('#o3c-arq-box')).toBeHidden();
  expect((await app.locator('#o3c-texto').boundingBox()).height).toBeGreaterThan(200);
  expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const [t, msg] of [['', 'Cole o texto antes de continuar.'], ['oi, tudo bem?', 'Este texto não é do Ordenha360 da Aurora.'], ['{"a":1}', 'Este texto não é do Ordenha360 da Aurora.'],
    [JSON.stringify({ ...EXEMPLO, versao: 2 }), 'Este texto é da versão 2. O app lê a versão 1.'], [JSON.stringify({ ...EXEMPLO, versao: undefined }), 'Este texto não diz a versão.'],
    [JSON.stringify({ ...EXEMPLO, relatorios: [] }), 'não tem nenhum relatório'], [texto.slice(40), 'falta o começo'], [texto.replace('"municipio":', '"municipio"'), 'tem uma parte errada'],
    [cerca + 'json\n' + texto.slice(0, 500), 'falta o final'], [texto.slice(0, 12), 'falta o final']]) {
    await colar(app, t);
    await aviso(app, msg);
    await expect(app.locator('#o3c-texto')).toHaveValue(t);   // o que foi colado continua na caixa
  }
  // cortado em qualquer lugar nunca passa
  expect(await app.evaluate(t => { let passou = 0, semAviso = 0; for (let i = 1; i < t.length; i += 37) { const r = o3LerTexto(t.slice(0, i)); if (r.d) passou++; else if (!/falta o final/.test(r.erro)) semAviso++; } return [passou, semAviso]; }, texto)).toEqual([0, 0]);
  for (const t of [texto, JSON.stringify(EXEMPLO), cerca + 'json\n' + texto + '\n' + cerca, cerca + '\n' + texto + '\n' + cerca, 'Aqui está o arquivo:\n' + cerca + 'json\n' + texto + '\n' + cerca + '\nBom trabalho!',
    cerca + 'json ' + JSON.stringify(EXEMPLO) + cerca, 'json\n' + texto, texto + '\n' + cerca, texto.replace(/"/g, '\u201D')]) {
    if (await app.locator('#modal-o360-ler').isHidden()) await app.locator('#o3-colar').click();
    await colar(app, t);
    await expect(app.locator('#o3i-lista .o3i-card')).toHaveCount(2);
    await expect(app.locator('#modal-o360-ler')).toBeHidden();
    await app.locator('#o3i-cancelar').click();
  }
  // importa colado e não duplica com o arquivo
  await app.locator('#o3-colar').click();
  await colar(app, cerca + 'json\n' + texto + '\n' + cerca);
  await app.locator('#o3i-importar').click();
  await aviso(app, '2 OS criadas');
  await previa(app);
  await expect(app.locator('#o3i-lista')).toContainText('Já importado');
  await expect(app.locator('#o3i-importar')).toBeDisabled();
});

test('Manutenção → Relatório da Aurora: importar sem entrar na Administração', async ({ app }) => {
  await entrarDemo(app);
  await semear(app);
  await app.evaluate(() => abrirOrdens());
  await app.locator('#os-o360').click();
  await app.locator('#o3f-rapidos').getByText('Trocar teteiras').click();
  await app.locator('#o3f-importar').click();
  await expect(app.locator('#o3c-arq-box')).toBeVisible();
  await expect(app.locator('#modal-o360-form')).toBeHidden();
  // desistir volta para o que estava sendo preenchido
  await app.locator('#o3c-cancelar').click();
  await expect(app.locator('#o3f-itens input')).toHaveValue('Trocar teteiras');
  await app.locator('#o3f-importar').click();
  await app.locator('#o3c-arq').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from(texto) });
  await expect(app.locator('#o3i-lista .o3i-card')).toHaveCount(2);
  await app.locator('#o3i-cancelar').click();
  await expect(app.locator('#o3f-itens input')).toHaveValue('Trocar teteiras');
  await app.locator('#o3f-cancelar').click();
  // sem nada preenchido, terminou de importar: fecha tudo
  await app.locator('#os-o360').click();
  await app.locator('#o3f-importar').click();
  await colar(app, texto);
  await app.locator('#o3i-importar').click();
  await aviso(app, '2 OS criadas');
  await expect(app.locator('.modal-backdrop:visible')).toHaveCount(0);
  expect(await app.evaluate(() => ordensIndice.filter(o => o.ordenha360).length)).toBe(2);
});

test('quem não é administrador não importa', async ({ app }) => {
  await entrarDemo(app, { como: 'manutencao' });
  await app.evaluate(() => abrirOrdens());
  await app.locator('#os-o360').click();
  await app.locator('#o3f-importar').click();
  await aviso(app, 'Só o administrador pode importar');
  await expect(app.locator('#modal-o360-ler')).toBeHidden();
  await expect(app.locator('#modal-o360-form')).toBeVisible();   // lançar na mão continua
  // nem chamando direto
  expect(await app.evaluate(d => o3Previa(d), EXEMPLO)).toBe(false);
  await aviso(app, 'Só o administrador pode importar');
  await expect(app.locator('#modal-o360')).toBeHidden();
  expect(await app.evaluate(() => ordensIndice.some(o => o.ordenha360))).toBe(false);
});
