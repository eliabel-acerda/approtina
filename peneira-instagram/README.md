# Peneira — quem não te segue (Instagram)

Extensão de navegador (Chrome/Edge/Brave, Manifest V3), **para uso
pessoal**. Mostra quem você segue no Instagram e não te segue de volta, e
ajuda a deixar de seguir essas contas em uma **fila assistida**: você
escolhe todo mundo de uma vez, e a fila te mostra um perfil por vez. Cada
unfollow continua sendo um clique seu.

É um produto separado das outras extensões deste repositório (pasta,
nome, ícone e dados próprios). Pode ficar instalada junto com elas.

## Como usar

1. Entre no instagram.com já logado e clique no ícone da Peneira.
2. **Sincronizar dados** carrega quem não te segue de volta. Ao lado da
   busca, escolha a ordem: **Seguidos por último**, **Seguidos há mais
   tempo** ou **Nome (A–Z)**. A ordem por data é a que o próprio Instagram
   devolve pra lista de quem você segue (ele não informa a data em si), e
   uma lista sincronizada antes dessa opção existir precisa ser
   sincronizada de novo. A fila segue a ordem escolhida.
3. Marque os perfis (ou **Selecionar todos**, que respeita o filtro de
   busca) e clique em **Montar fila**.
4. A fila mostra um perfil por vez, com foto, @ e link:
   - **Deixar de seguir**: um clique, sem confirmação extra (a seleção já foi
     a confirmação).
   - **Pular**: passa pro próximo sem deixar de seguir.
5. Depois de cada unfollow, o botão espera a pausa de segurança (~20–35 s)
   e volta a ficar disponível sozinho. Com **Avisar quando liberar** marcado,
   toca um bipe curto; se a aba estiver em segundo plano, aparece também uma
   notificação (clicar nela volta pra aba) e o título da aba ganha
   "(Liberado)".
6. A fila fica salva: dá pra fechar a aba ou o navegador e continuar outro
   dia de onde parou. **Sair da fila** (dois cliques) descarta o que falta.

Na lista normal continua dando pra deixar de seguir um perfil avulso, com o
clique duplo de confirmação.

## Regras do Instagram

Os Termos de Uso do Instagram ("Seus compromissos") proíbem acessar ou
coletar informações de forma automatizada sem permissão expressa deles,
mesmo logado na própria conta. A Peneira lê suas listas de seguidores e de
quem você segue pela API interna do site, e não pela API oficial da Meta —
então **usá-la vai contra os Termos**, por mais devagar que seja, e pode
levar a limitações ou bloqueio da conta. Os limites abaixo reduzem o volume
de requisições, mas não mudam isso. O jeito que respeita os Termos é limpar
pelo próprio app (Seguindo › ordenar por data).

## Limites de segurança

Todos aplicados no background, valem pra lista e pra fila:

- **1 sincronização completa por dia.** Se ela for interrompida (limite do
  Instagram, Chrome encerrando a extensão), o que já foi lido fica salvo e a
  próxima continua de onde parou, sem baixar tudo de novo.
- **No máximo 30 unfollows por dia**, com **60–90 s** entre eles. No limite,
  o botão trava até o dia seguinte; a fila fica salva.
- Se o Instagram responder com limite (429), tudo para por **6 horas**; se
  sinalizar limitação de ação na conta, para por **7 dias**. Nada tenta de
  novo sozinho.

Nada disso garante que o Instagram não limite a conta.

## Instalação (modo desenvolvedor)

1. Abra `chrome://extensions` e ative o "Modo do desenvolvedor".
2. "Carregar sem compactação" → selecione a pasta `peneira-instagram/`.
3. Abra o instagram.com logado, aperte F5 e clique no ícone da Peneira.

## Permissões

- `storage`: guarda a lista, a fila, o contador do dia e as preferências,
  só no seu navegador.
- `cookies`: lê `ds_user_id` e `csrftoken` do instagram.com para as
  requisições.
- `notifications`: aviso de "próximo liberado" quando a aba está em
  segundo plano.
- `https://www.instagram.com/*`: painel na página, leitura das listas e o
  unfollow que você clicar.
