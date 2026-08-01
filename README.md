# Aurora

**Onde o Discord encontra o Minecraft.**

Um assistente pessoal que vive ao mesmo tempo em dois mundos: as telas do servidor
Hylex e o canal de texto do Discord. Enquanto um bot conversa com você, o outro
caminha pelos lobbies, lê hologramas e traz o que o jogo esconde.

[![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![discord.js](https://img.shields.io/badge/discord.js-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.js.org)
[![Mineflayer](https://img.shields.io/badge/mineflayer-0A6E4A?style=for-the-badge)](https://github.com/PrismarineJS/mineflayer)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript)

---

## Sobre

Aurora não é um bot comum de estatísticas. É um elo entre dois universos que
normalmente não se tocam.

De um lado, o Discord — onde as perguntas acontecem. Do outro, o servidor de
Minecraft — onde estão as respostas. O Aurora caminha nessa fronteira: processa
o pedido no chat e envia um personagem real para dentro do jogo buscar a
informação.

O resultado é um bot que não depende de APIs públicas ou bancos de dados
externos. Ele simplesmente... entra no jogo, e volta com o que você pediu.

## A ponte

```
DISCORD          MINE CRAFT
   |                  |
   |   pedido         |
   |----------------->|
   |                  |  caminha até o holograma
   |                  |  lê o ranking
   |                  |  consulta o TAB
   |   resposta       |
   |<-----------------|
   |                  |
```

Dois processos, uma única identidade. O processo principal cuida do Discord;
um processo filho controla o personagem dentro do servidor. Eles se comunicam
por troca de mensagens internas, como dois agentes trabalhando para o mesmo time.

## O que ele faz

- Consulta o perfil completo de qualquer jogador, direto dentro do jogo
- Acompanha os rankings de clãs e de BedWars lendo os hologramas do servidor
- Mostra quem está online agora, direto da lista do servidor
- Verifica a saúde de toda a conexão — do Discord ao Minecraft
- Leva conversas do canal do Discord para dentro do chat do jogo
- Trabalha em segundo plano, mantendo dados sempre atualizados

## Tecnologias

| Tecnologia | Papel |
| --- | --- |
| **Node.js** | Base de todo o sistema |
| **discord.js** | Interface com o Discord |
| **Mineflayer** | O "corpo" dentro do Minecraft |
| **Mineflayer-pathfinder** | Navegação pelos mapas |
| **Puppeteer** | Leitura de perfis fora do jogo |
| **Cheerio** | Interpretação dos dados coletados |

## Como funciona

O Aurora mantém um personagem autêntico dentro do servidor Hylex. Ele se
movimenta, conversa, consulta painéis e lê o ambiente ao redor — da mesma forma
que um jogador real faria.

Quando você pede algo no Discord, o pedido atravessa a ponte, o personagem
executa a tarefa dentro do jogo e a resposta volta para a mesma conversa onde
tudo começou. Um ciclo completo em segundos.

## Evolução

O projeto nasceu pequeno e cresceu com o tempo: começou buscando perfis de
jogadores, depois aprendeu a ler rankings, a acompanhar o servidor em tempo
real e a se manter conectado mesmo diante de quedas. A cada iteração, o Aurora
ficou mais independente — menos consultas externas, mais presença real dentro
do jogo.

Ainda há muito caminho pela frente. Novos modos de jogo, mais automatizações
e um acompanhamento mais profundo da evolução dos jogadores estão sempre no
horizonte.

---

Feito com dedicação para o universo Hylex.
