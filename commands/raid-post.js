const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require("discord.js");
const db = require("../db");
const { postWeeklyRaids } = require("../raid");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("raid-post")
        .setDescription("Post this week's raid sign-ups now")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addBooleanOption((o) =>
            o.setName("repost")
                .setDescription("Delete this week's existing posts and their sign-ups, then post fresh (for testing)")),

    async execute(interaction) {
        const settings = db.prepare("SELECT * FROM raid_settings WHERE guild_id = ?").get(interaction.guild.id);
        if (!settings) {
            await interaction.reply({ content: "Run `/raid-setup` first.", flags: MessageFlags.Ephemeral });
            return;
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const replace = interaction.options.getBoolean("repost") ?? false;
        const posted = await postWeeklyRaids(interaction.client, settings, new Date(), { replace });
        await interaction.editReply(
            posted > 0
                ? `Posted ${posted} raid sign-up message${posted === 1 ? "" : "s"}.`
                : "This week's raid sign-ups are already posted.",
        );
    },
};
