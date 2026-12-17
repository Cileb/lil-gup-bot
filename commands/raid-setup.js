const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require("discord.js");
const db = require("../db");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("raid-setup")
        .setDescription("Set the channel (and optional role ping) used by /raid-post")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addChannelOption((o) =>
            o.setName("channel").setDescription("Channel for raid sign-ups").addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addRoleOption((o) =>
            o.setName("role").setDescription("Role to ping when a raid is posted (optional)")),

    async execute(interaction) {
        const channel = interaction.options.getChannel("channel");
        const role = interaction.options.getRole("role");

        db.prepare(`
            INSERT INTO raid_settings (guild_id, channel_id, role_id)
            VALUES (?, ?, ?)
            ON CONFLICT(guild_id) DO UPDATE SET
                channel_id = excluded.channel_id,
                role_id = excluded.role_id
        `).run(interaction.guild.id, channel.id, role ? role.id : null);

        await interaction.reply({
            content: `Raid sign-ups will post in ${channel}${role ? `, pinging ${role}` : ""}. Use \`/raid-post\` to post one.`,
            flags: MessageFlags.Ephemeral,
        });
    },
};
