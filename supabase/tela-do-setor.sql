-- =====================================================================
-- Ordenha360 · regras do usuário "Tela do setor (só leitura)" (o monitor da Manutenção, ./?tv)
-- Cole no Supabase em: SQL Editor → New query → Run. Pode rodar de novo quantas vezes quiser.
-- Não muda nem apaga nenhum registro: só cria 2 funções e ajusta regras de acesso.
--
-- O notebook da tela fica no setor e qualquer um chega nele. Por isso esse usuário:
--   - não cria, não altera e não apaga nada;
--   - não lê a tabela docs (só o próprio cadastro): recebe tudo pela função tela_dados, que
--     devolve só os campos que a tela mostra. Sem peças, totais, margem, comissão, vendas,
--     orçamentos, tabelas de preço, telefone, CPF nem e-mail.
--
-- ATENÇÃO: se um dia rodar o supabase.sql de novo, rode este arquivo logo depois
-- (o supabase.sql recria eh_ativo e as regras sem a trava da tela).
-- =====================================================================
begin;

-- 1. Quem é o usuário da tela (pelo papel no cadastro, que só o Administrador muda)
create or replace function public.eh_tela() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.docs
    where path = 'usuarios/' || auth.uid()::text
      and dados ->> 'papel' = 'tela'
  )
$$;
revoke execute on function public.eh_tela() from anon, public;
grant execute on function public.eh_tela() to authenticated;

-- 2. O usuário da tela deixa de contar como "ativo": todas as regras que liberam leitura e
--    gravação para quem é ativo (docs e perfis) param de valer para ele.
create or replace function public.eh_ativo() returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_dono() or (coalesce(public.minha_situacao() = 'ativo', false) and not public.eh_tela())
$$;

-- 3. Nem o pedido de acesso nem o nome do perfil: a tela não grava nada
drop policy if exists docs_criar on public.docs;
create policy docs_criar on public.docs for insert to authenticated with check (
  (select public.eh_admin())
  or ((select public.eh_ativo()) and colecao not in ('usuarios', 'config'))
  or (path = 'solicitacoes/' || auth.uid()::text and not (select public.eh_tela()))
);

drop policy if exists docs_alterar on public.docs;
create policy docs_alterar on public.docs for update to authenticated
using (
  (select public.eh_admin())
  or ((select public.eh_ativo()) and colecao not in ('usuarios', 'config'))
  or (path = 'solicitacoes/' || auth.uid()::text and not (select public.eh_tela()))
)
with check (
  (select public.eh_admin())
  or ((select public.eh_ativo()) and colecao not in ('usuarios', 'config'))
  or (path = 'solicitacoes/' || auth.uid()::text and not (select public.eh_tela()))
);

drop policy if exists perfis_gravar on public.perfis;
create policy perfis_gravar on public.perfis for insert to authenticated
with check (id = auth.uid() and not (select public.eh_tela()));

drop policy if exists perfis_alterar on public.perfis;
create policy perfis_alterar on public.perfis for update to authenticated
using (id = auth.uid() and not (select public.eh_tela()))
with check (id = auth.uid() and not (select public.eh_tela()));

