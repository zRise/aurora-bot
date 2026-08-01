const {
    SlashCommandBuilder,
    MessageFlags
} = require("discord.js");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("allrole")
        .setDescription("Adiciona um cargo para todos os membros do servidor.")
        .addRoleOption(option =>
            option
                .setName("cargo")
                .setDescription("Cargo que será dado para todos")
                .setRequired(true)
        ),

    async execute(interaction) {

        const role = interaction.options.getRole("cargo");

        await interaction.reply({
            content: `⏳ Colocando o cargo **${role.name}** em todos os membros...`,
            flags: MessageFlags.Ephemeral
        });


        let sucesso = 0;
        let falhas = 0;


        try {

            // Busca os membros do servidor
            const membros = await interaction.guild.members.fetch({
                force: true
            });


            for (const membro of membros.values()) {

                try {

                    // Ignora bots
                    if (membro.user.bot) continue;


                    // Ignora quem já tem o cargo
                    if (membro.roles.cache.has(role.id)) {
                        continue;
                    }


                    await membro.roles.add(role);

                    sucesso++;

                    // Pequeno intervalo para evitar rate limit
                    await new Promise(resolve => setTimeout(resolve, 300));


                } catch (err) {

                    console.log(
                        `Erro no membro ${membro.user.tag}:`,
                        err.message
                    );

                    falhas++;
                }
            }


            await interaction.editReply({
                content:
`✅ Finalizado!

🏷️ Cargo: **${role.name}**

👥 Membros adicionados: **${sucesso}**
❌ Falhas: **${falhas}**`
            });


        } catch (err) {

            console.error("Erro no allrole:", err);

            await interaction.editReply({
                content:
                "❌ Não consegui buscar os membros do servidor."
            });
        }
    }
};