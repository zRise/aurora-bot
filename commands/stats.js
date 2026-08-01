const { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags } = require('discord.js');

const SELECT_CATEGORY = 'stats_cat';
const SELECT_SUBMODE = 'stats_sub';
const BACK_TO_CATEGORIES = 'stats_back_cat';

// Itens do lobby para FILTRAR (não são minigames de verdade)
const LOBBY_ITEMS = [
  'loja', 'modos de jogo', 'seletor de lobby', 'meu perfil', 'cosméticos',
  'sair', 'adicionar amigo', 'convidar para party', 'reportar', 'bloquear',
  'tags', 'medalhas', 'ranked', 'jogadores', 'visíveis',
  'amigos', 'party', 'cosmético',
];

const CATEGORY_EMOJIS = {
  bedwars: '🛏️', skywars: '☁️', duels: '⚔️', bridge: '🌉',
  blocksumo: '🧱', buildbattle: '🏗️', kitpvp: '🗡️', hg: '🔥',
  arena: '⚔️', lobby: '🏠', clan: '🏆', murder: '🔪',
  eggwars: '🥚', the_bridge: '🌉', sumo: '🤼', boxing: '🥊',
  classic: '🎯', op: '💎', uhc: '⛏️', mega: '🌟',
};

function emojiModo(key) {
  for (const [k, v] of Object.entries(CATEGORY_EMOJIS)) {
    if (key.includes(k)) return v;
  }
  return '🎮';
}

function formatarNumero(n) {
  if (n === null || n === undefined || n === '') return '—';
  const num = typeof n === 'number' ? n : parseFloat(String(n).replace(/\./g, ''));
  if (isNaN(num)) return String(n);
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(num >= 10000 ? 0 : 1) + 'K';
  return num.toLocaleString('pt-BR');
}

function formatarTempo(valor) {
  // Se já veio formatado do servidor (ex: "7d 14h 32m 8s"), passar direto
  if (typeof valor === 'string' && /[a-zA-Z]/.test(valor)) return valor;
  const segundos = valor;
  if (!segundos || segundos === 0 || segundos === '—') return '—';
  const total = typeof segundos === 'number' ? segundos : parseInt(String(segundos).replace(/\D/g, ''), 10);
  if (!total || isNaN(total)) return String(segundos);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const partes = [];
  if (d > 0) partes.push(`${d}d`);
  if (h > 0) partes.push(`${h}h`);
  if (m > 0) partes.push(`${m}m`);
  if (s > 0 || partes.length === 0) partes.push(`${s}s`);
  return partes.join(' ');
}

function filtrarLobby(items) {
  return items.filter(([key, cat]) => {
    const name = (cat.displayName || key).toLowerCase();
    return !LOBBY_ITEMS.some(l => name.includes(l));
  });
}

