const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require("discord.js");
const db = require("../db");
const { postRaid, parseRaidStart, SIZES, DEFAULT_TIME } = require("../raid");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("raid-post")
        .setDescription("Post a raid sign-up")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addStringOption((o) =>
            o.setName("date").setDescription("Raid date, e.g. 12/22 or 12/22/2026").setRequired(true))
        .addIntegerOption((o) =>
            o.setName("size")
                .setDescription("Raid size")
                .setRequired(true)
                .addChoices(...SIZES.map((n) => ({ name: `${n} man`, value: n }))))
        .addStringOption((o) =>
            o.setName("time").setDescription(`Start time in Eastern, e.g. 8:30 PM (default ${DEFAULT_TIME})`)),

    async execute(interaction) {
        const parsed = parseRaidStart(
            interaction.options.getString("date"),
            interaction.options.getString("time") || DEFAULT_TIME,
        );
        if (parsed.error) {
            await interaction.reply({ content: parsed.error, flags: MessageFlags.Ephemeral });
            return;
        }

        // post in the channel chosen with /raid-setup, or right here if none was set
        const settings = db.prepare("SELECT * FROM raid_settings WHERE guild_id = ?").get(interaction.guild.id);

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await postRaid(interaction.client, {
            guildId: interaction.guild.id,
            channelId: settings ? settings.channel_id : interaction.channel.id,
            roleId: settings ? settings.role_id : null,
            startsAt: parsed.startsAt,
            size: interaction.options.getInteger("size"),
        });
        await interaction.editReply("Raid sign-up posted.");
    },
};
