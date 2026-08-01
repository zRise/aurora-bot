const os = require('os');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const COR_ONLINE = 0x57f287;
const COR_OFFLINE = 0xed4245;
const COR_NEUTRA = 0x5865f2;

function formatarUptime(ms) {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const partes = [];
  if (d > 0) partes.push(`${d}d`);
  if (h > 0) partes.push(`${h}h`);
  if (m > 0) partes.push(`${m}min`);
  return partes.join(' ') || '<1min';
}

function formatarRam() {
  const total = os.totalmem();
  const livre = os.freemem();
  const usada = total - livre;
  const mb = (bytes) => (bytes / 1024 / 1024).toFixed(0);
  return `${mb(usada)} MB / ${mb(total)} MB`;
}

function medirCpu() {
  const primeira = os.cpus().map((c) => ({
    tempo: c.times.user + c.times.nice + c.times.sys + c.times.idle,
    ocioso: c.times.idle,
  }));

  return new Promise((resolve) => {
    setTimeout(() => {
      const cpus = os.cpus();
      let totalGeral = 0;
      let ociosoGeral = 0;

      for (let i = 0; i < cpus.length; i++) {
        const total = cpus[i].times.user + cpus[i].times.nice + cpus[i].times.sys + cpus[i].times.idle;
        totalGeral += total - primeira[i].tempo;
        ociosoGeral += cpus[i].times.idle - primeira[i].ocioso;
      }

      const uso = totalGeral > 0 ? Math.round((1 - ociosoGeral / totalGeral) * 100) : 0;
      resolve(Math.max(0, Math.min(100, uso)));
    }, 150);
  });
}

function buscarPingMinecraft(client) {
  const processo = client.mineflayerProcess;
  if (!processo) {
    return Promise.resolve({ connected: false, error: 'processo do Mineflayer offline' });
  }

  const requestId = `${client.user.id}_ping_${Date.now()}`;
  const pendentes = client.pendingPingRequests;

  processo.send({ type: 'getPing', requestId });

  return new Promise((resolve) => {
    pendentes.set(requestId, resolve);
    setTimeout(() => {
      if (pendentes.has(requestId)) {
        pendentes.delete(requestId);
        resolve({ connected: false, error: '⏱ O Mineflayer não respondeu a tempo.' });
      }
    }, 10000);
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Verifica a latência do bot, do Minecraft e do sistema.'),

  async execute(interaction) {
    const client = interaction.client;

    const sent = await interaction.reply({ content: '🏓 Calculando ping...', fetchReply: true });
    const latencyBot = sent.createdTimestamp - interaction.createdTimestamp;
    const apiLatency = Math.round(client.ws.ping);

    const [cpu, minecraft] = await Promise.all([
      medirCpu(),
      buscarPingMinecraft(client),
    ]);

    const embed = new EmbedBuilder()
      .setTitle('🏓 Pong!')
      .setColor(COR_NEUTRA)
      .setTimestamp();

    embed.addFields({
      name: '🤖 Discord Bot',
      value: `├ Latência: **${latencyBot}ms**\n└ API Discord: **${apiLatency}ms**`,
      inline: false,
    });

    if (minecraft.connected) {
      embed.setColor(COR_ONLINE);
      embed.addFields({
        name: '⛏️ Minecraft (Hylex)',
        value: `├ Status: 🟢 Conectado\n├ Ping: **${minecraft.ping}ms**\n└ Uptime: ${formatarUptime(minecraft.uptimeMs)}`,
        inline: false,
      });
    } else {
      embed.setColor(COR_OFFLINE);
      embed.addFields({
        name: '⛏️ Minecraft (Hylex)',
        value: `├ Status: 🔴 Desconectado\n└ ${minecraft.error || 'Sem conexão com o servidor.'}`,
        inline: false,
      });
    }

    embed.addFields({
      name: '⚡ Sistema',
      value: `├ CPU: **${cpu}%**\n├ RAM: **${formatarRam()}**\n└ Host: ${os.hostname()}`,
      inline: false,
    });

    await interaction.editReply({ embeds: [embed] });
  },
};
