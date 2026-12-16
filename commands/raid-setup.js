const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require("discord.js");
const db = require("../db");
const { scheduleRaidPosting } = require("../raid");

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

module.exports = {
    data: new SlashCommandBuilder()
        .setName("raid-setup")
        .setDescription("Set where and when the weekly raid sign-up posts go up")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addChannelOption((o) =>
            o.setName("channel").setDescription("Channel for raid sign-ups").addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addRoleOption((o) =>
            o.setName("role").setDescription("Role to ping when sign-ups open (optional)"))
        .addIntegerOption((o) =>
            o.setName("post_day")
                .setDescription("Day the sign-ups are posted, at 12:00 PM Eastern (default: Monday)")
                .addChoices(...DAYS.map((name, value) => ({ name, value })))),

    async execute(interaction) {
        const channel = interaction.options.getChannel("channel");
        const role = interaction.options.getRole("role");
        const postDay = interaction.options.getInteger("post_day") ?? 1;

        db.prepare(`
            INSERT INTO raid_settings (guild_id, channel_id, role_id, post_day)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(guild_id) DO UPDATE SET
                channel_id = excluded.channel_id,
                role_id = excluded.role_id,
                post_day = excluded.post_day
        `).run(interaction.guild.id, channel.id, role ? role.id : null, postDay);

        const settings = db.prepare("SELECT * FROM raid_settings WHERE guild_id = ?").get(interaction.guild.id);
        scheduleRaidPosting(interaction.client, settings);

        await interaction.reply({
            content: `Raid sign-ups will post in ${channel} every ${DAYS[postDay]} at 12:00 PM Eastern${role ? `, pinging ${role}` : ""}. Use \`/raid-post\` to post this week's now.`,
            flags: MessageFlags.Ephemeral,
        });
    },
};
