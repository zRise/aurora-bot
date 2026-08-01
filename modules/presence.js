const fs = require('fs');
const path = require('path');

const ARQUIVO_TOPCLAN = path.join(__dirname, '..', 'data', 'topclan.json');
const ARQUIVO_TOPBW = path.join(__dirname, '..', 'data', 'topbw.json');

// Tipos de atividade do Discord:
// 0 = Playing, 2 = Listening, 3 = Watching, 4 = Competing
const TIPO = {
  PLAYING: 0,
  LISTENING: 2,
  WATCHING: 3,
  COMPETING: 4,
};

function lerJson(caminho) {
  try {
    return JSON.parse(fs.readFileSync(caminho, 'utf-8'));
  } catch {
    return null;
  }
}

function formatarPontos(n) {
  if (n == null || isNaN(n)) return '0';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}K`;
  return String(n);
}

function gerarAtividades() {
  const atividades = [
    // Comandos e propósito do bot
    { type: TIPO.PLAYING, name: '/perfil · /stats · /clan · /topclan' },
    { type: TIPO.PLAYING, name: 'Aurora Stats para o ODY 📊' },
    { type: TIPO.PLAYING, name: 'com a faca no CxC ⚔️' },
    { type: TIPO.PLAYING, name: 'farm de prestígio — meta 20k/dia 💰' },
    { type: TIPO.PLAYING, name: 'guerra de clã contra clã 🛡️' },
    { type: TIPO.PLAYING, name: 'PvP nos modos do ODY 🗡️' },
    { type: TIPO.PLAYING, name: 'estatísticas em tempo real pro clan' },

    // Ouvindo
    { type: TIPO.LISTENING, name: 'os planos do líder do ODY' },
    { type: TIPO.LISTENING, name: 'a música de guerra do ODY' },
    { type: TIPO.LISTENING, name: 'os inimigos chorando no CxC 😢' },
    { type: TIPO.LISTENING, name: 'o som do prestígio subindo ✨' },
    { type: TIPO.LISTENING, name: 'o ping do clan farmando' },

    // Assistindo
    { type: TIPO.WATCHING, name: 'o ranking de clãs subir' },
    { type: TIPO.WATCHING, name: 'as kills do time no PvP' },
    { type: TIPO.WATCHING, name: 'os 20k de prestígio do dia' },
    { type: TIPO.WATCHING, name: 'a XITER tentando alcançar 😈' },
    { type: TIPO.WATCHING, name: 'você sair do lobby pra farmar' },

    // Competindo
    { type: TIPO.COMPETING, name: 'no CxC pelo TOP 1' },
    { type: TIPO.COMPETING, name: 'no Top BedWars' },
    { type: TIPO.COMPETING, name: 'pelo posto de maior do servidor' },
  ];

  // Status dinâmicos com dados reais do jogo
  const topclan = lerJson(ARQUIVO_TOPCLAN);
  if (topclan && Array.isArray(topclan.clans) && topclan.clans.length > 0) {
    const top1 = topclan.clans[0];
    const segundo = topclan.clans[1] || null;
    const dif = segundo ? top1.pontos - segundo.pontos : 0;

    atividades.push({ type: TIPO.PLAYING, name: `Top 1 do servidor: [${top1.tag}] ${formatarPontos(top1.pontos)} pts 🏆` });
    atividades.push({ type: TIPO.WATCHING, name: `${topclan.clans.length} clãs no ranking` });
    if (segundo) {
      atividades.push({ type: TIPO.PLAYING, name: `frente de ${formatarPontos(dif)} pts pro ${segundo.tag} 📈` });
      atividades.push({ type: TIPO.WATCHING, name: `o [${segundo.tag}] no retrovisor` });
    }
  }

  const topbw = lerJson(ARQUIVO_TOPBW);
  if (topbw && Array.isArray(topbw.jogadores) && topbw.jogadores.length > 0) {
    const t = topbw.jogadores[0];
    atividades.push({ type: TIPO.COMPETING, name: `no Top BW — ${t.nick} (${t.pontos} pts)` });
  }

  return atividades;
}

let indice = 0;

function atualizarPresenca(client) {
  const atividades = gerarAtividades();
  if (atividades.length === 0) return;

  const atividade = atividades[indice % atividades.length];
  indice++;

  // Em discord.js 14.27+ setPresence() retorna ClientPresence (não é Promise)
  try {
    client.user.setPresence({
      status: 'dnd',
      activities: [atividade],
    });
  } catch (err) {
    console.error('❌ Erro ao definir presença:', err.message);
  }
}

/**
 * Fica trocando o "status" (Presence/Rich Presence) do bot de forma
 * criativa e voltada pro clã ODY, usando dados reais quando disponível.
 */
function iniciarRotacaoPresenca(client, intervaloMs = 60_000) {
  atualizarPresenca(client);
  setInterval(() => atualizarPresenca(client), intervaloMs);
}

module.exports = { iniciarRotacaoPresenca };
