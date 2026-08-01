# Aurora 💜

Bot pessoal de Discord para o servidor **Hylex**, que coleta estatísticas de jogadores dentro do Minecraft usando um bot Mineflayer.

## Objetivo

Automatizar consultas de estatísticas e informações do servidor Hylex direto no Discord, sem precisar abrir o jogo.

## O que faz hoje

- **Perfil / Stats** — busca perfil e estatísticas de jogadores (in-game e via site)
- **Online** — lista jogadores online direto do TAB do servidor
- **Ping** — latência do bot, da API do Discord, do Mineflayer e do sistema
- **Top Clã / Top BW** — coleta hologramas de ranking periodicamente
- **Clã** — informações de clãs
- **Bridge** — encaminha mensagens de um canal do Discord para o chat do jogo
- **Rotinas automáticas** — adição de cargo, rotação de presença, checagem de marcos, coleta de top clãs a cada 20 min

## Tecnologias

- Node.js (CommonJS)
- discord.js v14
- mineflayer + mineflayer-pathfinder (bot in-game)
- puppeteer-extra (scraping do site)
- cheerio (parser de HTML)
- PM2 (manutenção no Raspberry)

## Estrutura

```
├── index.js              # Entry point + IPC com o Mineflayer
├── deploy-commands.js    # Registro dos slash commands
├── commands/             # Comandos do Discord
├── mineflayer-bot/       # Processo filho (bot in-game)
├── modules/              # Presence, scraper, parser, webhook, milestones
├── embeds/               # Montagem de embeds
├── data/                 # JSONs gerados (topclan, topbw, milestones)
└── .env                  # Configurações (NÃO versionar)
```

## Como iniciar

```bash
npm install
npm start        # ou: node index.js
```

O `index.js` inicia o Mineflayer automaticamente como processo filho (e o reinicia se cair).

## Manter rodando no Raspberry (PM2)

```bash
pm2 start index.js --name aurora
pm2 save
```

### Comandos úteis do PM2

```bash
pm2 status                 # status de todos os processos
pm2 logs aurora            # ver logs em tempo real
pm2 restart aurora         # reiniciar o bot
pm2 stop aurora            # parar o bot
pm2 save                   # salvar a lista de processos
pm2 startup                # iniciar automaticamente no boot
pm2 monit                  # monitorar CPU/RAM em tempo real
```

## Observações de configuração

- Todas as variáveis sensíveis ficam em `.env` (NUNCA commitar):
  - `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`
  - `MC_USERNAME`, `MC_PASSWORD` (conta do jogo)
  - `DISCORD_WEBHOOK` (avisos de marcos)
- O Mineflayer conecta no **Hylex** (`pirata.hylex.gg:25594`, versão 1.8.9, auth offline).
- O bot do jogo usa `/login` com a senha da conta offline.
- IDs de canais/usuários da bridge ficam no `index.js` (constantes no topo).
- Rotinas e intervalos (ex: coleta do Top Clã) ficam no `mineflayer-bot/index.js`.

## Ideias futuras

- Mais minigames no scraper
- Gráficos/evolução de estatísticas ao longo do tempo
- Alertas de marcos via embed mais ricos
- Painel web com status do bot
