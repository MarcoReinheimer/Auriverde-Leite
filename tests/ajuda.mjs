import { test as base, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

export { expect };
export const TABELAS = JSON.parse(readFileSync(new URL('./tabelas-de-teste.json', import.meta.url), 'utf8'));
// página vigiada: erro no console (ou pedido para o Supabase) derruba o teste
export const test = base.extend({
  app: async ({ page, baseURL }, use) => {
    const erros = [];
    page.on('pageerror', e => erros.push('erro: ' + (e.stack || e.message)));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|ERR_BLOCKED|404 \(Not Found\)/.test(m.text())) erros.push('console: ' + m.text()); });
    await page.route(u => !u.href.startsWith(baseURL), (rota, req) => { if (/supabase/.test(req.url())) erros.push('foi no Supabase: ' + req.url()); rota.abort(); });
    page.on('dialog', d => d.accept('Administrador').catch(() => {}));
    await page.addInitScript(() => { if (!localStorage.getItem('auriverde_local_eu')) localStorage.setItem('auriverde_local_eu', JSON.stringify({ id: 'local-teste', name: 'Administrador' })); });
    await use(page);
    expect(erros, 'erros no console').toEqual([]);
  }
});
// liga a demonstração, põe as tabelas de preço de teste e entra como a pessoa pedida, na atividade pedida
export async function entrarDemo(page, { como = 'admin', atividade = 'leite' } = {}) {
  await page.goto('/');
  await page.locator('#btn-entrar').click();
  await page.waitForFunction(() => acesso.estado === 'ativo' && !!dbBruto);
  await page.evaluate(async t => { for (const k of Object.keys(t)) await dbBruto.doc('tabelas-preco/' + k).set(t[k]); }, TABELAS);
  await page.evaluate(() => { demoLigar(); });
  await page.locator('#dialogo-ok').click();
  await page.locator('[data-como=' + como + ']').waitFor({ timeout: 60000 });
  await page.locator('.ap-como-ativ .ativ-' + atividade).click();
  await page.locator('[data-como=' + como + ']').click();
  await expect(page.locator('#view-home')).toBeVisible();
  await page.evaluate(() => { $('install-btn').hidden = true; INST_VISTO && gravarLS(INST_VISTO, Date.now()); $('modal-instalar').hidden = true; });
}
export const ultimaOS = page => page.evaluate(() => ordensIndice.slice().sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0))[0]);
export async function escolherProdutor(page, busca, lista, nome) {
  await expect(page.locator(busca)).toBeFocused();   // a janela põe o cursor aqui sozinha, logo depois de abrir
  await page.locator(busca).fill(nome);
  await page.locator(lista + ' .picker-item', { hasText: nome }).first().click();
  await expect(page.locator(lista)).toBeHidden();
}
// a janela que a pessoa está vendo de verdade no meio da tela
export const janelaPorCima = page => page.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight * 0.6); const m = e && e.closest('.modal-backdrop'); return m ? m.id : ''; });
// OS no celular: abre o bloco fechado (nos outros tamanhos já está aberto)
export const abrirBloco = (page, ...ks) => page.evaluate(ks => ks.forEach(k => abrirDobraOS(k)), ks);
// o gerador de PDF vem da internet no app; nos testes, da pasta node_modules
export const jsPDF = page => page.route('**/jspdf.umd.min.js', r => r.fulfill({ path: 'node_modules/jspdf/dist/jspdf.umd.min.js', contentType: 'text/javascript' }));