-- 4. Os dados da tela, sem valores e sem contato. p_marca = a marca da última vez:
--    se nada mudou, responde só { mudou: false }.
create or replace function public.tela_dados(p_marca text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_pode  boolean;
  v_marca text;
  v_ontem text := to_char((now() at time zone 'America/Sao_Paulo')::date - 1, 'YYYY-MM-DD');
begin
  select d.dados ->> 'situacao' = 'ativo' and d.dados ->> 'papel' = 'tela'
    into v_pode from public.docs d where d.path = 'usuarios/' || auth.uid()::text;
  if not coalesce(v_pode, false) then
    raise exception 'só o usuário da Tela do setor' using errcode = '42501';
  end if;

  select count(*)::text || '|' || coalesce(max(d.atualizado_em)::text, '') into v_marca
  from public.docs d
  where d.colecao in ('produtores', 'ordens', 'encaminhamentos', 'anotacoes', 'config', 'usuarios');
  if v_marca = p_marca then
    return jsonb_build_object('mudou', false, 'marca', v_marca);
  end if;

  return jsonb_build_object(
    'mudou', true,
    'marca', v_marca,
    -- OS em aberto (e as de hoje e ontem) com o motivo; as antigas só com o que o plano preventivo usa
    'ordens', (
      select coalesce(jsonb_agg(x.linha), '[]'::jsonb)
      from public.docs d cross join lateral (
        select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
          || jsonb_build_object('id', split_part(d.path, '/', 2))
          || case when jsonb_typeof(d.dados -> 'levar') = 'array' then jsonb_build_object('levar', (
               select coalesce(jsonb_agg(jsonb_build_object('descricao', i ->> 'descricao', 'qtd', i -> 'qtd')), '[]'::jsonb)
               from jsonb_array_elements(d.dados -> 'levar') i)) else '{}'::jsonb end as linha
        from jsonb_each(d.dados) e
        where e.key = any (array['numero', 'status', 'tipo', 'categoria', 'data', 'produtorId', 'tecnicoId', 'criadoEm', 'componentesTrocados', 'itensRevisados'])
          or ((coalesce(d.dados ->> 'status', 'concluida') in ('aberta', 'agendada', 'andamento') or coalesce(d.dados ->> 'data', '') >= v_ontem)
            and e.key = any (array['produtorNome', 'agendadaPara', 'agendadaHora', 'agendadaPeriodo', 'motivo', 'defeito', 'urgencia', 'prazoAurora', 'equipamentosNomes', 'componentesNomes']))
      ) x
      where d.colecao = 'ordens'
        and coalesce(d.dados ->> 'arquivado', 'false') <> 'true'
        and coalesce(d.dados ->> 'status', 'concluida') <> 'cancelada'),
    'produtores', (
      select coalesce(jsonb_agg(x.linha), '[]'::jsonb)
      from public.docs d cross join lateral (
        select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) || jsonb_build_object('id', split_part(d.path, '/', 2)) as linha
        from jsonb_each(d.dados) e
        where e.key = any (array['nome', 'linha', 'situacao', 'tecnico', 'proximaRevisao', 'vacasLactacao', 'leiteVacas', 'ordenhasDia', 'duracaoOrdenhaH',
          'conjuntosOrdenha', 'medidorOrdenha', 'prevManual', 'prevIgnorar'])
      ) x
      where d.colecao = 'produtores' and coalesce(d.dados ->> 'arquivado', 'false') <> 'true'),
    'encaminhamentos', (
      select coalesce(jsonb_agg(x.linha), '[]'::jsonb)
      from public.docs d cross join lateral (
        select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) || jsonb_build_object('id', split_part(d.path, '/', 2)) as linha
        from jsonb_each(d.dados) e
        where e.key = any (array['produtorId', 'produtorNome', 'setor', 'motivo', 'prioridade', 'prazo', 'status', 'para', 'criadoPor', 'criadoEm'])
      ) x
      where d.colecao = 'encaminhamentos' and d.dados ->> 'setor' = 'manutencao'
        and coalesce(d.dados ->> 'status', 'aberto') <> 'resolvido' and coalesce(d.dados ->> 'arquivado', 'false') <> 'true'),
    'anotacoes', (
      select coalesce(jsonb_agg(x.linha), '[]'::jsonb)
      from public.docs d cross join lateral (
        select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) || jsonb_build_object('id', split_part(d.path, '/', 2)) as linha
        from jsonb_each(d.dados) e
        where e.key = any (array['texto', 'situacao', 'criadoPor', 'criadoEm'])
      ) x
      where d.colecao = 'anotacoes' and d.dados ->> 'situacao' = 'aberta'),
    -- os ajustes da tela, o plano preventivo e o máximo de visitas por dia (nada de ICMS, margem ou comissão)
    'config', (
      select coalesce(jsonb_agg(x.linha), '[]'::jsonb)
      from public.docs d cross join lateral (
        select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) || jsonb_build_object('id', split_part(d.path, '/', 2)) as linha
        from jsonb_each(d.dados) e
        where (d.path = 'config/tela' and e.key = any (array['horario', 'troca', 'telas', 'tecnicos', 'bip']))
          or (d.path = 'config/preventiva' and e.key = any (array['componentes', 'padraoVer', 'horasPorOrdenha']))
          or (d.path = 'config/geral' and e.key = 'agendaMaxDia')
      ) x
      where d.path in ('config/tela', 'config/preventiva', 'config/geral')),
    -- só o nome e o papel de quem está ativo, para mostrar o técnico
    'usuarios', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', split_part(d.path, '/', 2),
        'apelido', coalesce(nullif(d.dados ->> 'apelido', ''), p.nome, ''),
        'papel', d.dados ->> 'papel',
        'situacao', 'ativo',
        'dono', coalesce(d.dados -> 'dono', 'false'::jsonb),
        'permissoes', jsonb_strip_nulls(jsonb_build_object('visitas', d.dados #> '{permissoes,visitas}')))), '[]'::jsonb)
      from public.docs d left join public.perfis p on p.id::text = split_part(d.path, '/', 2)
      where d.colecao = 'usuarios' and d.dados ->> 'situacao' = 'ativo' and coalesce(d.dados ->> 'papel', '') <> 'tela')
  );
end $$;
revoke execute on function public.tela_dados(text) from anon, public;
grant execute on function public.tela_dados(text) to authenticated;

commit;

-- Para desfazer: rode as partes 4 e 5 do supabase.sql (recriam eh_ativo e as regras de antes) e depois:
--   drop function if exists public.tela_dados(text);
--   drop function if exists public.eh_tela();
