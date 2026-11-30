// primeiro dia de uso: banco vazio, dois aparelhos, sem sinal, login vencido e banco zerado
import { test as base, expect } from '@playwright/test';
import { criarNuvem, PESSOAS } from './nuvem.mjs';

const test = base.extend({
  nuvem: async ({}, use) => use(criarNuvem()),
  aparelho: async ({ browser, baseURL, nuvem }, use, info) => {
    const erros = [], ctxs = [];
    await use(async (quem, ctxDe) => {
      const { viewport, isMobile, hasTouch } = info.project.use;
      const ctx = ctxDe || await browser.newContext({ baseURL, viewport, isMobile, hasTouch, serviceWorkers: 'block', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', reducedMotion: 'reduce' });
      ctxs.push(ctx);
      const p = await ctx.newPage();
      p.on('pageerror', e => erros.push(quem + ': ' + (e.stack || e.message)));
      p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|ERR_BLOCKED|404 \(Not Found\)/.test(m.text())) erros.push(quem + ': ' + m.text()); });
      await p.route(u => !u.href.startsWith(baseURL), r => r.abort());
      await nuvem.ligar(p, quem);
      await p.goto('/');
      await entrar(p);
      return p;
    });
    for (const c of ctxs) await c.close().catch(() => {});
    expect(erros, 'erros no console').toEqual([]);
  }
});
async function entrar(p) {
  await p.waitForFunction(() => acesso.estado === 'ativo');
  await p.waitForTimeout(300);
  if (await p.locator('#btn-entrar').isVisible()) await p.locator('#btn-entrar').click();
  await expect(p.locator('#view-home')).toBeVisible();
  await p.waitForFunction(() => !!dbRef && vendasOk && restoLigado && antigasProntas);
}
const tecnicoAtivo = n => n.por('usuarios/' + PESSOAS.tec.id, { papel: 'tecnico', situacao: 'ativo', apelido: 'Tec', permissoes: { produtores: 2, visitas: 2, equipamentos: 2, vendas: 2, preventivas: 2, pecas: 1, estoque: 2 } });
const criar = (p, i) => p.evaluate(i => {
  gravar('set', 'produtores/' + i.pid, { nome: i.nome, cidade: 'Teste', atividades: ['leite'], criadoPor: viewerId, criadoEm: Date.now() });
  gravarOS(i.pid, i.os, { numero: proximoNumeroOS(), status: 'aberta', tipo: 'corretiva', categoria: 'ordenha', data: todayISO(), motivo: i.nome, produtorId: i.pid, produtorNome: i.nome, criadoPor: viewerId, criadoEm: Date.now() });
}, i);
const rede = (p, ligada) => p.evaluate(l => { window.__semNet = !l; if (l) enviarFila(); }, ligada);
const filaVazia = p => p.waitForFunction(() => { if (!enviandoFila) enviarFila(); return !fila.length; }, null, { timeout: 30000, polling: 300 });

test('primeiro dia: banco vazio, o técnico vê na hora o que o Administrador lança', async ({ nuvem, aparelho }) => {
  tecnicoAtivo(nuvem);
  const a = await aparelho('dono'), t = await aparelho('tec');
  for (const p of [a, t]) expect(await p.evaluate(() => [produtores.length, ordensIndice.length, vendasTodas.length, proximoNumeroOS(), proximoNumeroVenda(), proximoNumeroOrc()])).toEqual([0, 0, 0, 1, 1, 1]);
  await criar(a, { pid: 'p1', os: 'o1', nome: 'Primeiro' });
  await filaVazia(a);
  await t.waitForFunction(() => produtores.length === 1 && ordensIndice.length === 1);
  expect(await t.evaluate(() => [ordensIndice[0].numero, proximoNumeroOS()])).toEqual([1, 2]);
  await t.evaluate(() => { const o = ordensIndice[0]; gravarOS(o.produtorId, o.id, { ...o, status: 'concluida' }, { status: 'concluida' }); });
  await a.waitForFunction(() => ordensIndice[0] && ordensIndice[0].status === 'concluida');
  expect(nuvem.recusas).toEqual([]);
});

