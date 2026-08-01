const axios = require('axios');

const WEBHOOK_URL = process.env.DISCORD_WEBHOOK;

function limparCodigosDeCor(texto) {
  return texto.replace(/§[0-9a-fk-or]/gi, '').trim();
}

function extrairNickMensagem(texto) {
  let match;

  match = texto.match(/^<([a-zA-Z0-9_*]+)>\s(.+)/);
  if (match) return { nick: match[1], mensagem: match[2], prefix: '' };

  const sepIndex = texto.search(/[»:]/);
  if (sepIndex === -1) return null;

  const antes = texto.substring(0, sepIndex).trim();
  const depois = texto.substring(sepIndex + 1).trim();

  if (!antes || !depois) return null;

  // Extrai [brackets] + texto solto antes do nick (ex: "BETA+ Divindade" ou "[ELITE] BETA+ Divindade")
  const prefixParts = [];
  let rest = antes;
  let br;
  while ((br = rest.match(/^\[(.+?)\]\s*/))) {
    prefixParts.push(`[${br[1]}]`);
    rest = rest.substring(br[0].length);
  }

  const palavras = rest.trim().split(/\s+/);
  const nick = palavras[palavras.length - 1];

  if (!/^[a-zA-Z0-9_*]+$/.test(nick)) return null;

  // Tudo antes do nick é tag/rank (ex: "BETA+")
  if (palavras.length > 1) {
    prefixParts.push(palavras.slice(0, -1).join(' '));
  }

  const prefix = prefixParts.join(' ');

  return { nick, mensagem: depois, prefix };
}

function getAvatarUrl(nick) {
  if (nick.endsWith('*')) {
    return 'https://mc-heads.net/avatar/Steve';
  }
  return `https://mc-heads.net/avatar/${nick}`;
}

function init(bot) {
  if (!WEBHOOK_URL) {
    console.warn('⚠️ DISCORD_WEBHOOK não configurado no .env. Ponte Minecraft→Discord desativada.');
    return;
  }

  bot.on('message', (jsonMsg, position) => {
    if (position === 'game_info') return;

    try {
      const raw = jsonMsg.toString();
      const texto = limparCodigosDeCor(raw);
      if (!texto) return;

      console.log(`[DEBUG WEB] pos="${position}" texto="${texto.substring(0, 80)}"`);

      if (position === 'chat') {
        if (texto.startsWith('>>')) {
          console.log(`📢 ${texto}`);
          enviarWebhook(texto);
          return;
        }

        const parsed = extrairNickMensagem(texto);
        if (!parsed) return;

        const displayName = parsed.prefix ? `${parsed.prefix} ${parsed.nick}` : parsed.nick;
        console.log(`🔊 ${displayName}: ${parsed.mensagem}`);
        enviarWebhook(parsed.mensagem, displayName, parsed.nick);
      } else if (position === 'system') {
        const lower = texto.toLowerCase();
        const isJoinLeave = texto.startsWith('>>') || lower.includes('entrou') || lower.includes('saiu');
        if (isJoinLeave) {
          console.log(`📢 ${texto}`);
          enviarWebhook(texto);
        }
      }
    } catch (err) {
      console.error('[DEBUG webhook erro]', err.message);
    }
  });

}

async function enviarWebhook(mensagem, username, avatarNick) {
  try {
    const payload = { content: mensagem };
    if (username) payload.username = username;
    if (avatarNick) payload.avatar_url = getAvatarUrl(avatarNick);
    await axios.post(WEBHOOK_URL, payload);
  } catch (err) {
    console.error(`❌ Erro webhook${username ? ` (${username})` : ''}:`, err.message);
    if (err.response) {
      console.error(`   Status: ${err.response.status}`);
    }
  }
}

module.exports = { init };
