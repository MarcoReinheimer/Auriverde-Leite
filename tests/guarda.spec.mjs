// modo sem internet: fila e espelho no IndexedDB; fotos no Storage (com um Storage de mentira)
import { test, expect } from './ajuda.mjs';

const pronto = p => p.waitForFunction(() => dbDecidido && filaLida);
const naGuarda = (p, k = 'auriverde_fila_envio') => p.evaluate(async k => (await lerFilaGuarda(k)).map(o => [o.caminho, o.dados && o.dados.v]), k);
// deixa o app sem banco: tudo o que for gravado espera na fila
const SEM_BANCO = () => { window.__semBanco = true; const t = setInterval(() => { if (window.claude && !window.claude.__x) { clearInterval(t); const c = window.claude; window.claude = { __x: 1, use: n => n === 'db' ? Promise.resolve(null) : c.use(n) }; } }, 0);
  let real; Object.defineProperty(window, 'claude', { configurable: true, get: () => real, set: c => { real = { ...c, use: n => n === 'db' ? Promise.resolve(null) : c.use(n) }; } }); clearInterval(t); };

test('copia a fila e o espelho do localStorage uma vez só, sem perder nem duplicar', async ({ app }) => {
  await app.addInitScript(SEM_BANCO);
  await app.goto('/manifest.webmanifest');
  await app.evaluate(() => {
    localStorage.setItem('auriverde_fila_envio', JSON.stringify([1, 2, 3].map(i => ({ id: 'op' + i, tipo: 'set', caminho: 'anotacoes/a' + i, dados: { v: i }, em: i }))));
    localStorage.setItem('auriverde_espelho_vendas', JSON.stringify([{ id: 'v1', data: '2026-01-01' }]));
    localStorage.setItem('auriverde_rota', '{"data":"x"}');
  });
  for (let vez = 0; vez < 3; vez++) {
    await app.goto('/'); await pronto(app);
    expect(await naGuarda(app)).toEqual([['anotacoes/a1', 1], ['anotacoes/a2', 2], ['anotacoes/a3', 3]]);
    expect(await app.evaluate(async () => [(await garantirEspelho('vendas'), lerEspelho('auriverde_espelho_vendas', []).length), localStorage.getItem('auriverde_fila_envio'), localStorage.getItem('auriverde_espelho_vendas'), localStorage.getItem('auriverde_rota')]))
      .toEqual([1, null, null, '{"data":"x"}']);
    // a mesma fila de novo no localStorage (a cópia parou no meio, ou uma versão antiga rodou): não duplica
    await app.evaluate(() => localStorage.setItem('auriverde_fila_envio', JSON.stringify([{ id: 'op2', tipo: 'set', caminho: 'anotacoes/a2', dados: { v: 2 }, em: 2 }])));
  }
});

test('40 fotos sem sinal ficam guardadas e sobrevivem a fechar o app', async ({ app }) => {
  await app.addInitScript(SEM_BANCO);
  await app.goto('/'); await pronto(app);
  await app.evaluate(async () => {
    for (let i = 0; i < 40; i++) gravar('foto', 'produtores/p1/fotos/f' + i, { v: i, dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(229000) });
    gravar('set', 'anotacoes/x', { v: 1 }); gravar('update', 'anotacoes/x', { v: 2 });
    await descarregarFila();
  });
  expect(await app.evaluate(() => filaSoNaMemoria)).toBe(false);
  await app.goto('/'); await pronto(app);
  const l = await naGuarda(app);
  expect(l.length).toBe(41);
  expect(l.map(x => x[1])).toEqual([...Array(40).keys()].concat(2));
  expect(await app.evaluate(() => fila.map(o => o.caminho).join()) ).toBe(l.map(x => x[0]).join());
  expect(await app.evaluate(() => JSON.stringify(localStorage).length)).toBeLessThan(20000);
});

test('a Tela do setor não mexe na fila deste aparelho', async ({ app }) => {
  await app.goto('/manifest.webmanifest');
  await app.evaluate(() => localStorage.setItem('auriverde_fila_envio', JSON.stringify([{ id: 'op1', tipo: 'set', caminho: 'anotacoes/a1', dados: { v: 1 }, em: 1 }])));
  await app.goto('/?tv'); await pronto(app); await app.waitForTimeout(800);
  expect(await app.evaluate(() => [JSON.parse(localStorage.getItem('auriverde_fila_envio')).length, fila.length])).toEqual([1, 1]);
  expect(await naGuarda(app)).toEqual([]);
});

test('sem espaço: aviso claro e nada some da memória', async ({ app }) => {
  await app.addInitScript(SEM_BANCO);
  await app.goto('/'); await pronto(app);
  await app.evaluate(async () => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, k) { if (this.name === 'fila') { this.transaction.abort(); throw new DOMException('cheio', 'QuotaExceededError'); } return put.call(this, v, k); };
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (/fila_envio/.test(k)) throw new DOMException('cheio', 'QuotaExceededError'); return set.call(this, k, v); };
    window.__volta = () => { IDBObjectStore.prototype.put = put; Storage.prototype.setItem = set; };
    gravar('set', 'anotacoes/a', { v: 1 }); gravar('set', 'anotacoes/b', { v: 2 });
    await descarregarFila();
  });
  await expect(app.locator('#fila-curto')).toContainText('2 itens ainda não foram enviados — conecte na internet antes de fechar o app');
  await expect(app.locator('#offline-note')).toBeVisible();
  // abriu espaço: guarda e o aviso some
  await app.evaluate(async () => { window.__volta(); await descarregarFila(); });
  expect(await app.evaluate(() => filaSoNaMemoria)).toBe(false);
  expect((await naGuarda(app)).length).toBe(2);
});

