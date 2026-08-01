require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');

const {
    Client,
    GatewayIntentBits,
    Collection,
    MessageFlags
} = require('discord.js');


const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
    ],
});


// CONFIG TEMPORÁRIA - adicionar cargo automático
const AUTO_ROLE_USER_ID = '530684733475127296';
const AUTO_ROLE_ID = '1520518108631011489';
const GUILD_ID = '1497431841991430245';


// Carrega todos os comandos da pasta /commands automaticamente
client.commands = new Collection();

const commandsPath = path.join(__dirname, 'commands');

const commandFiles = fs.readdirSync(commandsPath)
    .filter(file => file.endsWith('.js'));


for (const file of commandFiles) {

    const command = require(path.join(commandsPath, file));

    // Suporta um arquivo exportando vários comandos (ex: aliases de /help)
    const listaComandos = Array.isArray(command) ? command : [command];

    for (const cmd of listaComandos) {

        if ('data' in cmd && 'execute' in cmd) {

            client.commands.set(cmd.data.name, cmd);

        } else {

            console.warn(
                `[AVISO] O comando em ${file} não possui "data" ou "execute".`
            );
        }
    }
}


// Requisições pendentes enviadas ao Mineflayer (IPC)
const pendingStatsRequests = new Map();
const pendingProgress = new Map();

function iniciarMineflayer() {
  const caminhoMineflayer = path.join(__dirname, 'mineflayer-bot', 'index.js');

  const processo = fork(caminhoMineflayer, [], {
    cwd: path.join(__dirname, 'mineflayer-bot'),
  });

  client.mineflayerProcess = processo;
  client.pendingStatsRequests = pendingStatsRequests;
  client.pendingProgress = pendingProgress;

  // Mapas para comandos personalizados (ex: /clan ver)
  const pendingCommandRequests = new Map();
  client.pendingCommandRequests = pendingCommandRequests;

  // Requisições de /online (lista de jogadores)
  const pendingOnlineRequests = new Map();
  client.pendingOnlineRequests = pendingOnlineRequests;

  // Requisições de /ping (status/latência do in-game)
  const pendingPingRequests = new Map();
  client.pendingPingRequests = pendingPingRequests;

  processo.on('message', (msg) => {
    if (msg.type === 'statsResult' || msg.type === 'statsError') {
      const resolve = pendingStatsRequests.get(msg.requestId);
      if (resolve) {
        pendingStatsRequests.delete(msg.requestId);
        pendingProgress.delete(msg.requestId);
        resolve(msg);
      }
    } else if (msg.type === 'statsProgress') {
      const cb = pendingProgress.get(msg.requestId);
      if (cb) cb(msg);
    } else if (msg.type === 'commandResult') {
      const resolve = pendingCommandRequests.get(msg.requestId);
      if (resolve) {
        pendingCommandRequests.delete(msg.requestId);
        resolve(msg);
      }
    } else if (msg.type === 'onlineResult' || msg.type === 'onlineError') {
      const resolve = pendingOnlineRequests.get(msg.requestId);
      if (resolve) {
        pendingOnlineRequests.delete(msg.requestId);
        resolve(msg);
      }
    } else if (msg.type === 'pingResult' || msg.type === 'pingError') {
      const resolve = pendingPingRequests.get(msg.requestId);
      if (resolve) {
        pendingPingRequests.delete(msg.requestId);
        resolve(msg);
      }
    }
  });

  processo.on('close', (code) => {
    console.log(`⚠️ Mineflayer encerrado com código ${code}`);
    client.mineflayerProcess = null;

    if (encerrandoApp) return;

    // Reconecta sozinho depois de alguns segundos
    clearTimeout(client.mineflayerRestartTimer);
    client.mineflayerRestartTimer = setTimeout(() => {
      if (client.mineflayerProcess) return;
      console.log('🔄 Reiniciando processo Mineflayer...');
      iniciarMineflayer();
    }, 5000);
  });

  processo.on('error', (err) => {
    console.error('❌ Erro ao iniciar Mineflayer:', err);
  });
}

let encerrandoApp = false;
process.on('SIGINT', () => { encerrandoApp = true; });
process.on('SIGTERM', () => { encerrandoApp = true; });

