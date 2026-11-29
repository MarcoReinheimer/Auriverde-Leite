// Devolve um backup (backup.json) para a tabela docs. Rode só no seu computador.
//   node scripts/restaurar-backup.mjs backup.json                 → só mostra o que mudaria (não grava nada)
//   node scripts/restaurar-backup.mjs backup.json --gravar        → põe de volta só o que SUMIU do banco
//   node scripts/restaurar-backup.mjs backup.json --gravar --tudo → também troca o que está diferente pelo do backup
// Precisa das variáveis SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY. Nunca apaga nada e não mexe nas fotos.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const [arq, ...op] = process.argv.slice(2);
const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, ''), chave = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!arq || !url || !chave) { console.error('Informe o arquivo do backup e as variáveis SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.'); process.exit(1); }
const cab = { apikey: chave, 'Content-Type': 'application/json', ...(chave.startsWith('eyJ') ? { Authorization: 'Bearer ' + chave } : {}) };
const b = JSON.parse(readFileSync(arq, 'utf8'));
if (b.app !== 'auriverde-posto66' || !Array.isArray(b.docs)) { console.error('Este arquivo não é um backup do app.'); process.exit(1); }

const atuais = new Map();
for (let ultimo = ''; ;) {
  const q = new URLSearchParams({ select: 'path,dados', order: 'path.asc', limit: '500' });
  q.append('path', 'not.like.produtores/*/fotos/*');
  if (ultimo) q.append('path', 'gt.' + ultimo);
  const r = await fetch(url + '/rest/v1/docs?' + q, { headers: cab });
  if (!r.ok) { console.error('O Supabase não respondeu (HTTP ' + r.status + ').'); process.exit(1); }
  const l = await r.json();
  l.forEach(d => atuais.set(d.path, d.dados));
  if (l.length < 500) break;
  ultimo = l[l.length - 1].path;
}
const docs = b.docs.filter(d => d && d.path && !/^produtores\/[^/]+\/fotos\//.test(d.path));
const faltam = docs.filter(d => !atuais.has(d.path));
const mudaram = docs.filter(d => atuais.has(d.path) && !isDeepStrictEqual(atuais.get(d.path), d.dados));
console.log('Backup de ' + b.em + ': ' + docs.length + ' registros. Sumiram do banco: ' + faltam.length + '. Estão diferentes: ' + mudaram.length + '.');
if (!op.includes('--gravar')) { console.log('Nada foi gravado. Use --gravar para devolver os que sumiram.'); process.exit(0); }
const tudo = op.includes('--tudo'), lista = tudo ? faltam.concat(mudaram) : faltam;
for (let i = 0; i < lista.length; i += 100) {
  const r = await fetch(url + '/rest/v1/docs?on_conflict=path', {
    method: 'POST', headers: { ...cab, Prefer: 'resolution=' + (tudo ? 'merge' : 'ignore') + '-duplicates,return=minimal' },
    body: JSON.stringify(lista.slice(i, i + 100).map(d => ({ path: d.path, dados: d.dados })))
  });
  if (!r.ok) { console.error('Parou no registro ' + i + ' (HTTP ' + r.status + '). Pode rodar de novo.'); process.exit(1); }
  console.log(Math.min(i + 100, lista.length) + ' de ' + lista.length);
}
console.log('Pronto.');
