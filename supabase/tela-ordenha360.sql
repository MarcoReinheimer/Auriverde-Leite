-- =====================================================================
-- Auriverde Posto 66 · Tela do setor: prazo da Aurora (Ordenha360)
-- Cole no Supabase em: SQL Editor → New query → Run. Pode rodar de novo quantas vezes quiser.
-- Só acrescenta um campo (prazoAurora, uma data) na lista do que a função tela_dados manda para a Tela do setor.
-- Não muda nenhum registro nem nenhuma regra de acesso. Nenhum valor vai junto.
-- =====================================================================
do $$
declare f text := pg_get_functiondef('public.tela_dados(text)'::regprocedure);
begin
  if f like '%prazoAurora%' then return; end if;                      -- já tem
  if (length(f) - length(replace(f, '''urgencia'', ', ''))) <> length('''urgencia'', ') then
    raise exception 'tela_dados diferente do esperado: nada foi mudado';
  end if;
  execute replace(f, '''urgencia'', ', '''urgencia'', ''prazoAurora'', ');
end $$;

-- Para desfazer: rode de novo a parte 4 do supabase/tela-do-setor.sql sem o 'prazoAurora'.
