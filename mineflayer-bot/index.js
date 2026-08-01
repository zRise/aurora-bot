require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mineflayer = require('mineflayer');
const { pathfinder, Movements, goals } = require('mineflayer-pathfinder');
const discordWebhook = require('../modules/discordWebhook');

const USERNAME = process.env.MC_USERNAME;
const PASSWORD = process.env.MC_PASSWORD;

// Coordenadas perto do holograma "PRESTÍGIO DE CLAN" (lobby principal)
const DESTINO_TOPCLAN = { x: 4975, y: 53, z: 5030 };

// Coordenadas perto do holograma de Rankup/Top BW (lobby de bedwars)
const DESTINO_TOPBW = { x: 488, y: 55, z: 524 };

// Arquivos compartilhados com o bot Discord (ficam na pasta data/ do projeto principal)
const ARQUIVO_TOPCLAN = path.join(__dirname, '..', 'data', 'topclan.json');
const ARQUIVO_TOPBW = path.join(__dirname, '..', 'data', 'topbw.json');

// A cada quantos minutos relemos o holograma do Top Clã (PRIORIDADE)
const INTERVALO_TOPCLAN_MS = 20 * 60 * 1000; // 20 minutos

// A cada quantos ciclos de Top Clã o bot também vai atualizar o Top BW.
// 3 ciclos de 20 min = 1 hora
const CICLOS_ENTRE_TOPBW = 3;

if (!USERNAME || !PASSWORD) {
  console.error('❌ Configure MC_USERNAME e MC_PASSWORD no arquivo .env antes de rodar.');
  process.exit(1);
}

// ---------- Utilidades gerais ----------

function limparCodigosDeCor(texto) {
  return texto.replace(/§[0-9a-fk-or]/gi, '').trim();
}

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function salvarJson(arquivo, dados) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, JSON.stringify(dados, null, 2), 'utf-8');
}

// ---------- Parsing do Top Clã ----------

function parseLinhaClan(textoLimpo) {
  const match = textoLimpo.match(/(\d+)º\s*\[([^\]]+)\]\s*-\s*([\d.]+)/);
  if (!match) return null;

  const [, rankStr, tag, pontosStr] = match;
  return {
    rank: parseInt(rankStr, 10),
    tag,
    pontos: parseInt(pontosStr.replace(/\./g, ''), 10),
  };
}

function coletarTopClan() {
  const entidades = Object.values(bot.entities);
  const resultados = [];

  for (const e of entidades) {
    if (e.name !== 'ArmorStand') continue;
    const textoRaw = e.metadata && e.metadata[2];
    if (typeof textoRaw !== 'string') continue;

    const textoLimpo = limparCodigosDeCor(textoRaw);
    const linha = parseLinhaClan(textoLimpo);
    if (linha) resultados.push(linha);
  }

  const unicos = new Map();
  for (const item of resultados) unicos.set(item.rank, item);
  return [...unicos.values()].sort((a, b) => a.rank - b.rank);
}

function salvarTopClan(topClan) {
  salvarJson(ARQUIVO_TOPCLAN, { atualizadoEm: new Date().toISOString(), clans: topClan });
  console.log(`💾 Top Clã salvo em ${ARQUIVO_TOPCLAN} (${topClan.length} clãs)`);
}

// ---------- Parsing do Top BW ----------
// Formato esperado (depois de limpar as cores), baseado no holograma real:
// "1º zChebaPvP_* - [✪ Legend] (29216)"
// "7º refletivo - [✪ Prime IV] (891)"

function parseLinhaBW(textoLimpo) {
  const match = textoLimpo.match(/^(\d+)º\s+(.+?)\s*-\s*\[(.*?)\]\s*\((\d+)\)$/);
  if (!match) return null;

  const [, rankStr, nick, prestigio, pontosStr] = match;
  return {
    rank: parseInt(rankStr, 10),
    nick: nick.trim(),
    prestigio: prestigio.trim(),
    pontos: parseInt(pontosStr, 10),
  };
}