const STORAGE = () => {
  const arq = new Map(); let modo = 'ok';
  window.__arq = arq; window.__modo = m => { modo = m; };
  const rede = () => { if (modo === 'fora') { const e = new Error('x'); e.code = 'unavailable'; throw e; } };
  window.auriverdeFotos = {
    async enviar(c, b) { rede(); if (modo === 'sembucket') return false; arq.set(c, modo === 'estraga' ? new Blob(['x']) : b); return true; },
    async baixar(c) { rede(); return arq.get(c) || null; },
    async apagar(c) { rede(); return arq.delete(c); },
    async caminhos() { rede(); return window.__caminhos || []; }
  };
};
const FOTO = 'data:image/jpeg;base64,' + Buffer.from('foto de teste').toString('base64');
const doc = (p, c) => p.evaluate(async c => { const s = await dbRef.doc(c).get(); return s.exists ? s.data() : null; }, c);

test('foto nova vai para o Storage, espera sem sinal e some dos dois lugares ao apagar', async ({ app }) => {
  await app.addInitScript(STORAGE);
  await app.goto('/'); await pronto(app);
  const c = 'produtores/p1/fotos/f1';
  await app.evaluate(f => { __modo('fora'); gravarFoto('p1', { id: 'f1', full: f, mini: 'data:mini', w: 1, h: 1 }, { visitaId: 'v1', criadoEm: 1 }); }, FOTO);
  await expect.poll(() => app.evaluate(() => filaTravada)).toBe(true);
  expect(await doc(app, c)).toBeNull();
  expect((await app.evaluate(async () => { delete fotoCache.f1; return obterFoto('p1', 'f1'); })).url).toBe(FOTO);   // da fila
  await app.evaluate(() => { __modo('ok'); return enviarFila(); });
  const d = await doc(app, c);
  expect([d.storage, d.dataUrl, d.mini, d.visitaId]).toEqual(['p1/f1.jpg', undefined, 'data:mini', 'v1']);
  await app.waitForTimeout(100);
  expect((await app.evaluate(async () => { delete fotoCache.f1; return obterFoto('p1', 'f1'); })).url).toBe(FOTO);   // do Storage
  await app.evaluate(() => gravar('delete', 'produtores/p1/fotos/f1'));
  expect(await doc(app, c)).toBeNull();
  expect(await app.evaluate(() => __arq.size)).toBe(0);
});

test('sem o bucket, a foto vai para o banco como antes', async ({ app }) => {
  await app.addInitScript(STORAGE);
  await app.goto('/'); await pronto(app);
  await app.evaluate(f => { __modo('sembucket'); return gravar('foto', 'produtores/p1/fotos/f2', { dataUrl: f, mini: 'm' }); }, FOTO);
  expect((await doc(app, 'produtores/p1/fotos/f2')).dataUrl).toBe(FOTO);
});

test('mover as fotos antigas confere cada uma, continua de onde parou e desfaz', async ({ app }) => {
  await app.addInitScript(STORAGE);
  await app.goto('/'); await pronto(app);
  const png = await app.evaluate(() => { const k = document.createElement('canvas'); k.width = k.height = 4; return k.toDataURL('image/jpeg'); });
  await app.evaluate(async u => { window.__caminhos = ['a', 'b'].map(i => 'produtores/p1/fotos/' + i); for (const c of __caminhos) await dbRef.doc(c).set({ visitaId: 'v', dataUrl: u }); }, png);
  const todos = () => app.evaluate(async () => { const o = []; for (const c of __caminhos) { const d = (await dbRef.doc(c).get()).data(); o.push([!!d.dataUrl, d.storage || '', d.visitaId]); } return o; });
  // o Storage devolveu diferente: nada sai do banco
  expect(await app.evaluate(() => { __modo('estraga'); return moverUmaFoto(__caminhos[0]); })).toBe('diferente');
  expect((await todos())[0]).toEqual([true, '', 'v']);
  expect(await app.evaluate(() => { __modo('ok'); return Promise.all(__caminhos.map(moverUmaFoto)); })).toEqual(['ok', 'ok']);
  expect(await todos()).toEqual([[false, 'p1/a.jpg', 'v'], [false, 'p1/b.jpg', 'v']]);
  expect(await app.evaluate(() => Promise.all(__caminhos.map(moverUmaFoto)))).toEqual(['pulou', 'pulou']);
  expect((await app.evaluate(() => obterFoto('p1', 'a'))).url).toBe(png);
  expect(await app.evaluate(() => Promise.all(__caminhos.map(voltarUmaFoto)))).toEqual(['ok', 'ok']);
  expect(await todos()).toEqual([[true, '', 'v'], [true, '', 'v']]);
  expect(await app.evaluate(() => __arq.size)).toBe(0);
});
