# Crivo — quem não te segue (Instagram)

Extensão de navegador (Chrome/Edge/Brave, Manifest V3), **para uso pessoal**,
no estilo da Peneira. Mostra **com foto** quem você segue no Instagram e não te
segue de volta, ordena por **tempo de seguido** ou por nome, e ajuda a deixar
de seguir um por vez, com uma fila assistida. É um produto separado: pode ficar
instalado junto com a Peneira.

## Como usar

1. Entre no instagram.com já logado e clique no ícone do Crivo.
2. Clique em **Sincronizar**. O Crivo lê do Instagram a lista de quem você
   segue e a dos seus seguidores, com a sua sessão. Em contas grandes leva
   alguns minutos; se a sincronização cair no meio, a próxima continua de onde
   parou.
3. A lista mostra foto, @ e nome. Ordene por **Seguidos por último**,
   **Seguidos há mais tempo** ou **Nome (A–Z)**. A data em si não aparece: o
   Instagram só informa a ordem em que você seguiu.
4. Deixe de seguir na lista (dois cliques) ou marque vários perfis e clique em
   **Montar fila**: a fila mostra um perfil por vez, com foto, na ordem
   escolhida. **Pular** passa pro próximo; com **Avisar quando liberar**, toca
   um bipe (e aparece uma notificação se a aba estiver em segundo plano). A fila
   fica salva entre sessões.

A lista é atualizada a cada unfollow. Uma sincronização completa nova só pode
ser feita uma vez por dia.

## Se a lista vier vazia

Se o Instagram devolver vazia a lista de quem você segue (costuma acontecer
quando a conta está limitada), o Crivo não grava nada e oferece **Importar
arquivo oficial**:

1. No Instagram, abra **Central de Contas › Suas informações e permissões ›
   Baixar suas informações**.
2. Escolha **Algumas das suas informações › Seguidores e seguindo**.
3. Formato **JSON**, período **Todo o período**. Peça o download.
4. Quando estiver pronto, baixe o **.zip** e selecione no Crivo (ou os arquivos
   `following.json` e `followers_1.json` de dentro dele).

Com o arquivo, a ordem por tempo de seguido continua funcionando. O arquivo não
traz foto: a lista mostra a inicial do @, e a foto aparece só no perfil da vez,
na fila (1 pedido ao Instagram quando ele aparece, no máximo 1 a cada 10 s e 60
por dia).

## Pedidos e limites

- **Sincronização:** 1 completa por dia (continuar uma interrompida não conta).
- **Unfollow:** 1 pedido quando a conta veio da sincronização; 2 no modo
  arquivo (descobre o número da conta pelo @ e deixa de seguir). No máximo **30
  por dia**, com **60–90 s** entre um e outro.
- Se o Instagram responder com limite (429), tudo para por **6 horas**; se
  sinalizar limitação de ação na conta, para por **7 dias**. Nada tenta de novo
  sozinho.
- Fotos da lista: o navegador só baixa as que aparecem na tela. Os links das
  fotos expiram com o tempo; quando isso acontece, aparece a inicial até a
  próxima sincronização.

## Regras do Instagram

Ler as listas e deixar de seguir pela API interna do site **vai contra os
Termos de Uso do Instagram**, que proíbem acessar ou coletar informações de
forma automatizada sem permissão, e pode levar a limitações da conta. Os
limites acima reduzem o risco, mas não o eliminam. O modo arquivo oficial é a
parte que está dentro das regras: é o próprio Instagram que entrega seus dados.

## Instalação (modo desenvolvedor)

1. Abra `chrome://extensions` e ative o "Modo do desenvolvedor".
2. "Carregar sem compactação" → selecione a pasta `crivo-instagram/`.
3. Abra o instagram.com logado, aperte F5 e clique no ícone do Crivo (violeta).

## Permissões

- `storage`: guarda a lista, a fila, os contadores e as preferências, só no seu
  navegador.
- `cookies`: lê `ds_user_id` (sua conta) e `csrftoken` (exigido pelo Instagram
  pra deixar de seguir).
- `notifications`: aviso de "próximo liberado" com a aba em segundo plano.
- `https://www.instagram.com/*`: painel na página, leitura das listas e o
  unfollow que você clicar.
