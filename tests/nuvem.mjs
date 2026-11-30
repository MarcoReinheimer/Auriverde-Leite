// um Supabase de mentira (login, tabela docs, regras de acesso e tempo real), para testar dois aparelhos com o mesmo banco
export const PESSOAS = {
  dono: { id: '00000000-0000-4000-8000-000000000001', nome: 'Dona Teste', email: 'dona@teste.test' },
  tec: { id: '00000000-0000-4000-8000-000000000002', nome: 'Tec Teste', email: 'tec@teste.test' }
};
const ABERTAS = ['aberta', 'agendada', 'andamento'];
const copia = o => JSON.parse(JSON.stringify(o));
export function criarNuvem() {
  const docs = new Map(), paginas = new Map();
  const n = { docs, atraso: 0, semLogin: new Set(), recusas: [] };
  const negado = m => ({ error: { code: '42501', message: m } });
  const colDe = p => p.split('/').slice(0, -1).join('/');
  const obj = v => v && typeof v === 'object' && !Array.isArray(v);
  const mescla = (a, b) => { const o = { ...a }; for (const k in b) o[k] = obj(b[k]) && obj(o[k]) ? mescla(o[k], b[k]) : b[k]; return o; };
  const avisar = (tipo, path) => paginas.forEach((q, pag) => pag.evaluate(([t, p, d]) => window.__tempoReal && window.__tempoReal({ eventType: t, old: { path: p }, new: t === 'DELETE' ? {} : { path: p, dados: d } }), [tipo, path, docs.get(path)]).catch(() => {}));
  n.por = (path, dados) => { docs.set(path, copia(dados)); avisar('UPDATE', path); };
  n.tirar = path => { docs.delete(path); avisar('DELETE', path); };
  n.zerar = re => [...docs.keys()].filter(k => re.test(k)).forEach(n.tirar);
  n.contar = re => [...docs.keys()].filter(k => re.test(k)).length;
  async function pedir(quem, o) {
    if (n.semLogin.has(quem)) return negado('permission denied for table docs');
    const eu = PESSOAS[quem].id, dono = quem === 'dono', u = docs.get('usuarios/' + eu), ativo = dono || (u && u.situacao === 'ativo');
    const podeGravar = p => dono || (ativo && !['usuarios', 'config'].includes(colDe(p))) || p === 'solicitacoes/' + eu;
    const podeLer = p => dono || (ativo && !colDe(p).startsWith('atividades/')) || colDe(p) === 'atividades/' + eu + '/itens' || p === 'usuarios/' + eu;
    if (o.acao === 'rpc') {
      if (o.nome === 'eh_dono' || o.nome === 'eh_admin') return { data: dono };
      if (o.nome === 'eh_ativo') return { data: !!ativo };
      if (o.nome !== 'atualizar_doc') return { data: null };
      const p = o.args.p_path;
      if (!docs.has(p) || !podeGravar(p)) return { error: { code: 'P0002', message: 'registro não encontrado ou sem permissão' } };
      docs.set(p, mescla(docs.get(p), o.args.p_campos)); avisar('UPDATE', p);
      return { data: true };
    }
    if (o.tabela === 'perfis') return { data: o.acao === 'select' ? Object.values(PESSOAS).map(p => ({ id: p.id, nome: p.nome })) : null };
    if (o.acao === 'select') {
      let l = [...docs].filter(([p]) => podeLer(p)).map(([path, dados]) => ({ path, colecao: colDe(path), dados }));
      for (const [f, c, v] of o.filtros) {
        const val = x => c.startsWith('dados->>') ? (x.dados[c.slice(8)] == null ? null : String(x.dados[c.slice(8)])) : x[c];
        if (f === 'eq') l = l.filter(x => val(x) === v);
        if (f === 'neq') l = l.filter(x => val(x) != null && val(x) !== v);
        if (f === 'lt') l = l.filter(x => val(x) != null && val(x) < v);
        if (f === 'gte') l = l.filter(x => val(x) != null && val(x) >= v);
        if (f === 'janela') l = l.filter(x => !x.dados.data || x.dados.data >= v || ABERTAS.includes(x.dados.status));
        if (f === 'antigas') l = l.filter(x => !ABERTAS.includes(x.dados.status));
      }
      l.sort((a, b) => a.path < b.path ? -1 : 1);
      if (o.faixa) l = l.slice(o.faixa[0], o.faixa[1] + 1);
      const r = { data: copia(l.map(x => ({ path: x.path, dados: x.dados }))) };
      if (n.atraso) await new Promise(f => setTimeout(f, n.atraso));
      return r;
    }
    if (o.acao === 'upsert') {
      const { path, dados } = o.linha;
      if (!podeGravar(path)) { n.recusas.push(path); return negado('new row violates row-level security policy for table "docs"'); }
      if (o.opts && o.opts.ignoreDuplicates && docs.has(path)) return { data: null };
      const tipo = docs.has(path) ? 'UPDATE' : 'INSERT';
      docs.set(path, dados); avisar(tipo, path);
    }
    if (o.acao === 'delete') { const p = o.filtros[0][2]; if (podeGravar(p) && docs.delete(p)) avisar('DELETE', p); }
    return { data: null };
  }
  // liga uma página neste banco, com a pessoa já dentro da conta
  n.ligar = async (pag, quem) => {
    paginas.set(pag, quem);
    await pag.exposeFunction('__nuvem', o => pedir(quem, o));
    await pag.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.AURIVERDE_CONFIG={supabaseUrl:'https://banco.invalid',supabaseKey:'chave-de-mentira-para-os-testes'};" }));
    await pag.route(u => u.pathname === '/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: '(' + falso + ')(' + JSON.stringify(PESSOAS[quem]) + ')' }));
  };
  return n;
}
function falso(eu) {
  const semNet = () => { if (window.__semNet) throw new TypeError('Failed to fetch'); };
  const falar = async o => { semNet(); const r = await window.__nuvem(JSON.parse(JSON.stringify(o))); semNet(); return r; };
  function pedido(o) {
    const q = { then: (a, b) => falar(o).then(r => (r.error ? { data: null, error: r.error } : { data: r.data === undefined ? null : r.data, error: null })).then(a, b) };
    ['eq', 'neq', 'lt', 'gte'].forEach(f => { q[f] = (c, v) => { o.filtros.push([f, c, v]); return q; }; });
    q.or = s => { const m = /data\.gte\.([\d-]+)/.exec(s); o.filtros.push(m ? ['janela', '', m[1]] : ['antigas', '', '']); return q; };
    q.order = q.limit = q.in = q.ilike = q.like = () => q;
    q.range = (a, b) => { o.faixa = [a, b]; return q; };
    return q;
  }
  const sessao = { access_token: 'x', user: { id: eu.id, email: eu.email, user_metadata: { nome: eu.nome } } };
  const tabela = t => ({
    select: () => pedido({ acao: 'select', tabela: t, filtros: [] }),
    upsert: (linha, opts) => pedido({ acao: 'upsert', tabela: t, linha, opts, filtros: [] }),
    delete: () => pedido({ acao: 'delete', tabela: t, filtros: [] })
  });
  window.supabase = { createClient: () => ({
    auth: { onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, getSession: async () => ({ data: { session: sessao } }), signOut: async () => ({}) },
    from: tabela,
    rpc: (nome, args) => pedido({ acao: 'rpc', nome, args, filtros: [] }),
    channel: () => { const c = { on: (a, b, f) => { window.__tempoReal = f; return c; }, subscribe: f => { setTimeout(() => f('SUBSCRIBED'), 50); window.__canal = f; return c; } }; return c; },
    storage: { from: () => ({ upload: async () => ({ error: { message: 'Bucket not found', statusCode: '404' } }), download: async () => ({ error: { message: 'x', statusCode: '404' } }), remove: async () => ({ data: [] }) }) }
  }) };
}
