const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

// Comandos de administração que NÃO aparecem no help
const COMANDOS_OCULTOS = new Set(['allrole', 'role']);

function descricaoComandos(client) {
  const linhas = [];

  // Comandos que compartilham a mesma implementação (aliases) são agrupados
  const executados = new Set();
  for (const cmd of client.commands.values()) {
    const nome = cmd.data.name;
    if (COMANDOS_OCULTOS.has(nome)) continue;
    if (executados.has(cmd.execute)) continue;
    executados.add(cmd.execute);

    const aliases = [];
    for (const outro of client.commands.values()) {
      if (outro !== cmd && outro.execute === cmd.execute) {
        aliases.push(`/${outro.data.name}`);
      }
    }

    const opts = (cmd.data.options || [])
      .map((o) => `<${o.name}>`)
      .join(' ');

    const nomeFinal = aliases.length
      ? `/${nome} (${aliases.join(', ')})`
      : `/${nome}`;

    linhas.push({
      name: `\`${nomeFinal}${opts ? ` ${opts}` : ''}\``,
      value: cmd.data.description || '—',
      inline: false,
    });
  }

  return linhas;
}

async function executarHelp(interaction) {
  const embed = new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle('📜 Comandos do Aurora')
    .setDescription('Comandos disponíveis do bot. Use-os direto no chat do Discord.')
    .addFields(descricaoComandos(interaction.client))
    .setFooter({ text: 'Clã ODY • Aurora Stats' });

  await interaction.reply({ embeds: [embed] });
}

function montarComando(nome, descricao) {
  return {
    data: new SlashCommandBuilder().setName(nome).setDescription(descricao),
    execute: executarHelp,
  };
}

// /help, /ajuda e /comandos respondem o mesmo help
module.exports = [
  montarComando('help', 'Mostra a lista de comandos do bot'),
  montarComando('ajuda', 'Mostra a lista de comandos do bot'),
  montarComando('comandos', 'Mostra a lista de comandos do bot'),
];
