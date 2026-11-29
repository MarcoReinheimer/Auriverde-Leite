// Backup da tabela docs (sem as fotos) em JSON. Só lê: não grava nada no banco.
// Uso: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup.mjs backup.json
// A chave vem só da variável de ambiente (secret do GitHub). Nunca escreva ela em arquivo nenhum.
import { writeFileSync } from 'node:fs';

const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, ''), chave = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const saida = process.argv[2] || 'backup.json';
if (!url || !chave) { console.error('Faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.'); process.exit(1); }
const cab = { apikey: chave, ...(chave.startsWith('eyJ') ? { Authorization: 'Bearer ' + chave } : {}) };

const docs = [];
let ultimo = '';
for (;;) {
  // em ordem de caminho, 500 por vez; as fotos (produtores/<id>/fotos/<id>) ficam de fora
  const q = new URLSearchParams({ select: 'path,dados,atualizado_em,atualizado_por', order: 'path.asc', limit: '500' });
  q.append('path', 'not.like.produtores/*/fotos/*');
  if (ultimo) q.append('path', 'gt.' + ultimo);
  let r = null;
  for (let vez = 1; vez <= 4; vez++) {
    try { r = await fetch(url + '/rest/v1/docs?' + q, { headers: cab }); if (r.ok || r.status < 500) break; } catch (e) { r = null; }
    await new Promise(x => setTimeout(x, vez * 3000));
  }
  if (!r || !r.ok) { console.error('O Supabase não respondeu (HTTP ' + (r ? r.status : 'sem resposta') + ').'); process.exit(1); }
  const l = await r.json();
  docs.push(...l);
  if (l.length < 500) break;
  ultimo = l[l.length - 1].path;
}
if (!docs.length) { console.error('O banco veio vazio: backup não gravado.'); process.exit(1); }
if (docs.some(d => /^produtores\/[^/]+\/fotos\//.test(d.path))) { console.error('Veio foto no meio: confira o filtro.'); process.exit(1); }
writeFileSync(saida, JSON.stringify({ app: 'auriverde-posto66', formato: 1, em: new Date().toISOString(), total: docs.length, docs }));
// no registro público do GitHub só aparece a quantidade
console.log('Registros no backup: ' + docs.length);
