const { SlashCommandBuilder, MessageFlags } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('online')
    .setDescription('Mostra os jogadores online no servidor agora (direto do TAB)'),

  async execute(interaction) {
    const processo = interaction.client.mineflayerProcess;
    if (!processo) {
      return interaction.reply({
        content: '❌ Bot in-game offline. Tente de novo em alguns segundos.',
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply();

    const requestId = `${interaction.user.id}_${Date.now()}`;
    const pendentes = interaction.client.pendingOnlineRequests;

    processo.send({ type: 'getOnline', requestId });

    const resultado = await new Promise((resolve) => {
      pendentes.set(requestId, resolve);
      setTimeout(() => {
        if (pendentes.has(requestId)) {
          pendentes.delete(requestId);
          resolve({ type: 'onlineError', error: '⏱ O servidor não respondeu a tempo.' });
        }
      }, 15000);
    });

    if (resultado.type === 'onlineError') {
      return interaction.editReply({ content: `❌ ${resultado.error || 'Não foi possível buscar os jogadores.'}` });
    }

    const jogadores = resultado.jogadores || [];
    const max = resultado.maxPlayers || 0;
    const total = `🟢 Jogadores online (${jogadores.length}${max ? `/${max}` : ''}):`;

    // Mantém a tag completa de cada player (rank + nick + clã), separada por vírgula
    const nomes = jogadores.map((j) => j.tab);

    const corpoLista = nomes.join(', ');
    const limite = 1900 - total.length - 30;

    let listaFinal = corpoLista;
    if (listaFinal.length > limite) {
      listaFinal = corpoLista.slice(0, limite);
      // corta no último pedaço inteiro antes da vírgula
      const ultimaVirgula = listaFinal.lastIndexOf(',');
      if (ultimaVirgula > 0) listaFinal = listaFinal.slice(0, ultimaVirgula);
      const restante = nomes.length - listaFinal.split(',').length + 1;
      listaFinal += `, ... e mais ${restante} jogador${restante === 1 ? '' : 'es'}`;
    }

    return interaction.editReply({
      content: `${total}\n\`\`\`\n${listaFinal}\n\`\`\`\n**Total:** ${jogadores.length} jogador${jogadores.length === 1 ? '' : 'es'} online`,
    });
  },
};
