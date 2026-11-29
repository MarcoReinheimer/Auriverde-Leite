-- =====================================================================
-- Auriverde Posto 66 · etiquetas (adesivos de revisão com QR)
-- Cole no Supabase em: SQL Editor → New query → Run. Pode rodar de novo quantas vezes quiser.
-- Rode DEPOIS do supabase.sql e do tela-do-setor.sql (usa eh_ativo, eh_admin e eh_tela).
-- Não muda nem apaga nenhum registro, e não mexe nas regras que já existem.
--
-- As etiquetas ficam na tabela docs (path = etiquetas/AV-0037). As regras docs_ler e docs_criar já
-- deixam só o usuário ativo ler e gravar; quem não entrou não tem acesso nenhum à tabela.
-- =====================================================================
begin;

-- 1. A Tela do setor lê as etiquetas (só os códigos), e não grava
drop policy if exists etiquetas_ler_tela on public.docs;
create policy etiquetas_ler_tela on public.docs for select to authenticated using (
  colecao = 'etiquetas'
  and (select public.eh_tela()) and (select public.minha_situacao()) = 'ativo'
);

-- 2. Uma etiqueta só pode estar ligada a um equipamento: depois de ligada, só o Administrador muda ou apaga.
--    (auth.uid() vazio = SQL Editor ou a restauração do backup)
create or replace function public.etiquetas_conferir() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not public.eh_admin() then
    if tg_op = 'DELETE' then
      raise exception 'só o Administrador apaga etiquetas' using errcode = '42501';
    elsif tg_op = 'UPDATE' then
      -- o mesmo envio repetido (a internet caiu na resposta) passa; qualquer mudança, não
      if new.path <> old.path or new.dados is distinct from old.dados then
        raise exception 'etiqueta já ligada' using errcode = '42501';
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.path !~ '^etiquetas/AV-[0-9]{4,6}$'
     or coalesce(new.dados ->> 'produtorId', '') = '' or coalesce(new.dados ->> 'equipamentoId', '') = '' then
    raise exception 'etiqueta inválida' using errcode = '22P02';
  end if;
  return new;
end $$;
revoke execute on function public.etiquetas_conferir() from anon, public;

drop trigger if exists etiquetas_conferir_novo on public.docs;
create trigger etiquetas_conferir_novo before insert on public.docs
for each row when (new.path like 'etiquetas/%') execute function public.etiquetas_conferir();

drop trigger if exists etiquetas_conferir_mudar on public.docs;
create trigger etiquetas_conferir_mudar before update on public.docs
for each row when (old.path like 'etiquetas/%' or new.path like 'etiquetas/%') execute function public.etiquetas_conferir();

drop trigger if exists etiquetas_conferir_apagar on public.docs;
create trigger etiquetas_conferir_apagar before delete on public.docs
for each row when (old.path like 'etiquetas/%') execute function public.etiquetas_conferir();

-- 3. A página sem login só recebe o nome e o WhatsApp dos contatos (config/etiquetas). Nada mais.
create or replace function public.etiqueta_contatos() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('nome', c ->> 'nome', 'fone', c ->> 'fone')), '[]'::jsonb)
  from public.docs d
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(d.dados -> 'contatos') = 'array' then d.dados -> 'contatos' else '[]'::jsonb end) as c
  where d.path = 'config/etiquetas' and c ->> 'fone' ~ '^[0-9]{10,11}$'
$$;
revoke execute on function public.etiqueta_contatos() from public;
grant execute on function public.etiqueta_contatos() to anon, authenticated;

commit;

-- Para desfazer (as etiquetas gravadas continuam):
--   drop policy if exists etiquetas_ler_tela on public.docs;
--   drop trigger if exists etiquetas_conferir_novo on public.docs;
--   drop trigger if exists etiquetas_conferir_mudar on public.docs;
--   drop trigger if exists etiquetas_conferir_apagar on public.docs;
--   drop function if exists public.etiquetas_conferir();
--   drop function if exists public.etiqueta_contatos();
