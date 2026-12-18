const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const { buildRaidModal } = require("../raid");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("raid-post")
        .setDescription("Post a raid sign-up")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

    async execute(interaction) {
        // size, date, time and description are collected in the modal (handled in raid.js)
        await interaction.showModal(buildRaidModal());
    },
};
