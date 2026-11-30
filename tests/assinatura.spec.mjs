// assinatura do produtor: concluir sem ela, colher depois (uma ou várias), a lista, a opção "Exigir" e os PDFs
import { test, expect, entrarDemo, ultimaOS, jsPDF } from './ajuda.mjs';

const novaOS = async (app, pid) => {
  await app.evaluate(pid => { openProdutor(pid || produtores[0].id, { aba: 'visitas' }); openVisitaModal(null, { status: 'andamento', categoria: 'ordenha', motivo: 'teste', tecnicoId: viewerId }); }, pid);
  await app.evaluate(() => OS_DOBRAS.forEach(d => abrirDobraOS(d[0])));
  await app.locator('#visita-desc').fill('Serviço de teste');
};
const fecharPerguntas = async app => {
  await app.waitForTimeout(350);
  await app.evaluate(() => { if (!$('modal-local').hidden) fecharLocal(); });
  await app.waitForTimeout(200);
  await app.evaluate(() => { document.querySelectorAll('.modal-backdrop').forEach(m => { m.hidden = true; }); });
};
// OS já concluída sem assinatura, direto no banco da demonstração
const semear = (app, l) => app.evaluate(l => l.forEach(x => {
  const agora = Date.now();
  gravarOS(x.pid, x.id, { numero: x.numero, status: 'concluida', tipo: 'visita', categoria: 'ordenha', data: todayISO(), motivo: '', descricao: x.desc, pecas: [], totalPecas: 0, maoDeObra: 0, total: 0,
    fotos: [], assinatura: null, semAssinatura: true, tecnicoId: x.tec || null, concluidaEm: agora, criadoPor: viewerId, criadoEm: agora, historico: [] });
}), l);
const rabiscar = async (app, sel) => {
  const cv = app.locator(sel);
  await cv.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await app.waitForTimeout(400);
  const b = await cv.boundingBox();
  await app.mouse.move(b.x + 40, b.y + 60); await app.mouse.down(); await app.mouse.move(b.x + 120, b.y + 30, { steps: 5 }); await app.mouse.move(b.x + 180, b.y + 70, { steps: 5 }); await app.mouse.up();
};
const espiarPdf = app => app.evaluate(() => { window.__textos = []; const o = registrarFontePdf; window.registrarFontePdf = d => { const x = o(d), t = x.text; x.text = function (s) { window.__textos.push([].concat(s).join(' ')); return t.apply(this, arguments); }; return x; }; });
const cabe = app => app.evaluate(() => [...document.querySelectorAll('.modal-backdrop')].filter(m => !m.hidden).every(m => { const c = m.firstElementChild; return c.scrollWidth <= c.clientWidth + 2 && c.getBoundingClientRect().right <= innerWidth + 1; }));

test('conclui sem assinatura, colhe depois e nada mais da OS muda', async ({ app }) => {
  await entrarDemo(app);
  await novaOS(app);
  await app.evaluate(async () => { await carregarCatalogo(); porPecaNaOS(catCache.itens.find(x => /CANZIL/.test(x.descricao)), 2); renderPecasOS(); });
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#modal-visita')).toBeHidden();
  await expect(app.locator('#dialogo')).toBeHidden();   // não pergunta nada da assinatura
  await expect(app.locator('#aviso-rapido')).toHaveText('Concluída sem assinatura — dá para colher depois');
  const o = await ultimaOS(app);
  expect([o.status, o.semAssinatura, o.temAssinatura]).toEqual(['concluida', true, false]);
  await fecharPerguntas(app);
  const foto = () => app.evaluate(id => { const v = visitas.find(x => x.id === id), z = vendasTodas.find(x => x.osId === id); return JSON.stringify([v.pecas, v.totalPecas, v.total, v.descricao, v.status, v.concluidaEm, v.data, v.estoqueBaixa || null, z ? [z.itens, z.valorTotal, z.atualizadoEm || 0] : null]); }, o.id);
  await app.waitForFunction(id => visitas.some(v => v.id === id), o.id);
  await app.waitForTimeout(500);
  const antes = await foto();
  const card = app.locator('#visita-list [data-os="' + o.id + '"]');
  await expect(card).toContainText('Sem assinatura do produtor');
  await card.getByText('Colher assinatura agora').click();
  await expect(app.locator('#modal-assinar')).toBeVisible();
  await expect(app.locator('#as-lista')).toBeHidden();   // só a área de assinatura
  await app.locator('#as-salvar').click();
  await expect(app.locator('#dialogo-msg')).toHaveText('Falta a assinatura.');
  await app.locator('#dialogo-ok').click();
  await rabiscar(app, '#as-canvas');
  expect(await cabe(app)).toBe(true);
  await app.locator('#as-salvar').click();
  await expect(app.locator('#modal-assinar')).toBeHidden();
  await app.waitForFunction(id => { const v = visitas.find(x => x.id === id); return v && v.assinatura && v.semAssinatura === false; }, o.id);
  expect(await foto()).toBe(antes);
  const d = await app.evaluate(id => { const v = visitas.find(x => x.id === id); return [v.assinatura.slice(0, 22), v.assinadaEm > v.concluidaEm, v.assinadoPor, v.historico[v.historico.length - 1].acao]; }, o.id);
  expect(d).toEqual(['data:image/png;base64,', true, await app.evaluate(() => produtores[0].nome), 'assinou']);
  await expect(card.getByText('Colher assinatura agora')).toHaveCount(0);
  expect(await app.evaluate(id => { const x = ordensIndice.find(y => y.id === id); return [x.temAssinatura, x.semAssinatura]; }, o.id)).toEqual([true, false]);
});