// Salva TUDO que o bot viu perto do holograma num .txt de debug, pra facilitar
// conferência manual caso o parsing de algo saia errado (igual ao goto.txt
// que você usava antes pra vasculhar manualmente).
function salvarDebugTopBW(todosOsTextos) {
  const arquivo = path.join(__dirname, 'debug', 'topbw_raw.txt');
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, todosOsTextos.join('\n'), 'utf-8');
}

function coletarTopBW() {
  const entidades = Object.values(bot.entities);
  const jogadores = [];
  const todosOsTextos = [];
  const textosNaoReconhecidos = [];
  let pagina = null;
  let terminaEm = null;

  for (const e of entidades) {
    if (e.name !== 'ArmorStand') continue;
    const textoRaw = e.metadata && e.metadata[2];
    if (typeof textoRaw !== 'string') continue;

    const textoLimpo = limparCodigosDeCor(textoRaw);
    if (!textoLimpo) continue;

    todosOsTextos.push(textoLimpo);

    const linha = parseLinhaBW(textoLimpo);
    if (linha) {
      jogadores.push(linha);
      continue;
    }

    const matchPagina = textoLimpo.match(/Página:\s*(\d+\/\d+)/i);
    if (matchPagina) {
      pagina = matchPagina[1];
      continue;
    }

    const matchTermina = textoLimpo.match(/Termina em:\s*(.+)/i);
    if (matchTermina) {
      terminaEm = matchTermina[1].trim();
      continue;
    }

    if (textoLimpo.toLowerCase() !== 'top season') {
      textosNaoReconhecidos.push(textoLimpo);
    }
  }

  salvarDebugTopBW(todosOsTextos);

  if (textosNaoReconhecidos.length > 0) {
    console.log('📋 Textos perto do Top BW que não bateram com nenhum padrão conhecido (também salvos em debug/topbw_raw.txt):');
    console.log(textosNaoReconhecidos);
  }

  const unicos = new Map();
  for (const item of jogadores) unicos.set(item.rank, item);
  const listaOrdenada = [...unicos.values()].sort((a, b) => a.rank - b.rank);

  return { jogadores: listaOrdenada, pagina, terminaEm };
}

function salvarTopBW(dadosBW) {
  salvarJson(ARQUIVO_TOPBW, {
    atualizadoEm: new Date().toISOString(),
    pagina: dadosBW.pagina,
    terminaEm: dadosBW.terminaEm,
    jogadores: dadosBW.jogadores,
  });
  console.log(`💾 Top BW salvo em ${ARQUIVO_TOPBW} (${dadosBW.jogadores.length} jogadores)`);
}

// ---------- Navegação (pathfinder) ----------