// Bot ficou online
client.once('clientReady', async () => {

    console.log(`✅ Bot online como ${client.user.tag}`);

    iniciarMineflayer();

    try {

        const guild = await client.guilds.fetch(GUILD_ID);

        const member = await guild.members.fetch(AUTO_ROLE_USER_ID);


        await member.roles.add(AUTO_ROLE_ID);


        console.log(
            `✅ Cargo automático adicionado para ${member.user.tag}`
        );


    } catch (error) {

        console.error(
            '❌ Erro ao adicionar cargo automático:',
            error
        );
    }



    const { iniciarRotacaoPresenca } = require('./modules/presence');

    iniciarRotacaoPresenca(client);


    const { REST, Routes } = require("discord.js");

const commands = [];

for (const command of client.commands.values()) {
    commands.push(command.data.toJSON());
}


const rest = new REST({
    version: "10"
}).setToken(process.env.DISCORD_TOKEN);



try {

    console.log("🔄 Removendo comandos antigos do servidor de teste...");

    // Limpa guild commands pra evitar duplicatas com commands globais
    await rest.put(
        Routes.applicationGuildCommands(client.user.id, GUILD_ID),
        { body: [] }
    );

    console.log("✅ Comandos antigos removidos.");


    console.log("🔄 Atualizando comandos slash...");


    await rest.put(
        Routes.applicationCommands(client.user.id),
        {
            body: commands
        }
    );


    console.log("✅ Comandos slash atualizados!");

} catch(err) {

    console.error(
        "❌ Erro ao atualizar comandos:",
        err
    );

}


    const { checarMarcos } = require('./modules/milestoneChecker');

    checarMarcos(client);


    setInterval(() => {

        checarMarcos(client);

    }, 2 * 60 * 1000);


});




// Slash commands
client.on('interactionCreate', async interaction => {

    if (!interaction.isChatInputCommand()) return;


    const command = client.commands.get(interaction.commandName);


    if (!command) {

        console.error(
            `Comando não encontrado: ${interaction.commandName}`
        );

        return;
    }



    try {

        await command.execute(interaction);


    } catch (error) {

        console.error(
            `Erro ao executar ${interaction.commandName}:`,
            error
        );


        const errorMessage = {

            content: '❌ Ocorreu um erro ao executar este comando.',

            flags: MessageFlags.Ephemeral

        };


        if (interaction.replied || interaction.deferred) {

            await interaction.followUp(errorMessage);

        } else {

            await interaction.reply(errorMessage);

        }

    }

});



// Ponte Discord → Minecraft: usuário específico em canal específico
const CANAL_BRIDGE = '1532086646785310851';
const USUARIO_BRIDGE = '530684733475127296';

// Frases de resposta quando o bot é mencionado no chat (voz feminina)
const FRASES_ONLINE = [
  'Estou on-line sim! ✨ Precisa de alguma coisa?',
  'Onzinha, pode falar! 😌',
  'A Aurora tá aqui, viva e teclando. 💜',
  'Claro que tô on-line, acabei de entrar de salto alto. 😏',
  'Online e de olho no ranking do ODY pra você. 📊',
  'Presente! O que precisa? 🫶',
  'Tô on, é só chamar que eu atendo. 🔥',
];

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  // Responde apenas se a mensagem for exatamente a menção do bot (sem @everyone/@here/cargos/texto)
  const mencaoBot = message.content.trim().match(/^<@!?(\d+)>$/);
  if (mencaoBot && mencaoBot[1] === client.user.id) {
    const frase = FRASES_ONLINE[Math.floor(Math.random() * FRASES_ONLINE.length)];
    console.log(`[MENTION] ${message.author.tag} mencionou o bot. Respondendo: "${frase}"`);
    try {
      await message.reply(frase);
    } catch (err) {
      console.error('❌ Erro ao responder menção:', err.message);
    }
    return;
  }

  if (message.channel.id !== CANAL_BRIDGE) return;
  if (message.author.id !== USUARIO_BRIDGE) return;

  console.log(`[BRIDGE] Mensagem de ${message.author.tag}: "${message.content}"`);

  const processo = client.mineflayerProcess;
  if (!processo) {
    console.warn('[BRIDGE] Mineflayer process not available');
    return;
  }

  processo.send({ type: 'sendChat', texto: message.content });
});

client.login(process.env.DISCORD_TOKEN);