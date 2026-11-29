// 6 meses de uso, inventados: grava direto no banco do aparelho (o mesmo do claude-local.js), de uma vez só.
// pre = '' (dados "reais" do navegador de teste) ou 'demo_' (modo demonstração)
export async function semear6Meses(page, { pre = '', produtores = 120, ordens = 644, vendas = 567 } = {}) {
  return page.evaluate(async ({ pre, produtores, ordens, vendas }) => {
    const dia = n => addDaysISO(todayISO(), n), agora = Date.now(), em = n => agora + n * 86400000;
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, um = l => l[Math.floor(rnd() * l.length)];
    const cidades = ['Chapecó', 'Xaxim', 'Seara', 'Nova Erechim', 'Coronel Freitas'], docs = {}, P = [];
    const eu = viewerId || 'local-teste';
    for (let i = 0; i < produtores; i++) {
      const id = 'sp' + i, ativ = i % 6 === 4 ? 'aves' : i % 6 === 5 ? 'suinos' : 'leite';
      const p = { nome: 'Produtor ' + String(i + 1).padStart(3, '0'), telefone: '49999' + String(100000 + i), cidade: cidades[i % 5], linha: 'Linha ' + (i % 9 + 1), estado: 'SC', situacao: 'ativo', atividades: [ativ],
        vacasLactacao: 20 + i % 40, ordenhasDia: 2, conjuntosOrdenha: 4, criadoPor: eu, criadoEm: em(-400),
        ...(ativ === 'leite' ? { proximaRevisao: dia(Math.floor(rnd() * 240) - 60) } : {}) };
      docs[pre + 'produtores/' + id] = p;
      P.push({ id, ativ, ...p });
      if (i % 12) docs[pre + 'produtores/' + id + '/equipamentos/eq' + i] = { tipo: ativ === 'leite' ? 'ordenhadeira' : 'outro', marca: 'Marca', modelo: 'M' + i, situacao: 'funcionando', criadoPor: eu, criadoEm: em(-390) };
    }
    const pecas = [['Jogo de teteiras', 145], ['Reparo de pulsador', 38], ['Óleo da bomba', 52], ['Diafragma', 24]];
    for (let i = 0; i < ordens; i++) {
      const p = P[i % produtores], id = 'so' + i, atras = Math.floor(180 * (1 - i / ordens));
      const concl = i < ordens * 0.9, st = concl ? 'concluida' : um(['agendada', 'agendada', 'aberta', 'andamento']);
      const marcada = concl ? null : dia(Math.floor(rnd() * 80) - 65), [d1, v1] = um(pecas);
      const o = { numero: i + 1, tipo: um(['preventiva', 'corretiva', 'visita']), categoria: p.ativ === 'leite' ? um(['ordenha', 'resfriador']) : p.ativ, atividade: p.ativ, status: st, data: dia(-atras),
        ...(marcada && st !== 'aberta' ? { agendadaPara: marcada } : {}), tecnicoId: eu, motivo: 'Motivo ' + i, criadoPor: eu, criadoEm: em(-atras - 1),
        ...(concl ? { concluidaEm: em(-atras), concluidaPor: eu, horaInicio: '08:00', horaFim: '09:30', duracaoMin: 90, descricao: 'Serviço feito e conferido com o produtor. '.repeat(3), vendaRemovida: true,
          pecas: [{ descricao: d1, qtd: 1, unidade: 'un', precoUnit: v1, valor: v1 }], totalPecas: v1, total: v1, historico: [{ acao: 'criou', status: 'agendada', por: eu, em: em(-atras - 1) }, { acao: 'concluiu', status: 'concluida', por: eu, em: em(-atras) }] } : {}) };
      docs[pre + 'produtores/' + p.id + '/visitas/' + id] = o;
      docs[pre + 'ordens/' + id] = { ...o, produtorId: p.id, produtorNome: p.nome, produtorLocal: p.linha + ' · ' + p.cidade, itensRevisados: [], fotosN: 0, temAssinatura: concl };
    }
    for (let i = 0; i < vendas; i++) {
      const p = P[(i * 7) % produtores], atras = Math.floor(180 * (1 - i / vendas)), [d1, v1] = um(pecas), q = 1 + i % 3;
      docs[pre + 'vendas/sv' + i] = { numero: i + 1, data: dia(-atras), produtorId: p.id, produtorNome: p.nome, atividade: p.ativ, pagamento: 'avista', criadoPor: eu, criadoEm: em(-atras),
        itens: [{ produto: d1, qtd: q, unidade: 'un', precoVenda: v1, custo: v1 * 0.6, total: v1 * q }], valorTotal: v1 * q, custoTotal: v1 * 0.6 * q, lucro: v1 * 0.4 * q, comissaoValor: v1 * 0.05 * q, comissaoRecebida: i % 2 === 0 };
    }
    docs[pre + 'sistema/migracaoOS'] = { feita: true, em: agora };
    await new Promise((ok, ruim) => {
      const r = indexedDB.open('auriverde-local', 1);
      r.onerror = () => ruim(r.error);
      r.onsuccess = () => { const tx = r.result.transaction('docs', 'readwrite'), l = tx.objectStore('docs'); Object.keys(docs).forEach(k => l.put(docs[k], k)); tx.oncomplete = () => { r.result.close(); ok(); }; tx.onerror = () => ruim(tx.error); };
    });
    return Object.keys(docs).length;
  }, { pre, produtores, ordens, vendas });
}
