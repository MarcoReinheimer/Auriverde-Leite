# Auriverde Posto 66 — app de manutenção de ordenha, resfriador, conforto animal e vendas

App instalável (PWA) hospedado no GitHub Pages, com banco compartilhado no Supabase.

## Como funciona
- Cada pessoa entra com **e-mail e senha**.
- Quem cria conta fica **aguardando liberação**; o Administrador aprova dentro do app (Administração → Pedidos de acesso).
- Todos os aprovados veem **os mesmos dados**, que atualizam sozinhos na tela de todo mundo.
- Sem internet, o app abre e guarda o que for lançado; envia quando a conexão voltar.
- As regras de acesso ficam **no banco** (`supabase.sql`): quem não foi aprovado não consegue ler nada, mesmo tentando burlar o app.

## Arquivos
| Arquivo | Para que serve |
|---|---|
| `index.html` | o app (as telas); carrega o CSS e o JS abaixo |
| `css/app.css`, `js/app.js` | o visual e a programação do app: **é aqui que se mexe no código** |
| `css/app.min.css`, `js/app.min.js` | as mesmas coisas compactadas (mais leves no 3G): é o que o app usa; geradas pelo `npm run build` |
| `package.json`, `build.mjs` | o comando `npm run build` (ver "Mudou o código?" abaixo) |
| `config.js` | **endereço e chave do seu Supabase** (preencher) |
| `supabase.sql` | cria o banco e as regras de acesso (rodar uma vez no Supabase) |
| `claude-supabase.js` | liga o app ao Supabase (login, banco, tempo real) |
| `supabase.js` | biblioteca oficial do Supabase |
| `claude-local.js` | modo "só neste aparelho", usado se o `config.js` estiver vazio |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | instalação e uso sem internet |
| `img/` | logo do topo e ícone da aba do navegador |
| `fontes/` | fonte IBM Plex Sans da tela (`.woff2`) e do PDF (`.ttf`, baixada só ao gerar PDF) |
| `.github/workflows/backup.yml`, `scripts/` | backup semanal do banco e como restaurar (ver "Backup automático") |
| `supabase/fotos-storage.sql` | bucket das fotos e regras de acesso (ver "Fotos no Storage") |
| `lib/` | bibliotecas do QR: fazer (`qrcode.min.js`) e ler (`jsQR.min.js`) |
| `tests/`, `playwright.config.mjs` | testes automáticos (ver "Testes") |
| `.github/workflows/manter-supabase.yml` | tarefa diária que não deixa o Supabase pausar (ver abaixo) |
| `emails-supabase.md` | e-mails do login em português (confirmação de cadastro e troca de senha), para colar no Supabase |
| `supabase/tela-do-setor.sql` | regras do usuário da Tela do setor (ver "Tela do setor") |
| `supabase/functions/enviar-avisos/` | função do Supabase que manda os avisos no celular (ver "Avisos no celular") |

Ao trocar um arquivo de `img/` ou `fontes/`, aumente a `VERSAO` no `sw.js`: esses arquivos ficam guardados no celular e só são baixados de novo quando a versão muda.

## Testes
`npm install` (só na primeira vez) e depois `npm test`. Os testes abrem o app de verdade no Chrome, em modo demonstração e sem Supabase,
no celular (390×844), no tablet (820×1180) e no notebook (1366×768). Usam o Chrome instalado ou o Chromium do Playwright (`npx playwright install chromium`).
Rode `npm run build` antes: os testes usam o `app.min.js`. Os preços de `tests/tabelas-de-teste.json` são inventados (o repositório é público).

