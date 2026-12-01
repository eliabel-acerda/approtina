# Peneira — quem não te segue (Instagram)

Extensão de navegador (Chrome/Edge/Brave, Manifest V3), **para uso pessoal**.
Mostra quem você segue no Instagram e não te segue de volta, a partir do
**arquivo oficial** que o próprio Instagram deixa você baixar, e ajuda a deixar
de seguir essas contas uma por vez, com uma fila assistida.

## 1. Baixe seus dados no Instagram

1. No Instagram, abra **Central de Contas › Suas informações e permissões ›
   Baixar suas informações**.
2. Escolha **Algumas das suas informações › Seguidores e seguindo**.
3. Formato: **JSON** · Período: **Todo o período**. Peça o download.
4. Quando o Instagram avisar que está pronto (pode levar de minutos a horas),
   baixe o arquivo **.zip**.

O arquivo traz o @ de cada conta e a **data em que você seguiu**. Ele não traz
foto de perfil, então a lista mostra a inicial do @.

## 2. Importe na Peneira

Abra o instagram.com, clique no ícone da Peneira e em **Selecionar arquivo**.
Pode escolher o .zip inteiro, ou os arquivos `following.json` e
`followers_1.json` (e `followers_2.json`… se houver) de dentro dele.

A lista é do dia em que você baixou o arquivo. Pra atualizar, baixe um novo e
clique em **Importar arquivo novo**. Contas que você deixa de seguir pela
Peneira já saem da lista na hora.

## 3. Deixe de seguir

- **Na lista:** "Deixar de seguir" pede dois cliques (o segundo confirma).
- **Na fila:** marque os perfis (ou **Selecionar todos**) e clique em
  **Montar fila**. A fila mostra um perfil por vez, na ordem escolhida
  (seguidos por último, há mais tempo ou por nome). **Pular** passa pro
  próximo. Com **Avisar quando liberar**, toca um bipe quando o próximo fica
  disponível e, com a aba em segundo plano, aparece uma notificação. A fila
  fica salva entre sessões.

Cada unfollow faz **2 pedidos** ao Instagram, usando a sua sessão do
instagram.com: descobrir o número da conta pelo @ (o arquivo não traz) e
deixar de seguir. Se a conta não existir mais, ou se você já não a seguir,
ela sai da lista sem o segundo pedido.

**Foto na fila:** na fila, o primeiro pedido é feito assim que o perfil
aparece, e traz junto a foto dele; o clique faz só o segundo. Pular um perfil
custa só esse primeiro pedido. As buscas têm intervalo mínimo de 10 s e teto de
60 por dia. A lista continua só com as iniciais, sem nenhum pedido.

## Limites (aplicados no background)

- No máximo **30 unfollows por dia**, com **60–90 s** entre um e outro. No
  limite, o botão trava até o dia seguinte.
- Se o Instagram responder com limite (429), tudo para por **6 horas**; se
  sinalizar limitação de ação na conta, para por **7 dias**. Nada tenta de
  novo sozinho.

## Regras do Instagram

- **Ler as listas pelo arquivo oficial está dentro das regras:** é o próprio
  Instagram que entrega seus dados, e a Peneira só lê o arquivo no seu
  navegador. Nada é enviado pra fora.
- **O botão de unfollow não está:** ele usa a API interna do site, e os
  Termos de Uso proíbem acessar ou coletar informações de forma automatizada
  sem permissão. Os limites acima reduzem o risco, mas não o eliminam. O jeito
  totalmente dentro das regras é abrir o perfil (clicando no @) e deixar de
  seguir pelo próprio Instagram.

## Instalação (modo desenvolvedor)

1. Abra `chrome://extensions` e ative o "Modo do desenvolvedor".
2. "Carregar sem compactação" → selecione a pasta `peneira-instagram/`.
3. Abra o instagram.com logado, aperte F5 e clique no ícone da Peneira.

## Permissões

- `storage`: guarda a lista importada, a fila, o contador do dia e as
  preferências, só no seu navegador.
- `cookies`: lê o `csrftoken` do instagram.com, que o Instagram exige pra
  deixar de seguir.
- `notifications`: aviso de "próximo liberado" com a aba em segundo plano.
- `https://www.instagram.com/*`: mostrar o painel na página e fazer o unfollow
  que você clicar.
