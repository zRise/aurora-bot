const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");

const fs = require("fs");
const path = require("path");

const ARQUIVO_TOPBW = path.join(__dirname, "..", "data", "topbw.json");

const MEDALHAS = { 1: "🥇", 2: "🥈", 3: "🥉" };

module.exports = {
  data: new SlashCommandBuilder()
    .setName("topbw")
    .setDescription("Mostra o Top BedWars do Hylex."),

  async execute(interaction) {
    if (!fs.existsSync(ARQUIVO_TOPBW)) {
      return interaction.reply({
        content: "❌ O Top BedWars ainda não foi coletado.",
        flags: MessageFlags.Ephemeral
      });
    }

    try {
      const dados = JSON.parse(fs.readFileSync(ARQUIVO_TOPBW, "utf8"));

      if (!dados.jogadores || dados.jogadores.length === 0) {
        return interaction.reply({
          content: "❌ Nenhum dado disponível.",
          flags: MessageFlags.Ephemeral
        });
      }

      const top10 = dados.jogadores.slice(0, 10);

      let lista = '';
      for (const j of top10) {
        const emoji = MEDALHAS[j.rank] || `**${j.rank}º**`;
        const prestigio = j.prestigio ? ` ${j.prestigio}` : '';
        lista += `${emoji} ${j.nick}${prestigio} — ${j.pontos.toLocaleString("pt-BR")} pts\n`;
      }

      const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle('🛏️ TOP 10 BEDWARS')
        .setDescription(lista || 'Nenhum jogador encontrado.')
        .setFooter({ text: 'Atualizado pelo bot Mineflayer' });

      if (dados.atualizadoEm) {
        embed.setTimestamp(new Date(dados.atualizadoEm));
      }

      await interaction.reply({ embeds: [embed] });

    } catch (err) {
      console.error("Erro Top BW:", err);
      await interaction.reply({
        content: "❌ Erro ao carregar dados.",
        flags: MessageFlags.Ephemeral
      });
    }
  }
};