function irAte(destino, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      bot.pathfinder.stop();
      reject(new Error('Timeout tentando chegar ao destino'));
    }, timeoutMs);

    bot.pathfinder.setGoal(new goals.GoalNear(destino.x, destino.y, destino.z, 2));

    bot.once('goal_reached', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

// ---------- Navegação até o NPC do Bedwars ----------

const DESTINO_NPC_BW = { x: 4964, y: 53, z: 5000 };

function obterNomeEntidade(e) {
  if (e.username) return e.username;
  try {
    const raw = e.metadata && e.metadata[2];
    if (typeof raw === 'string' && raw.length > 0) {
      return limparCodigosDeCor(raw);
    }
  } catch (err) {
    // ignora, cai no fallback abaixo
  }
  return e.name || e.displayName || 'desconhecido';
}

function encontrarNpcMaisProximo(origem, raio = 5) {

  const entidades = Object.values(bot.entities);

  let melhorNpc = null;
  let menorDistancia = Infinity;

  const candidatas = [];


  for (const e of entidades) {

    if (!e || e === bot.entity) continue;
    if (!e.position) continue;


    const dist = e.position.distanceTo(origem);


    if (dist > raio) continue;


    const nome = obterNomeEntidade(e);


    candidatas.push({
      nome,
      tipo: e.name,
      entityType: e.type,
      dist: dist.toFixed(2)
    });



    // SOMENTE NPC PLAYER
    if (
      e.type === 'player' &&
      nome.includes('[NPC]')
    ) {

      if (dist < menorDistancia) {

        melhorNpc = e;
        menorDistancia = dist;

      }

    }

  }


  console.log(
    "🔎 NPCs encontrados:",
    candidatas.filter(e => e.nome.includes('[NPC]'))
  );


  return melhorNpc;
}

async function irParaLobbyBedwars() {

  console.log('🧭 Indo até o NPC do Bedwars...');

  await irAte(DESTINO_NPC_BW);

  await esperar(1000);


  const posAntes = bot.entity.position.clone();

  console.log(
    `📍 Posição antes do NPC: X:${posAntes.x.toFixed(2)} Y:${posAntes.y.toFixed(2)} Z:${posAntes.z.toFixed(2)}`
  );


  const npc = encontrarNpcMaisProximo(posAntes);


  if (!npc) {
    throw new Error(
      '❌ Nenhum NPC encontrado perto das coordenadas do Bedwars.'
    );
  }


  const nomeNpc = obterNomeEntidade(npc);


  console.log(
    `🎯 NPC encontrado: ${nomeNpc} | Tipo: ${npc.name} | ID: ${npc.id}`
  );


  bot.setQuickBarSlot(3);

  await esperar(500);



  for (let tentativa = 1; tentativa <= 5; tentativa++) {

    console.log(`🖱️ Tentativa ${tentativa}/5 clicando no NPC...`);


    bot.lookAt(
      npc.position.offset(0, 1, 0),
      true
    );


    await esperar(300);


    // tenta interação normal
try {

    bot.activateEntity(npc);

    console.log("🖱️ Clique direito enviado no NPC");

} catch(err) {

    console.log(
        "❌ Erro no clique:",
        err.message
    );

}



    await esperar(1500);



    const posAtual = bot.entity.position.clone();


    const distancia = posAtual.distanceTo(posAntes);


    console.log(
      `📍 Após tentativa ${tentativa}: X:${posAtual.x.toFixed(2)} Y:${posAtual.y.toFixed(2)} Z:${posAtual.z.toFixed(2)}`
    );


    console.log(
      `📏 Distância alterada: ${distancia.toFixed(2)} blocos`
    );



    // detectou teleporte
    if (distancia > 15) {

      console.log(
        '✅ TELEPORTE DETECTADO! Entrou no lobby BedWars.'
      );


      return true;
    }

  }

  throw new Error(
    '❌ NPC não respondeu após 5 tentativas.'
  );

}

async function voltarParaLobbyPrincipal() {
  console.log('🧭 Voltando pro lobby principal via /lobby...');
  bot.chat('/lobby');

  await esperar(4000); // dá tempo do teleporte acontecer (sem GUI de confirmação)
  console.log('✅ Deve ter voltado pro lobby principal.');
}

// ---------- Navegação para Lobby 1 via estrela do nether ----------

async function irParaLobby1() {
  console.log('🏠 Indo para Lobby Geral #1...');

  const netherStar = bot.inventory.items().find(
    item => item.name === 'nether_star' || item.type === 399
  );
  if (!netherStar) {
    console.warn('⚠️ Nether Star não encontrada. Tentando /lobby...');
    bot.chat('/lobby');
    await esperar(4000);
    return;
  }

  try {
    await bot.equip(netherStar, 'hand');
    await esperar(500);

    const window = await new Promise((resolve) => {
      const timeout = setTimeout(() => {
        bot.removeListener('windowOpen', onOpen);
        resolve(null);
      }, 5000);

      function onOpen(w) {
        clearTimeout(timeout);
        bot.removeListener('windowOpen', onOpen);
        resolve(w);
      }

      bot.on('windowOpen', onOpen);
      bot.activateItem();
    });

    if (!window) {
      console.warn('⚠️ GUI do seletor de lobby não abriu');
      return;
    }

    console.log(`📦 GUI aberta: ${window.title}`);

    for (let i = 0; i < window.slots.length; i++) {
      const item = window.slots[i];
      if (!item) continue;
      const nome = limparCodigosDeCor(item.displayName || '');
      if (nome.includes('Lobby Geral') && (nome.includes('#1') || nome.endsWith('1'))) {
        console.log(`✅ Clicando em "${nome}"...`);
        await bot.clickWindow(i, 0, 0);
        await esperar(4000);
        console.log('✅ Teleportado para Lobby Geral #1');
        return;
      }
    }

    console.warn('⚠️ Lobby Geral #1 não encontrado na GUI');
  } catch (err) {
    console.error('❌ Erro ao ir para Lobby 1:', err.message);
  }
}

// ---------- Controle de ciclos ----------

// Começa em (CICLOS_ENTRE_TOPBW - 1) pra que a PRIMEIRA coleta de Top Clã já
// dispare uma visita ao Top BW também. Depois disso, o contador reseta pra 0
// e volta ao ritmo normal (a cada CICLOS_ENTRE_TOPBW ciclos = 1h).
let ciclosTopClan = CICLOS_ENTRE_TOPBW - 1;
let emViagem = false;

// ---------- Ciclo do Top BW (secundário) ----------

async function executarCicloTopBW() {
  emViagem = true;
  try {
    await irParaLobbyBedwars();
    await irAte(DESTINO_TOPBW);
    await esperar(3000); // tempo pra "assentar" perto do holograma

    const dadosBW = coletarTopBW();
    if (dadosBW.jogadores.length === 0) {
      console.warn('⚠️ Coleta do Top BW veio vazia. Mantendo dados antigos no arquivo.');
    } else {
      salvarTopBW(dadosBW);
    }

    await voltarParaLobbyPrincipal();
    await irAte(DESTINO_TOPCLAN); // volta pro posto do topclan
  } catch (err) {
    console.error('❌ Erro durante o ciclo do Top BW:', err);
    // Em caso de erro, tenta pelo menos garantir que o bot volte pro posto do topclan
    try {
      await voltarParaLobbyPrincipal();
      await irAte(DESTINO_TOPCLAN);
    } catch (err2) {
      console.error('❌ Não consegui voltar pro lobby principal depois do erro:', err2);
    }
  } finally {
    emViagem = false;
  }
}

// ---------- Ciclo principal (Top Clã, prioridade) ----------

async function executarCicloPrincipal() {
  console.log('🔄 Atualizando dados do Top Clã...');
  const topClan = coletarTopClan();

  if (topClan.length === 0) {
    console.warn(
      '⚠️ A coleta veio vazia (0 clãs) — provavelmente o holograma estava sendo recriado ' +
      'pelo servidor nesse instante, ou o bot perdeu a visão da área momentaneamente. ' +
      'Mantendo os dados antigos no arquivo em vez de sobrescrever com vazio.'
    );
  } else {
    salvarTopClan(topClan);
  }

  ciclosTopClan++;
  if (ciclosTopClan >= CICLOS_ENTRE_TOPBW) {
    ciclosTopClan = 0;
    await executarCicloTopBW();
  }
}

// ---------- Bot ----------

const statsCollector = require('./statsCollector');
const { executarComando } = require('./commandExecutor');

// Estados para controle de concorrência
let botPronto = false;
let botConectado = false;
let timestampEntrada = null;
let coletandoStats = false;
let executandoComando = false;
let encerrando = false;
const filaStats = [];
const filaComandos = [];

function encerrarProcesso() {
  if (encerrando) return;
  encerrando = true;
  // Pequena espera pra liberar os logs antes de sair; o processo pai reinicia.
  setTimeout(() => process.exit(0), 1000);
}

async function processarFilaStats() {
  if (!botConectado && filaStats.length > 0) {
    const { nick, requestId } = filaStats.shift();
    console.log('[STATS] Bot desconectado, respondendo erro para a requisição.');
    if (typeof process.send === 'function') {
      process.send({ type: 'statsError', requestId, error: 'Bot desconectado do servidor de jogo. Reconectando...' });
    }
    if (filaStats.length > 0) processarFilaStats();
    return;
  }
  if (!botPronto || coletandoStats || filaStats.length === 0) {
    if (!botPronto && filaStats.length > 0) {
      console.log('[STATS] Bot não está pronto ainda, requisição na fila aguarda.');
    }
    return;
  }
  coletandoStats = true;
  const savedEmViagem = emViagem;
  emViagem = true;

  const { nick, requestId } = filaStats.shift();
  try {
    const result = await statsCollector.coletarStats(nick, bot, (progress) => {
      if (typeof process.send === 'function') {
        process.send({ type: 'statsProgress', requestId, ...progress });
      }
    });
    if (typeof process.send === 'function') {
      process.send({ type: 'statsResult', requestId, ...result });
    }
  } catch (err) {
    if (typeof process.send === 'function') {
      process.send({ type: 'statsError', requestId, error: err.message });
    }
  } finally {
    coletandoStats = false;
    emViagem = savedEmViagem;
    if (filaStats.length > 0) processarFilaStats();
  }
}

async function processarFilaComandos() {
  if (!botConectado && filaComandos.length > 0) {
    const { requestId } = filaComandos.shift();
    if (typeof process.send === 'function') {
      process.send({ type: 'commandResult', requestId, lines: [], error: 'Bot desconectado do servidor de jogo.' });
    }
    if (filaComandos.length > 0) processarFilaComandos();
    return;
  }
  if (!botPronto || executandoComando || coletandoStats || filaComandos.length === 0) return;
  executandoComando = true;

  const { comando, requestId } = filaComandos.shift();
  try {
    const lines = await executarComando(comando, bot);
    if (typeof process.send === 'function') {
      process.send({ type: 'commandResult', requestId, comando, lines });
    }
  } catch (err) {
    if (typeof process.send === 'function') {
      process.send({ type: 'commandResult', requestId, comando, lines: [], error: err.message });
    }
  } finally {
    executandoComando = false;
    if (filaComandos.length > 0) processarFilaComandos();
  }
}

// ---------- Lista de jogadores online (TAB) ----------

function limparTextoTab(texto) {
  return (texto || '').replace(/§[0-9a-fk-or]/gi, '').trim();
}

// Lê a lista de jogadores diretamente do TAB do servidor. O displayName do
// pacote player_info é exatamente o nome que aparece no TAB (com rank/prestígio).
function coletarJogadoresOnline() {
  const jogadores = [];
  if (!bot || !bot.players) return { jogadores, maxPlayers: 0 };

  for (const player of Object.values(bot.players)) {
    if (!player || !player.username) continue;
    if (player.username === bot.username) continue; // ignora o próprio bot

    let tab = player.username;
    if (player.displayName && typeof player.displayName.toString === 'function') {
      const nomeTab = limparTextoTab(player.displayName.toString());
      if (nomeTab) tab = nomeTab;
    }

    jogadores.push({ nick: player.username, tab });
  }

  const maxPlayers = (bot.game && bot.game.maxPlayers) || 0;
  return { jogadores, maxPlayers };
}

if (typeof process.send === 'function') {
  process.on('message', (msg) => {
    if (msg.type === 'getStats') {
      filaStats.push({ nick: msg.nick, requestId: msg.requestId });
      processarFilaStats();
    } else if (msg.type === 'sendCommand') {
      filaComandos.push({ comando: msg.comando, requestId: msg.requestId });
      processarFilaComandos();
    } else if (msg.type === 'getOnline') {
      const { requestId } = msg;
      if (!botConectado || !bot || !bot.players) {
        process.send({ type: 'onlineError', requestId, error: 'Bot ainda não está conectado ao servidor.' });
        return;
      }
      const { jogadores, maxPlayers } = coletarJogadoresOnline();
      console.log(`[ONLINE] ${jogadores.length} jogador(es) no TAB (max ${maxPlayers}):`);
      jogadores.forEach((j) => console.log(`[ONLINE]   ${j.tab}`));
      process.send({ type: 'onlineResult', requestId, jogadores, maxPlayers });
    } else if (msg.type === 'getPing') {
      const { requestId } = msg;
      if (!botConectado || !bot || !timestampEntrada) {
        process.send({ type: 'pingResult', requestId, connected: false });
        return;
      }
      process.send({
        type: 'pingResult',
        requestId,
        connected: true,
        ping: Math.round(bot.latency || 0),
        uptimeMs: Date.now() - timestampEntrada,
        username: bot.username,
      });
    } else if (msg.type === 'sendChat') {
      console.log(`[BRIDGE] IPC recebido, texto="${msg.texto}"`);
      if (botConectado && bot && typeof bot.chat === 'function') {
        console.log('[BRIDGE] Chamando bot.chat()...');
        bot.chat(msg.texto);
        console.log('[BRIDGE] bot.chat() executado');
      } else {
        console.warn('[BRIDGE] Bot desconectado, ignorando mensagem do Discord.');
      }
    }
  });

  // Se o processo pai (Discord bot) morrer/reiniciar, o filho também encerra,
  // senão ele fica órfão segurando a conexão do servidor e o novo fork é kickado.
  process.on('disconnect', () => {
    console.log('🔌 Processo pai desconectado, encerrando mineflayer.');
    botConectado = false;
    encerrarProcesso();
  });
}

const bot = mineflayer.createBot({
  host: 'pirata.hylex.gg',
  port: 25594,
  username: USERNAME,
  auth: 'offline',
  version: '1.8.9',
});

bot.loadPlugin(pathfinder);

bot.once('spawn', () => {
  console.log(`✅ Bot entrou. Posição: ${JSON.stringify(bot.entity.position)}`);
  botConectado = true;
  timestampEntrada = Date.now();

  setTimeout(() => {
    bot.chat(`/login ${PASSWORD}`);

    setTimeout(async () => {
      const mcData = require('minecraft-data')(bot.version);
      const movements = new Movements(bot, mcData);
      bot.pathfinder.setMovements(movements);

      discordWebhook.init(bot);

      // Garantir que está no Lobby 1 antes de tudo
      await irParaLobby1();

      console.log('🚶 Indo até o holograma do Top Clã...');
      try {
        await irAte(DESTINO_TOPCLAN);
        botPronto = true;
        console.log('[STATS] Bot pronto para receber requisições de perfil.');
        if (filaStats.length > 0) processarFilaStats();
        iniciarRotinas();

        // Log único de verificação do TAB (mostra se os ranks estão vindo)
        setTimeout(() => {
          const { jogadores, maxPlayers } = coletarJogadoresOnline();
          console.log(`[TAB] Lista atual (${jogadores.length}/${maxPlayers}):`);
          jogadores.forEach((j) => console.log(`[TAB]   ${j.tab}`));
        }, 6000);
      } catch (err) {
        console.error('❌ Não consegui chegar no holograma do Top Clã:', err);
      }
    }, 2000);
  }, 2000);
});

function iniciarRotinas() {
  console.log('🎯 Chegou perto do holograma. Vou ficar aqui coletando dados periodicamente.');

  // Primeira coleta, alguns segundos depois de chegar
  setTimeout(() => {
    executarCicloPrincipal();
  }, 3000);

  // Coletas seguintes, no intervalo configurado
  setInterval(() => {
    if (emViagem) {
      console.log('⏳ Pulando esse ciclo porque o bot ainda está em viagem pro Top BW.');
      return;
    }
    executarCicloPrincipal();
  }, INTERVALO_TOPCLAN_MS);

  // Rotina anti-AFK: pula e olha pra direções diferentes de tempos em tempos,
  // pra evitar que o servidor detecte o bot como parado/AFK e o kicke ou teleporte.
  // Fica pausada enquanto o bot está em viagem pro Top BW, pra não atrapalhar
  // o pathfinder/GUI durante o trajeto.
  setInterval(() => {
    if (emViagem) return;

    const yaw = Math.random() * Math.PI * 2;
    const pitch = (Math.random() - 0.5) * 0.5;
    bot.look(yaw, pitch, true);

    bot.setControlState('jump', true);
    setTimeout(() => bot.setControlState('jump', false), 400);
  }, 30_000);
}

bot.on('kicked', (reason) => {
  console.log('❌ O bot foi kickado do servidor. Motivo:', reason);
  botConectado = false;
  timestampEntrada = null;
  encerrarProcesso();
});

bot.on('error', (err) => {
  console.error('❌ Erro de conexão:', err);
  botConectado = false;
  timestampEntrada = null;
  encerrarProcesso();
});

bot.on('end', () => {
  console.log('🔌 Conexão encerrada. (Considere reiniciar o processo automaticamente em produção)');
  botConectado = false;
  timestampEntrada = null;
  encerrarProcesso();
});