const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clan')
    .setDescription('Gerencia e consulta informações de clãs no Hylex')
    .addSubcommand((sub) =>
      sub.setName('ver').setDescription('Mostra informações de um clã')
        .addStringOption((opt) =>
          opt.setName('clan').setDescription('Tag ou nome do clã').setRequired(true)
        )
    ),

  async execute(interaction) {
    if (interaction.options.getSubcommand() === 'ver') {
      return verClan(interaction);
    }
  },
};

async function verClan(interaction) {
  const clan = interaction.options.getString('clan');
  const processo = interaction.client.mineflayerProcess;

  if (!processo) {
    return interaction.reply({
      content: '❌ O bot Mineflayer não está online no momento.',
      flags: MessageFlags.Ephemeral,
    });
  }

  await interaction.deferReply();

  const requestId = `${interaction.user.id}_${Date.now()}`;
  processo.send({ type: 'sendCommand', comando: `/clan ver ${clan}`, requestId });

  const result = await new Promise((resolve) => {
    interaction.client.pendingCommandRequests.set(requestId, resolve);
    setTimeout(() => {
      if (interaction.client.pendingCommandRequests.has(requestId)) {
        interaction.client.pendingCommandRequests.delete(requestId);
        resolve({ lines: [], error: '⏱ O servidor não respondeu a tempo.' });
      }
    }, 15000);
  });

  if (!result.lines || result.lines.length === 0) {
    return interaction.editReply({
      content: `❌ ${result.error || 'Clã não encontrado.'}`,
    });
  }

  const lines = result.lines;

  // Tenta extrair tag e nome do clã
  let tag = clan.toUpperCase();
  let nome = '';

  // Procura por linhas com informação estruturada
  const info = {};
  const membros = [];

  for (const line of lines) {
    // Tenta pattern "Label: Valor"
    const kv = line.match(/^(.+?):\s+(.+)$/);
    if (kv) {
      const key = kv[1].trim();
      const val = kv[2].trim();
      info[key] = val;
      continue;
    }

    // Tenta pattern com prefixo [Clan] ou similar
    const bracket = line.match(/^\[(.+?)\]\s+(.+)$/);
    if (bracket) {
      const content = bracket[2].trim();
      const kv2 = content.match(/^(.+?):\s+(.+)$/);
      if (kv2) {
        info[kv2[1].trim()] = kv2[2].trim();
        continue;
      }
      // Se não for key:value, mas tiver info útil
      if (!info._desc) info._desc = [];
      info._desc.push(content);
      continue;
    }

    // Linhas que parecem membros (ícones, prefixes, etc)
    if (/^[✪✦✧⭐👑☯]/i.test(line) || /^\s*[-•·]/.test(line) || /^\s{2,}\S/.test(line)) {
      membros.push(line.replace(/§[0-9a-fk-or]/gi, '').trim());
      continue;
    }
  }

  const embed = new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle(`🏆 ${tag}`)
    .setDescription(info._desc ? info._desc.join('\n') : null)
    .setFooter({ text: 'Coletado in-game' });

  // Mapeia chaves comuns para exibição padronizada
  const fieldMap = {
    'Fundador': { emoji: '👑', label: 'Fundador' },
    'Líder': { emoji: '👑', label: 'Líder' },
    'Membros': { emoji: '👥', label: 'Membros' },
    'Tag': { emoji: '🏷️', label: 'Tag' },
    'Nome': { emoji: '📛', label: 'Nome' },
    'Criado em': { emoji: '📅', label: 'Criado em' },
    'Pontos': { emoji: '⭐', label: 'Pontos' },
    'Kills': { emoji: '💀', label: 'Kills' },
    'Mortes': { emoji: '☠️', label: 'Mortes' },
    'Vitórias': { emoji: '🏅', label: 'Vitórias' },
    'Derrotas': { emoji: '📉', label: 'Derrotas' },
    'Wins': { emoji: '🏅', label: 'Wins' },
    'Losses': { emoji: '📉', label: 'Losses' },
  };

  // Adiciona campos na ordem de prioridade
  const prioridade = ['Fundador', 'Líder', 'Membros', 'Tag', 'Nome', 'Criado em', 'Pontos', 'Kills', 'Mortes', 'Vitórias', 'Derrotas', 'Wins', 'Losses'];

  for (const nomeCampo of prioridade) {
    const val = info[nomeCampo] || info[nomeCampo.toLowerCase()];
    if (val) {
      const cfg = fieldMap[nomeCampo] || { emoji: '📌', label: nomeCampo };
      embed.addFields({ name: `${cfg.emoji} ${cfg.label}`, value: String(val), inline: true });
    }
  }

  // Adiciona campos extras não mapeados
  for (const [key, val] of Object.entries(info)) {
    if (!prioridade.some(p => key === p || key === p.toLowerCase()) && key !== '_desc') {
      embed.addFields({ name: `📌 ${key}`, value: String(val), inline: true });
    }
  }

  // Se não conseguiu parsear nada, mostra as linhas cruas
  if (Object.keys(info).length === 0) {
    embed.setDescription(lines.map(l => `\`${l}\``).join('\n'));
  }

  // Membros
  if (membros.length > 0) {
    embed.addFields({
      name: `👥 Membros (${membros.length})`,
      value: `\`\`\`\n${membros.slice(0, 20).join('\n')}\n\`\`\``,
      inline: false,
    });
  }

  await interaction.editReply({ embeds: [embed] });
}