test('produtor ausente com foto não fica pendente; OS antiga sem assinatura não entra', async ({ app }) => {
  await entrarDemo(app);
  expect(await app.evaluate(() => [ordensIndice.some(o => osConcluida(o) && !o.temAssinatura), listaSemAssin().length])).toEqual([true, 0]);
  await novaOS(app);
  await app.locator('#os-ausente').check();
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#dialogo-msg')).toContainText('a foto do local (produtor ausente)');
  await app.locator('#dialogo-ok').click();
  await app.evaluate(() => { fotosForm.push({ id: 'f1', mini: 'data:image/png;base64,iVBORw0KGgo=' }); });
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#modal-visita')).toBeHidden();
  const o = await ultimaOS(app);
  expect([o.status, o.produtorAusente, !!o.semAssinatura]).toEqual(['concluida', true, false]);
});

test('a ficha mostra a faixa e assina várias de uma vez', async ({ app }) => {
  await entrarDemo(app);
  const pid = await app.evaluate(() => produtores[1].id);
  await semear(app, [{ pid, id: 'sa1', numero: 9001, desc: 'Trocou a teteira' }, { pid, id: 'sa2', numero: 9002, desc: 'Regulou o vácuo' }]);
  await app.evaluate(pid => openProdutor(pid), pid);
  await expect(app.locator('#ficha-sem-assin')).toHaveText('2 OS sem assinatura · Assinar agora');
  await app.locator('#ficha-sem-assin').click();
  await expect(app.locator('#as-lista .as-os')).toHaveCount(2);
  await expect(app.locator('#as-lista')).toContainText('Trocou a teteira');
  await expect(app.locator('#as-lista')).toContainText('Regulou o vácuo');
  await expect(app.locator('#as-lista')).not.toContainText(/custo|margem|comiss/i);
  await rabiscar(app, '#as-canvas');
  await app.locator('#as-salvar').click();
  await expect(app.locator('#ficha-sem-assin')).toBeHidden();
  await app.waitForFunction(() => ['sa1', 'sa2'].every(id => { const v = visitas.find(x => x.id === id); return v && v.assinatura && !v.semAssinatura; }));
  expect(await app.evaluate(() => listaSemAssin().length)).toBe(0);
});

test('lista "OS sem assinatura": por linha, por técnico e o contador do Início', async ({ app }) => {
  await entrarDemo(app);
  const [p0, p1, outro, eu] = await app.evaluate(() => [produtores[0].id, produtores[1].id, 'outro-tecnico', viewerId]);
  await semear(app, [{ pid: p0, id: 'sa1', numero: 9001, desc: 'Um', tec: eu }, { pid: p1, id: 'sa2', numero: 9002, desc: 'Dois', tec: outro }]);
  await app.evaluate(() => showView('home'));
  await expect(app.locator('#ini-sem-assin')).toContainText('1 OS sem assinatura');
  expect(await app.locator('#ini-sem-assin').evaluate(e => { const [r, g, b] = getComputedStyle(e).color.match(/\d+/g).map(Number); return r > g + 40 && r > b + 40; })).toBe(false);
  await app.evaluate(() => abrirMais());
  await expect(app.locator('#mais-sem-assin-n')).toHaveText('2');
  await app.locator('#mais-sem-assin').click();
  await expect(app.locator('#sa-lista .sa-item')).toHaveCount(2);
  const linhas = await app.evaluate(() => [...new Set(listaSemAssin().map(o => chaveLinha(produtorPorId(o.produtorId)).rotulo))].length);
  await expect(app.locator('#sa-lista .prev-linha')).toHaveCount(linhas);
  await app.locator('#sa-modo [data-m=tecnico]').click();
  await expect(app.locator('#sa-lista .prev-linha')).toHaveCount(2);
  await app.locator('#sa-tecnico').selectOption(eu);
  await expect(app.locator('#sa-lista .sa-item')).toHaveCount(1);
  expect(await cabe(app)).toBe(true);
  await app.locator('#sa-lista .sa-item').click();
  await expect(app.locator('#visita-list [data-os=sa1]')).toContainText('Colher assinatura agora');
});

