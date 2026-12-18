const { SlashCommandBuilder, PermissionFlagsBits, AttachmentBuilder, MessageFlags } = require("discord.js");
const db = require("../db");
const { buildExport } = require("../raid");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("raid-export")
        .setDescription("Export raid sign-ups as a JSON file")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addStringOption((o) =>
            o.setName("which")
                .setDescription("Which raids to include (default: upcoming)")
                .addChoices(
                    { name: "Upcoming raids", value: "upcoming" },
                    { name: "All raids", value: "all" },
                )),

    async execute(interaction) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        // look up display names so the data is readable outside Discord
        const userIds = db
            .prepare("SELECT DISTINCT s.user_id FROM raid_signups s JOIN raid_events e ON e.id = s.event_id WHERE e.guild_id = ?")
            .all(interaction.guild.id)
            .map((r) => r.user_id);

        const names = new Map();
        if (userIds.length > 0) {
            try {
                const members = await interaction.guild.members.fetch({ user: userIds });
                members.forEach((m) => names.set(m.id, { displayName: m.displayName, username: m.user.username }));
            } catch (error) {
                console.error("Could not fetch member names for export:", error);
            }
        }

        const upcomingOnly = (interaction.options.getString("which") ?? "upcoming") === "upcoming";
        const data = buildExport(interaction.guild.id, { upcomingOnly, names });

        const stamp = new Date().toISOString().slice(0, 10);
        const file = new AttachmentBuilder(Buffer.from(JSON.stringify(data, null, 2), "utf8"), {
            name: `raid-signups-${stamp}.json`,
        });

        await interaction.editReply({
            content: `Exported ${data.raids.length} raid${data.raids.length === 1 ? "" : "s"}.`,
            files: [file],
        });
    },
};
