-- =====================================================================
-- Auriverde Posto 66 · fotos no Supabase Storage (bucket privado "fotos")
-- Cole no Supabase em: SQL Editor → New query → Run. Pode rodar de novo quantas vezes quiser.
-- Rode DEPOIS do supabase.sql e do tela-do-setor.sql (usa eh_ativo e eh_tela).
-- Não muda nem apaga nenhum registro.
-- =====================================================================
begin;

-- 1. O bucket: privado, só imagem, até 2 MB por foto
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2. Ler: usuário ativo e, só para ver, o usuário da Tela do setor
drop policy if exists fotos_ler on storage.objects;
create policy fotos_ler on storage.objects for select to authenticated using (
  bucket_id = 'fotos'
  and ((select public.eh_ativo()) or ((select public.eh_tela()) and (select public.minha_situacao()) = 'ativo'))
);

-- 3. Gravar, trocar e apagar: só usuário ativo (a Tela do setor não conta como ativo)
drop policy if exists fotos_criar on storage.objects;
create policy fotos_criar on storage.objects for insert to authenticated
with check (bucket_id = 'fotos' and (select public.eh_ativo()));

drop policy if exists fotos_trocar on storage.objects;
create policy fotos_trocar on storage.objects for update to authenticated
using (bucket_id = 'fotos' and (select public.eh_ativo()))
with check (bucket_id = 'fotos' and (select public.eh_ativo()));

drop policy if exists fotos_apagar on storage.objects;
create policy fotos_apagar on storage.objects for delete to authenticated
using (bucket_id = 'fotos' and (select public.eh_ativo()));

commit;

-- Para desfazer: em Administração → Fotos, use "Desfazer" e só depois rode:
--   drop policy if exists fotos_ler on storage.objects;
--   drop policy if exists fotos_criar on storage.objects;
--   drop policy if exists fotos_trocar on storage.objects;
--   drop policy if exists fotos_apagar on storage.objects;
-- e apague o bucket "fotos" em Storage (apagar o bucket apaga as fotos que estiverem nele).