## Mudou o código? Gere as versões compactadas
O app usa `css/app.min.css` e `js/app.min.js`. Depois de mexer em `css/app.css` ou `js/app.js`:
1. **Só na primeira vez**, no computador: instale o [Node.js](https://nodejs.org) e, na pasta do app, rode `npm install` (baixa o esbuild, que compacta os arquivos).
2. Troque a `APP_VERSAO` no começo do `js/app.js` (ex.: `2026.11.17.12` → `2026.11.17.13`).
3. Rode `npm run build`. Ele gera as duas `.min` e coloca a versão nova no `?v=` dos links do `index.html`, para o celular não misturar arquivo novo com velho.
4. Suba tudo no GitHub (inclusive as `.min` e o `index.html`).

Se o `npm install` avisar de "install-scripts" do esbuild, pode ignorar: o build funciona assim mesmo.
A pasta `node_modules/` que o `npm install` cria fica só no computador (não vai para o GitHub).

## Configuração (uma vez)
1. Supabase → **SQL Editor** → **New query**: cole o `supabase.sql`, troque `SEU_EMAIL_AQUI` pelo e-mail do dono e clique **Run**.
2. Supabase → **Authentication → Sign In / Providers → Email**: desligue **Confirm email** (opcional, mas evita o limite de e-mails do plano grátis).
3. Supabase → **Authentication → URL Configuration**: em **Site URL** coloque o endereço do app no GitHub Pages.
4. Supabase → **Project Settings → API**: copie **Project URL** e **Publishable (anon) key** para o `config.js`.
5. Suba todos os arquivos no GitHub e ative o GitHub Pages.
6. Abra o app, **crie a conta com o e-mail do dono** — ela entra direto como Administrador.
7. Supabase → **Authentication → Emails**: cole os e-mails em português do arquivo `emails-supabase.md`.

## Sem internet
O espelho dos dados e a fila de envio ficam no IndexedDB do aparelho (`auriverde-guarda`). Na primeira abertura o app copia o que estava no
localStorage e só apaga depois de conferir. Em **Mais → Sobre** aparece o espaço usado e o que espera envio.

## Fotos no Storage
Rode `supabase/fotos-storage.sql` uma vez no SQL Editor. Enquanto não rodar, as fotos continuam indo para o banco, como antes.
Depois, em **Administração → Fotos**, "Mover fotos para o Storage" passa as antigas (confere cada uma antes de tirar do banco) e "Desfazer" volta.
O espaço do banco só diminui de verdade depois de um `vacuum full public.docs;` no SQL Editor, com ninguém usando o app.

## Dia a dia do técnico
- **Kits de peças**: Administração → Kits de peças (`config/kitsPecas`). O kit não guarda preço. Os 3 exemplos do Leite têm só o nome: escolha a peça do catálogo em cada um.
- **Km pelo GPS**: cada técnico liga em "Mais detalhes" da OS, no próprio aparelho. É a linha reta × 1,3 desde o ponto anterior do dia; a posição fica só no aparelho.
- **QR no equipamento**: ficha do equipamento → Etiqueta QR. O QR leva só o endereço do app e os códigos (`./?eq=<produtor>/<equipamento>`) e pede login.
  As bibliotecas do QR estão em `lib/` (licenças em `lib/LICENCAS.txt`).
- **Repor no carro**: Mais → Meu estoque. Soma o que saiu na semana (Levei, peças das OS e vendas que saíram do estoque).

## Etiquetas (adesivos de revisão com QR)
- O QR abre `./?q=AV0037`. A ligação fica em `etiquetas/AV-0037` (`produtorId`, `equipamentoId`, `ligadaPor`, `ligadaEm`). Trocada, a antiga guarda `trocadaPor`.
- Sem login, a página mostra só a logo, o número e o pedido pelo WhatsApp (`claude-supabase.js`).
- Os contatos e o último número impresso ficam em `config/etiquetas` (Administração → Etiquetas).
- Regras do banco: `supabase/etiquetas.sql`. Sem elas, a página sem login usa os contatos que vêm no app e a trava contra ligar duas vezes fica só na tela.

## Abrir rápido e OS antigas
- O Início aparece primeiro; vendas, orçamentos, peças e o resto carregam depois. Na memória ficam inteiras só as OS abertas e as dos
  últimos 90 dias; das antigas fica um resumo (número, data, produtor, peças trocadas), usado na numeração e no plano preventivo.
- As antigas ficam no aparelho (`auriverde_espelho_antigas_…`, no IndexedDB, uma lista por mês, refeita uma vez por dia) e vêm inteiras
  quando alguém abre: "Carregar mais", busca, Painel da diretoria e relatório do mês. A ficha do produtor lê as OS dele direto.
- Quem já entrou no aparelho abre direto na última atividade. "Sair da conta" fica em Mais.
- **Esquecidas**: OS atrasada há mais de 30 dias. Só muda de lugar na tela. A Faxina da semana aparece na segunda-feira.
- `npm test` mede o Início com 600 OS e 600 vendas, CPU 4x mais lenta: tem que ficar abaixo de 2 s (`tests/seis-meses.mjs` cria os dados).

## Cidades, linhas, mapa e rota
- **Cidades e linhas** (`config/regioes`, só o Administrador grava): a lista junta o que está na config com os cadastros. Guarda o técnico de
  cada linha e os dias de região. "Juntar linhas repetidas" só muda a linha (ou a cidade) dos produtores, depois de confirmar.
- **Aproveitar a linha**: na janela de agendar e em Manutenção → Montar o dia da linha. "Agrupar por linha" fica em `auriverde_agrupar_linha`.
- **Localização, foto da entrada, avisos de acesso e horário da ordenha** ficam no produtor e não vão para nenhum PDF.
- **Mapa**: Leaflet (`lib/leaflet.js`) com o OpenStreetMap. Sem internet mostra a lista por linha. Nada é gravado.
- **Rota do dia**: ordem pela distância (linha reta × 1,3) ou arrastando; o Google Maps abre até 9 paradas por vez.

## Ordenha360 (Aurora)
- Administração → Importar Ordenha360: arquivo `tipo: "ordenha360-aurora"`, `versao: 1` (modelo em `tests/ordenha360-aurora-exemplo.json`, inventado).
  **Os arquivos com produtores de verdade nunca vão para o repositório** (o `.gitignore` barra `ordenha360-aurora-*.json`).
- Cada relatório vira uma OS corretiva aberta com id fixo (`o360_<código>_<data>`), então não entra duas vezes. Tudo fica em `ordenha360` na OS;
  `prazoAurora` fica solto para a Tela do setor (no Supabase, rode `supabase/tela-ordenha360.sql`).
- Limites em vermelho: Limp acima de 5%, queda acima de 2 kPa, pulsos fora de 55 a 65, vácuo do pulsador a mais de 2 kPa da linha.
- O contato da Aurora fica em `config/aurora`. O relatório de retorno não leva preço, custo nem margem.

## Backup automático
A tarefa **Backup semanal do banco** (aba **Actions**) roda todo domingo às 03:20 e guarda por 90 dias a tabela `docs`, sem as fotos.
O repositório é público, então o arquivo sai cifrado. Cadastre em **Settings → Secrets and variables → Actions → New repository secret**:
- `SUPABASE_URL`: o endereço do projeto (o mesmo do `config.js`);
- `SUPABASE_SERVICE_ROLE_KEY`: a chave secreta, em Supabase → Project Settings → API Keys. **Só aqui, nunca no código**;
- `BACKUP_SENHA`: uma senha sua, com 16 letras ou mais. **Guarde fora do GitHub: sem ela o backup não abre.**

Para testar: Actions → Backup semanal do banco → **Run workflow**.
Para restaurar, no Git Bash, dentro da pasta do app:
1. Baixe o artefato em Actions → a execução → **Artifacts** e descompacte o `.zip`.
2. `openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in backup.json.gz.enc -out backup.json.gz` (ele pede a BACKUP_SENHA) e `gzip -d backup.json.gz`.
3. `read -rp "URL: " SUPABASE_URL; read -rsp "Chave: " SUPABASE_SERVICE_ROLE_KEY; export SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY`
4. `node scripts/restaurar-backup.mjs backup.json` só mostra o que mudaria. Com `--gravar`, devolve o que sumiu. Com `--gravar --tudo`, também troca o que está diferente.
5. Apague o `backup.json` do computador.

O restaurar nunca apaga nada e não mexe nas fotos (elas não entram no backup).

## Supabase sem pausar
No plano grátis, o Supabase pausa o projeto quando o banco fica uma semana sem uso, e o app passa a dar "Load failed".
Para isso não acontecer, a tarefa **Manter o Supabase acordado** (aba **Actions** do GitHub) faz todo dia, às 07:17,
uma consulta mínima ao banco com a chave publicável do `config.js`. Ela não lê nem grava dados do app.
- Se a tarefa falhar, o GitHub manda e-mail. Entre no Supabase e, se o projeto estiver pausado, clique em **Restore**.
- O Supabase também avisa por e-mail uma semana antes de pausar.
- Para rodar na hora: Actions → Manter o Supabase acordado → **Run workflow**.

## Tabelas de preço dos fornecedores
Ficam no Supabase, em `tabelas-preco/<fornecedor>` (`ordemax`, `mx`, `lero`, `feilfer` e `kit`): só quem tem acesso liberado lê.
**Não coloque as tabelas neste repositório nem no site:** tudo aqui é público. A pasta `tabelas/` está no `.gitignore`.

## Avisos no celular (Web Push)
> **Ligado para os técnicos e o Administrador** (28/11/2026): Mais → Avisos no celular. A parte do produtor continua
> escondida (`AVISOS_PRODUTOR = false` em `js/app.js`), porque os produtores ainda não entram no app.

O app já tem os botões para ligar os avisos; quem manda os avisos é a função **enviar-avisos** do Supabase
(`supabase/functions/enviar-avisos/index.ts`). Enquanto ela não estiver publicada e a chave pública não estiver
no `config.js`, os botões mostram "Os avisos ainda não foram configurados".

**O que chega no celular** (cada pessoa liga ou desliga cada um em Mais → Avisos no celular; vale para todos os aparelhos dela,
em `avisos-tecnicos/<id>/prefs/avisos` = `{ hora, vespera, manha, chamados }`)
- **1 hora antes** de cada visita com hora marcada: "Daqui 1 hora: Valdir Schneider · Resfriador" (o toque abre a OS).
- **Véspera, às 19h**, para quem tem visita no dia seguinte: "Amanhã: Valdir (manhã), Adriana (14h), Márcia (tarde)", com o que levar.
- **Às 7h, o resumo do dia**: "Hoje: 3 visitas · 2 revisões vencendo esta semana · 1 chamado sem resposta" (sem nada, não manda).
  Cada técnico recebe só o que é dele; o Administrador recebe o resumo de todos.
- **Chamado novo** aberto pelo produtor (o toque abre o chamado).
- Nunca vai custo, preço ou comissão. O que foi enviado fica em `avisos-enviados/` (o mesmo aviso não sai duas vezes).
  Celular que desinstalou o app sai sozinho da lista.
- **iPhone:** só funciona com o app instalado na Tela de Início (Compartilhar → Adicionar à Tela de Início) e iOS 16.4 ou mais novo.

**Passo a passo (uma vez, no computador, na pasta do app)**
1. Gere as chaves VAPID:
   ```
   npx web-push generate-vapid-keys
   ```
   Guarde as duas. A **Public Key** vai no `config.js`, em `vapidPublicKey`. A **Private Key** nunca vai para o GitHub nem para o `config.js`.
2. Entre no Supabase pelo terminal e ligue a pasta ao projeto (o `<ref>` é o começo do endereço do projeto: `https://<ref>.supabase.co`):
   ```
   npx supabase login
   npx supabase link --project-ref <ref>
   ```
3. Guarde os segredos da função (troque os valores):
   ```
   npx supabase secrets set VAPID_PUBLIC_KEY="<public key>" VAPID_PRIVATE_KEY="<private key>" VAPID_SUBJECT="mailto:<seu e-mail>"
   ```
   A senha do agendador (uma senha longa que você inventa) fica no **Vault** (passo 6). Se quiser, ela também pode ir aqui
   como `AVISOS_SEGREDO="<senha longa>"`: a função aceita a senha que bater com qualquer um dos dois.
   O `SUPABASE_URL`, a `SUPABASE_ANON_KEY` e a `SUPABASE_SERVICE_ROLE_KEY` o Supabase já entrega para a função: não precisa pôr.
4. Publique a função:
   ```
   npx supabase functions deploy enviar-avisos --no-verify-jwt
   ```
   (`--no-verify-jwt` porque o agendador entra com a senha do Vault; no aviso de chamado a própria função confere o login de quem pediu.)
5. Depois do passo 6, teste na mão (deve responder com quantas pessoas estão inscritas, quantos avisos saíram e `"vapid":true`):
   ```
   curl -X POST "https://<ref>.supabase.co/functions/v1/enviar-avisos" -H "Authorization: Bearer <senha longa>" -H "Content-Type: application/json" -d "{\"modo\":\"lembretes\"}"
   ```
6. Guarde a senha no **Vault** (Supabase → Project Settings → Vault → Add new secret), com o nome `avisos_segredo`.
   Crie a função do banco que confere a senha (ela só responde sim ou não, e só para a chave de serviço) e
   agende o modo "lembretes" a cada 15 minutos (a própria função usa o horário de Brasília). No **SQL Editor**:
   ```sql
   create or replace function public.avisos_segredo_confere(t text) returns boolean
     language sql security definer set search_path = '' stable
   as $$
     select coalesce(length(t) > 0 and exists (
       select 1 from vault.decrypted_secrets where name = 'avisos_segredo' and decrypted_secret = t), false);
   $$;
   revoke all on function public.avisos_segredo_confere(text) from public, anon, authenticated;
   grant execute on function public.avisos_segredo_confere(text) to service_role;

   create extension if not exists pg_cron;
   create extension if not exists pg_net with schema extensions;
   select cron.schedule('enviar-avisos-lembretes', '*/15 * * * *', $$
     select net.http_post(
       url := 'https://<ref>.supabase.co/functions/v1/enviar-avisos',
       headers := jsonb_build_object('Content-Type', 'application/json',
         'Authorization', 'Bearer ' || coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'avisos_segredo'), '')),
       body := '{"modo":"lembretes"}'::jsonb,
       timeout_milliseconds := 60000
     ) as request_id;
   $$);
   ```
   A senha é lida do Vault na hora: ela não fica escrita no comando. Para conferir: `select * from cron.job;` ·
   para ver a última resposta: `select status_code, content from net._http_response order by id desc limit 1;` ·
   para cancelar: `select cron.unschedule('enviar-avisos-lembretes');`
7. Coloque a Public Key no `config.js` (`vapidPublicKey: '...'`) e suba no GitHub.

## Agenda no celular (calendário)
Em **Mais → Agenda no celular**, cada técnico assina a própria agenda: as OS em aberto com data marcada aparecem no
calendário do iPhone ou no Google Agenda, com aviso 1 hora antes (dia inteiro: às 7h) e na véspera às 19h.
Quem monta o calendário é a função **agenda** do Supabase (`supabase/functions/agenda/index.ts`).

- O link leva um código de 32 letras e números (o "token"), guardado em `agenda-tokens/<token>` = `{ uid, criadoEm }`.
  O calendário do celular não faz login: a função confere o token sozinha. Token errado, ou pessoa bloqueada → 404.
- Vai para o calendário: dia, período ou hora, nome e linha/cidade do produtor, motivo, telefone do produtor, nº da OS
  e o que levar (a lista "Levar" da OS e os componentes a trocar, só o nome e a quantidade). **Nunca** custo, preço ou comissão.
- Horários: hora marcada → 1h30; manhã → 8h às 12h; tarde → 13h30 às 17h30; sem horário → dia inteiro.
- "Trocar link" apaga o token antigo e cria outro (o link velho para de funcionar).
- Qualquer pessoa com acesso liberado no app consegue ler a coleção `agenda-tokens` (como lê as OS). Por isso o link
  só mostra o que essa pessoa já vê no app.

**Publicar a função (uma vez, no computador, na pasta do app).** Não precisa de segredo novo: o `SUPABASE_URL` e a
`SUPABASE_SERVICE_ROLE_KEY` o Supabase já entrega para a função.
1. Entre no Supabase e ligue a pasta ao projeto (o `<ref>` é o começo do endereço: `https://<ref>.supabase.co`):
   ```
   npx supabase login
   npx supabase link --project-ref <ref>
   ```
2. Publique (`--no-verify-jwt` porque o calendário não manda login; a função confere o token):
   ```
   npx supabase functions deploy agenda --no-verify-jwt
   ```
3. Teste: um token qualquer tem que dar 404; depois, abra o link de **Mais → Agenda no celular** no navegador e veja o `BEGIN:VCALENDAR`.
   ```
   curl -i "https://<ref>.supabase.co/functions/v1/agenda?t=00000000000000000000000000000000"
   ```

## Tela do setor (modo TV)
Um monitor no setor, ligado o dia todo, mostrando o que está atrasado e pendente na Manutenção, sem ninguém mexer. Abre em `endereço-do-app/?tv`.

**Uma vez, no Supabase:** cole o arquivo `supabase/tela-do-setor.sql` no SQL Editor e rode. Ele trava o usuário da tela (não grava nada e só recebe o que a tela mostra, sem valores, telefone ou CPF). Se um dia rodar o `supabase.sql` de novo, rode este logo depois.

**Usuário da tela:**
1. No notebook, num **perfil novo do Chrome** (ninguém mais entra por ele), abra o endereço normal do app, toque em **Criar conta** e peça acesso (função "Outro").
2. No seu app: Administração → o pedido → papel **Tela do setor (só leitura)** → Aprovar. O notebook vai sozinho para a tela.
3. Para tirar o usuário do notebook: Administração → bloqueie o usuário. A tela mostra "Usuário da tela bloqueado" com o botão **Sair da conta**.

**Abrir sozinha ao ligar o notebook (Windows):** crie um atalho na pasta Inicializar (`Win+R`, `shell:startup`) com:
```
"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk --autoplay-policy=no-user-gesture-required "https://ENDEREÇO-DO-APP/?tv"
```
`--kiosk` deixa em tela cheia; `--autoplay-policy` deixa o bip tocar sem ninguém clicar. No Windows, deixe "Suspender" e "Desligar a tela" em **Nunca** na tomada.

**Ajustes** (horário, tempo de troca, telas, técnicos e bip): Mais → Tela do setor (TV), só o Administrador. A tela pega sozinha.

Bom saber: com o usuário da tela os dados chegam em até 30 segundos (ele não usa o tempo real, que mandaria a OS inteira, com valores). Ela recarrega sozinha de madrugada e quando sai versão nova. Fora do horário, um toque ou uma tecla acende por 1 minuto.

## Tablet e Modo cliente

- **Tablet:** de 720px de largura para cima o conteúdo, os formulários e as janelas usam a largura da tela (bloco TABLET no fim do `css/app.css`). Só vale quando a tela tem 600px ou mais nos dois lados, então o celular deitado continua como antes. Deitado (1024px ou mais), Produtores e Ordens mostram a lista à esquerda e a ficha à direita (`MQ_LADO` e `arrumarTelas` no `js/app.js`).
- **Assinatura:** os traços ficam guardados como pontos e são desenhados de novo, na mesma proporção, quando o quadro muda de tamanho. No tablet o quadro tem a proporção do espaço dela no PDF.
- **Modo cliente:** o olho no topo (só no tablet, para quem vê custos ou comissões) esconde custo, margem, lucro e comissão em todas as telas e deixa só o preço de venda. Um toque liga; para desligar, segure o olho por 2 segundos. Fica ligado no aparelho (`auriverde_modo_cliente`). A Administração e as Configurações ficam fechadas enquanto ele está ligado. Só muda o que aparece: o que é gravado continua igual.
- Ao criar uma tela com custo, margem ou lucro, use `veCustos()` (o que pode aparecer agora); `temCustos()` é só a permissão da pessoa.

## Nunca coloque no config.js
A chave **service_role / secret** nem a senha do banco. Nem a chave **privada** VAPID dos avisos (só a pública vai lá).