function processarStats(stats) {
  const processed = {};
  for (let [key, cat] of Object.entries(stats)) {
    const name = (cat.displayName || key).toLowerCase();
    if (LOBBY_ITEMS.some(l => name.includes(l))) continue;

    const newStats = {};
    for (let [statKey, statVal] of Object.entries(cat.stats || {})) {
      const sk = statKey.toLowerCase();
      // Só formata como tempo se for explicitamente "tempo jogado/online" e não "jogadas/partidas"
      if (sk.includes('tempo') || (sk.includes('jogado') && !sk.includes('jogadas') && !sk.includes('jogados'))) {
        newStats[statKey] = formatarTempo(statVal);
      } else {
        newStats[statKey] = formatarNumero(statVal);
      }
    }

    const newSubModes = {};
    for (let [subKey, sub] of Object.entries(cat.subModes || {})) {
      const subName = (sub.displayName || subKey).toLowerCase();
      if (LOBBY_ITEMS.some(l => subName.includes(l))) continue;
      const newSubStats = {};
      for (let [sk, sv] of Object.entries(sub.stats || {})) {
        if (sk.includes('tempo') || (sk.includes('jogado') && !sk.includes('jogadas') && !sk.includes('jogados'))) {
          newSubStats[sk] = formatarTempo(sv);
        } else {
          newSubStats[sk] = formatarNumero(sv);
        }
      }
      newSubModes[subKey] = { ...sub, stats: newSubStats };
    }

    processed[key] = { ...cat, stats: newStats, subModes: newSubModes };
  }
  return processed;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('Estatísticas detalhadas de um jogador (coletado in-game)')
    .addStringOption(opt =>
      opt.setName('nick').setDescription('Nickname do jogador').setRequired(true)
    ),

  async execute(interaction) {
    const nick = interaction.options.getString('nick');
    const processo = interaction.client.mineflayerProcess;

    if (!processo) {
      return interaction.reply({
        content: '❌ Bot Mineflayer offline. Use `/perfil` para buscar via site.',
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply();

    const requestId = `${interaction.user.id}_${Date.now()}`;
    const pendingStatsRequests = interaction.client.pendingStatsRequests;
    const pendingProgress = interaction.client.pendingProgress;

    processo.send({ type: 'getStats', nick, requestId });

    pendingProgress.set(requestId, (progress) => {
      if (progress.mensagem) interaction.editReply({ content: `⏳ ${progress.mensagem}` }).catch(() => {});
    });

    const result = await new Promise((resolve) => {
      pendingStatsRequests.set(requestId, resolve);
      setTimeout(() => {
        if (pendingStatsRequests.has(requestId)) {
          pendingStatsRequests.delete(requestId);
          pendingProgress.delete(requestId);
          resolve({ found: false, error: '⏱ O servidor não respondeu a tempo.' });
        }
      }, 90000);
    });
    pendingProgress.delete(requestId);

    if (!result.found || !result.categories || Object.keys(result.categories).length === 0) {
      return interaction.editReply({ content: `❌ ${result.error || 'Nada encontrado.'}` });
    }

    const cleaned = processarStats(result.categories);
    const categories = Object.entries(cleaned);

    if (categories.length === 0) {
      return interaction.editReply({ content: '❌ Nenhum minigame encontrado nas stats.' });
    }

    const embedBase = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle(`📊 ${nick}`)
      .setThumbnail(`https://mc-heads.net/avatar/${encodeURIComponent(nick.replace(/\*$/, ''))}/100`)
      .setDescription(`**${categories.length} minigames** disponíveis`)
      .setFooter({ text: 'Coletado in-game' });

    const catOptions = categories.map(([key, cat]) => ({
      label: cat.displayName || key,
      value: key,
      emoji: emojiModo(key),
    }));

    const catSelect = new StringSelectMenuBuilder()
      .setCustomId(SELECT_CATEGORY)
      .setPlaceholder('🎯 Selecione um minigame')
      .addOptions(catOptions);

    const catRow = new ActionRowBuilder().addComponents(catSelect);

    const reply = await interaction.editReply({ embeds: [embedBase], components: [catRow] });

    const collector = reply.createMessageComponentCollector({
      filter: (i) => i.user.id === interaction.user.id,
      time: 180000,
    });

    collector.on('collect', async (ci) => {
      if (ci.customId === SELECT_CATEGORY) {
        const catKey = ci.values[0];
        const cat = cleaned[catKey];
        const subModes = Object.entries(cat.subModes || {});

        const embed = new EmbedBuilder()
          .setColor(0x3498db)
          .setTitle(`${emojiModo(catKey)} ${nick} — ${cat.displayName || catKey}`)
          .setThumbnail(`https://mc-heads.net/avatar/${encodeURIComponent(nick.replace(/\*$/, ''))}/100`);

        if (cat.stats && Object.keys(cat.stats).length > 0) {
          const lines = Object.entries(cat.stats).map(([k, v]) => `**${k}:** ${v}`).join('\n');
          embed.addFields({ name: '📈 Visão Geral', value: lines, inline: false });
        }

        if (subModes.length === 0) {
          embed.setDescription('Nenhum sub-modo disponível.');
          const back = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(BACK_TO_CATEGORIES).setLabel('Voltar').setEmoji('🔙').setStyle(ButtonStyle.Secondary)
          );
          return ci.update({ embeds: [embed], components: [back] });
        }

        const subOptions = subModes.map(([key, sub]) => ({
          label: sub.displayName || key,
          value: `${catKey}:${key}`,
          emoji: emojiModo(key),
        }));

        const subSelect = new StringSelectMenuBuilder()
          .setCustomId(SELECT_SUBMODE)
          .setPlaceholder('📌 Selecione um modo')
          .addOptions(subOptions.slice(0, 25));

        const back = new ButtonBuilder()
          .setCustomId(BACK_TO_CATEGORIES).setLabel('Voltar').setEmoji('🔙').setStyle(ButtonStyle.Secondary);

        await ci.update({
          embeds: [embed],
          components: [new ActionRowBuilder().addComponents(subSelect), new ActionRowBuilder().addComponents(back)],
        });
      } else if (ci.customId === SELECT_SUBMODE) {
        const [catKey, subKey] = ci.values[0].split(':');
        const sub = cleaned[catKey]?.subModes?.[subKey];
        if (!sub) return ci.reply({ content: '❌ Dados não encontrados.', flags: MessageFlags.Ephemeral });

        const embed = new EmbedBuilder()
          .setColor(0xe67e22)
          .setTitle(`${nick} — ${cleaned[catKey].displayName || catKey} » ${sub.displayName || subKey}`)
          .setThumbnail(`https://mc-heads.net/avatar/${encodeURIComponent(nick.replace(/\*$/, ''))}/100`);

        const statEntries = Object.entries(sub.stats || {});
        if (statEntries.length > 0) {
          for (const [label, value] of statEntries) {
            embed.addFields({ name: label, value: String(value), inline: true });
          }
        } else {
          embed.setDescription('Nenhuma estatística disponível.');
        }

        const back = new ButtonBuilder()
          .setCustomId(BACK_TO_CATEGORIES).setLabel('Voltar').setEmoji('🔙').setStyle(ButtonStyle.Secondary);

        await ci.update({ embeds: [embed], components: [new ActionRowBuilder().addComponents(back)] });
      } else if (ci.customId === BACK_TO_CATEGORIES) {
        await ci.update({ embeds: [embedBase], components: [catRow] });
      }
    });

    collector.on('end', async () => {
      try { await interaction.editReply({ components: [] }); } catch (e) {}
    });
  },
};