test('"Exigir assinatura" ligado barra como antes', async ({ app }) => {
  await entrarDemo(app);
  await app.evaluate(() => { abrirAdmin(); $('adm-sec-assin').open = true; });
  await expect(app.locator('#adm-assin-exigir')).not.toBeChecked();
  await app.locator('#adm-assin-exigir').check();
  await novaOS(app);
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#dialogo-msg')).toHaveText('Para concluir, falta a assinatura do produtor.');
  await app.locator('#dialogo-ok').click();
  await expect(app.locator('#modal-visita')).toBeVisible();
  await rabiscar(app, '#os-assin-canvas');
  await app.locator('#visita-concluir').click();
  await expect(app.locator('#modal-visita')).toBeHidden();
  expect((await ultimaOS(app)).temAssinatura).toBe(true);
});

test('PDF da OS: "Sem assinatura do produtor" e, depois, "assinado em"; envia sem assinatura', async ({ app }) => {
  await app.addInitScript(() => { window.__enviado = []; navigator.canShare = () => true; navigator.share = async d => { window.__enviado.push(d.files[0].name); }; });
  await jsPDF(app);
  await entrarDemo(app);
  await espiarPdf(app);
  await novaOS(app);
  await app.locator('#visita-enviar').click();
  await expect.poll(() => app.evaluate(() => __enviado.length), { timeout: 20000 }).toBe(1);
  let t = (await app.evaluate(() => __textos)).join('|');
  expect(t).toContain('Sem assinatura do produtor');
  expect(t).not.toMatch(/assinado em/);
  const o = await ultimaOS(app);
  await fecharPerguntas(app);
  await app.waitForFunction(id => visitas.some(v => v.id === id), o.id);
  await app.evaluate(id => abrirAssinar([{ ...visitas.find(v => v.id === id), produtorId: currentProdutorId }]), o.id);
  await rabiscar(app, '#as-canvas');
  await app.locator('#as-salvar').click();
  await app.waitForFunction(id => !!visitas.find(v => v.id === id).assinatura, o.id);
  await app.evaluate(async id => { __textos.length = 0; await gerarPdfOS(visitas.find(v => v.id === id), currentProdutorId, null); }, o.id);
  t = (await app.evaluate(() => __textos)).join('|');
  expect(t).not.toContain('Sem assinatura do produtor');
  expect(t).toContain('assinado em ' + await app.evaluate(() => new Date().toLocaleDateString('pt-BR')));
});

test('retorno para a Aurora sem assinatura', async ({ app }) => {
  await jsPDF(app);
  await entrarDemo(app);
  await espiarPdf(app);
  const pdf = extra => app.evaluate(async extra => {
    __textos.length = 0;
    const v = { id: 'x1', numero: 77, status: 'concluida', tipo: 'visita', categoria: 'ordenha', data: todayISO(), fotos: [], assinatura: null, semAssinatura: true,
      ordenha360: { codigoAurora: '1', produtor: 'Exemplo', dataAvaliacao: todayISO(), tarefas: [{ id: 't1', texto: 'Trocar', sit: 'arrumado' }], antes: {}, depois: {} }, ...extra };
    await pdfO360(v, produtores[0].id);
    return __textos.join('|');
  }, extra);
  expect(await pdf({})).toContain('Sem assinatura do produtor');
  expect(await pdf({ produtorAusente: true })).not.toContain('Sem assinatura do produtor');
  const t = await pdf({ assinatura: await app.evaluate(() => demoAssinatura('Exemplo')), assinadaEm: 1764500000000, semAssinatura: false });
  expect(t).not.toContain('Sem assinatura do produtor');
  expect(t).toContain('assinado em');
});