test('os dois sem sinal: nada se perde, nada dobra e cada OS fica com um número', async ({ nuvem, aparelho }) => {
  tecnicoAtivo(nuvem);
  const a = await aparelho('dono'), t = await aparelho('tec');
  await rede(a, false); await rede(t, false);
  await criar(a, { pid: 'p1', os: 'o1', nome: 'Do Admin' });
  await criar(t, { pid: 'p2', os: 'o2', nome: 'Do Tecnico' });
  await t.waitForTimeout(600);
  expect(nuvem.contar(/^(produtores|ordens)\//)).toBe(0);
  await rede(a, true); await filaVazia(a);
  await rede(t, true); await filaVazia(t);
  for (const p of [a, t]) await p.waitForFunction(() => produtores.length === 2 && ordensIndice.length === 2);
  await expect.poll(() => [nuvem.docs.get('ordens/o1').numero, nuvem.docs.get('ordens/o2').numero].sort().join(), { timeout: 20000 }).toBe('1,2');
  await filaVazia(a); await filaVazia(t);
  expect(nuvem.contar(/^produtores\/[^/]+$/)).toBe(2);
  expect(nuvem.contar(/^ordens\//)).toBe(2);
  expect(nuvem.contar(/visitas\//)).toBe(2);
});

test('login vencido com sinal fraco: o registro espera na fila, não é descartado', async ({ nuvem, aparelho }) => {
  tecnicoAtivo(nuvem);
  const t = await aparelho('tec');
  nuvem.semLogin.add('tec');   // o banco responde "permission denied", como faz com quem está sem login
  await criar(t, { pid: 'p1', os: 'o1', nome: 'Não pode sumir' });
  await t.waitForFunction(() => filaTravada);
  expect(await t.evaluate(() => [fila.length > 1, produtores.length, ordensIndice.length])).toEqual([true, 1, 1]);
  nuvem.semLogin.clear();
  await filaVazia(t);
  expect([nuvem.contar(/^produtores\/p1$/), nuvem.contar(/^ordens\//), nuvem.contar(/visitas\//)]).toEqual([1, 1, 1]);
});

test('recusa de verdade (sem permissão) continua saindo da fila', async ({ nuvem, aparelho }) => {
  tecnicoAtivo(nuvem);
  const t = await aparelho('tec');
  const r = await t.evaluate(() => gravar('set', 'config/geral', { x: 1 }));
  expect(r.recusado).toBe('invalid_argument');
  expect(await t.evaluate(() => fila.filter(o => o.caminho === 'config/geral').length)).toBe(0);
});

test('o que chega enquanto a lista carrega não some da tela', async ({ nuvem, aparelho }) => {
  const a = await aparelho('dono');
  await a.evaluate(() => gravar('set', 'produtores/p1', { nome: 'Um', atividades: ['leite'], criadoEm: 1 }));
  await a.waitForFunction(() => produtores.length === 1 && !fila.length);
  nuvem.atraso = 1500;
  await a.evaluate(() => { window.__canal('CHANNEL_ERROR'); window.__canal('SUBSCRIBED'); });   // o sinal voltou: recarrega tudo
  await a.waitForTimeout(400);
  nuvem.por('produtores/p2', { nome: 'Dois', atividades: ['leite'], criadoEm: 2 });
  nuvem.tirar('produtores/p1');
  await a.waitForTimeout(3000);
  await expect.poll(() => a.evaluate(() => produtores.map(p => p.nome).join()), { timeout: 8000 }).toBe('Dois');
});

test('banco zerado: o aparelho que tinha dados antigos abre vazio, sem mandar nada de volta', async ({ nuvem, aparelho }) => {
  tecnicoAtivo(nuvem);
  const t = await aparelho('tec'), ctx = t.context();
  await criar(t, { pid: 'p1', os: 'o1', nome: 'Antigo' });
  await criar(t, { pid: 'p2', os: 'o2', nome: 'Antigo 2' });
  await filaVazia(t);
  await t.waitForTimeout(800);
  await t.close();
  nuvem.zerar(/^(produtores|ordens|vendas|orcamentos|anotacoes|encaminhamentos|etiquetas|atividades)\//);
  const n = await aparelho('tec', ctx);
  await n.waitForFunction(() => produtores.length === 0 && ordensIndice.length === 0);
  await n.waitForTimeout(1500);
  expect(await n.evaluate(() => [proximoNumeroOS(), fila.length, produtores.length])).toEqual([1, 0, 0]);
  expect(nuvem.contar(/^(produtores|ordens)\//)).toBe(0);
  await n.reload();
  await entrar(n);
  expect(await n.evaluate(() => [produtores.length, ordensIndice.length])).toEqual([0, 0]);
});

test('peças da Aurora: o Administrador escolhe, muda uma por vez e o técnico recebe; o técnico não grava', async ({ nuvem, aparelho }) => {
  tecnicoAtivo(nuvem);
  const a = await aparelho('dono'), t = await aparelho('tec');
  await a.evaluate(() => { o3Lembrar('Teteiras', { id: 'p1', pecaId: 'p1', descricao: 'Teteira A', codigo: 'A' }); });
  await filaVazia(a);
  await a.evaluate(() => { o3Lembrar('Copo coletor', { id: 'p2', pecaId: 'p2', descricao: 'Copo B', codigo: 'B' }); });
  await filaVazia(a);
  await t.waitForFunction(() => Object.keys(o3PecasCfg).length === 2);
  expect(Object.keys(nuvem.docs.get('config/o360Pecas').pecas).sort()).toEqual(['copo coletor', 'teteira']);
  await a.evaluate(() => o3Lembrar('Teteiras', null));
  await filaVazia(a);
  await t.waitForFunction(() => Object.keys(o3PecasCfg).join() === 'copo coletor');
  await t.evaluate(() => o3Lembrar('Teteiras', { id: 'p9', pecaId: 'p9', descricao: 'X', codigo: '' }));
  await filaVazia(t);
  expect(nuvem.docs.get('config/o360Pecas').pecas.teteira).toBe(null);
  expect(nuvem.recusas).toEqual([]);
});

// ---------- cadastrar produtor: "+ Novo" da barra e "+ Novo produtor" da lista ----------
async function cadastrar(p, nome, whats) {
  await expect(p.locator('#modal-cadastro-rapido')).toBeVisible();
  await p.locator('#cr-nome').fill(nome);
  await p.locator('#cr-whats').fill(whats);
  await p.locator('#cr-cidade').selectOption('Seara');
  await p.locator('#cr-linha').selectOption('Linha Um');
  await p.locator('#cr-salvar').click();
  await expect(p.locator('#modal-cadastro-rapido')).toBeHidden();
}
const pelaBarra = async p => { await p.locator('#tab-novo').click(); await expect(p.locator('#modal-novo')).toBeVisible(); };
// com o banco vazio (primeiro cadastro) e com a lista já cheia
test('novo produtor: o técnico com permissão cadastra pela barra e pela lista', async ({ nuvem, aparelho }) => {
  tecnicoAtivo(nuvem);
  nuvem.por('config/regioes', { cidades: [{ nome: 'Seara', linhas: [{ nome: 'Linha Um', tecnicoId: '' }] }] });
  const t = await aparelho('tec'), cabe = () => t.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  await t.evaluate(() => showView('produtores'));
  await expect(t.locator('#produtor-novo')).toBeVisible();
  await expect(t.locator('#produtor-busca')).toBeHidden();
  await t.locator('#produtor-novo').click();
  await cadastrar(t, 'Da Lista', '49999990001');
  await expect(t.locator('#produtor-list')).toContainText('Da Lista');
  await pelaBarra(t);
  expect((await t.locator('#modal-novo .novo-op:visible .novo-nome').allTextContents()).map(x => x.trim())).toEqual(['Manutenção', 'Venda', 'Novo produtor']);
  await expect(t.locator('#novo-produtor .novo-sub')).toHaveText('Cadastro rápido: nome, WhatsApp, cidade e linha');
  await t.locator('#novo-produtor').click();
  await cadastrar(t, 'Da Barra', '49999990002');
  await expect(t.locator('#produtor-list')).toContainText('Da Barra');
  // ao lado da busca, na mesma linha, sem passar da largura
  const [b, n] = [await t.locator('#produtor-busca').boundingBox(), await t.locator('#produtor-novo').boundingBox()];
  expect(Math.abs(b.y + b.height / 2 - n.y - n.height / 2)).toBeLessThan(6);
  expect(b.width).toBeGreaterThan(120);
  expect(await cabe()).toBe(true);
  await expect(t.locator('#fab-add-produtor')).toBeHidden();
  await filaVazia(t);
  const salvos = [...nuvem.docs].filter(([k]) => /^produtores\/[^/]+$/.test(k)).map(([, d]) => [d.nome, d.cidade, d.linha].join('|')).sort();
  expect(salvos).toEqual(['Da Barra|Seara|Linha Um', 'Da Lista|Seara|Linha Um']);
  expect(nuvem.recusas).toEqual([]);
});

test('novo produtor: quem não tem permissão não vê nenhum dos dois', async ({ nuvem, aparelho }) => {
  tecnicoAtivo(nuvem);
  const u = nuvem.docs.get('usuarios/' + PESSOAS.tec.id);
  nuvem.por('usuarios/' + PESSOAS.tec.id, { ...u, permissoes: { ...u.permissoes, produtores: 1 } });
  const t = await aparelho('tec');
  const confere = async () => {
    await t.evaluate(() => showView('produtores'));
    await expect(t.locator('#produtor-novo')).toBeHidden();
    await expect(t.locator('#view-produtores').getByText('Novo produtor').filter({ visible: true })).toHaveCount(0);
    await pelaBarra(t);
    await expect(t.locator('#novo-vr')).toBeVisible();
    await expect(t.locator('#novo-produtor')).toBeHidden();
    await t.locator('#novo-cancelar').click();
  };
  await confere();
  nuvem.por('produtores/p1', { nome: 'Um', atividades: ['leite'], criadoEm: 1 });
  await t.waitForFunction(() => produtores.length === 1);
  await confere();
  await expect(t.locator('#produtor-busca')).toBeVisible();
});
