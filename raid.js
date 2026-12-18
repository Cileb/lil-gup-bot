const db = require("./db");
const { emojiName } = require("./specIcons");
const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ModalBuilder,
    LabelBuilder,
    TextInputBuilder,
    TextInputStyle,
    MessageFlags,
} = require("discord.js");

const TIMEZONE = "America/New_York";
const DEFAULT_TIME = "8:30 PM";
const SIZES = [10, 20, 40];
const DEFAULT_DESCRIPTION = "Use the buttons below to sign up. Your last class and spec are remembered, and you can change them each time.";

const ROLES = {
    tank: { label: "Tanks", emoji: "🛡️" },
    healer: { label: "Healers", emoji: "💚" },
    melee: { label: "Melee DPS", emoji: "⚔️" },
    ranged: { label: "Ranged DPS", emoji: "🏹" },
};

// the server's own role icons (:tank:, :healer:, :dps:); melee and ranged both use :dps:
const ROLE_EMOJI_NAMES = { tank: "tank", healer: "healer", melee: "dps", ranged: "dps" };

function roleIcon(client, guildId, role) {
    const name = ROLE_EMOJI_NAMES[role];
    const guild = client && client.guilds && client.guilds.cache.get(guildId);
    const found = guild && guild.emojis.cache.find((e) => e.name.toLowerCase() === name);
    return found ? found.toString() : ROLES[role].emoji;
}

// WoW Forever classes -> specs -> role
const CLASSES = {
    Druid: [
        { spec: "Balance", role: "ranged" },
        { spec: "Feral (Tank)", role: "tank" },
        { spec: "Feral (DPS)", role: "melee" },
        { spec: "Restoration", role: "healer" },
    ],
    Hunter: [
        { spec: "Beast Mastery", role: "ranged" },
        { spec: "Marksmanship", role: "ranged" },
        { spec: "Survival", role: "ranged" },
    ],
    Mage: [
        { spec: "Arcane", role: "ranged" },
        { spec: "Fire", role: "ranged" },
        { spec: "Frost", role: "ranged" },
    ],
    Paladin: [
        { spec: "Holy", role: "healer" },
        { spec: "Protection", role: "tank" },
        { spec: "Retribution", role: "melee" },
    ],
    Priest: [
        { spec: "Discipline", role: "healer" },
        { spec: "Holy", role: "healer" },
        { spec: "Shadow", role: "ranged" },
    ],
    Rogue: [
        { spec: "Assassination", role: "melee" },
        { spec: "Combat", role: "melee" },
        { spec: "Subtlety", role: "melee" },
    ],
    Shaman: [
        { spec: "Elemental", role: "ranged" },
        { spec: "Enhancement", role: "melee" },
        { spec: "Restoration", role: "healer" },
    ],
    Warlock: [
        { spec: "Affliction", role: "ranged" },
        { spec: "Demonology", role: "ranged" },
        { spec: "Destruction", role: "ranged" },
    ],
    Warrior: [
        { spec: "Arms", role: "melee" },
        { spec: "Fury", role: "melee" },
        { spec: "Protection", role: "tank" },
    ],
};

const STATUS_LABELS = { available: "Available", maybe: "Maybe", unavailable: "Unavailable" };

// ---------- time helpers (Eastern time, daylight-saving safe) ----------

function nyParts(date) {
    const fmt = new Intl.DateTimeFormat("en-US", {
        timeZone: TIMEZONE, year: "numeric", month: "numeric", day: "numeric",
        hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23",
    });
    const p = {};
    for (const part of fmt.formatToParts(date)) p[part.type] = part.value;
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}

function tzOffsetMs(date) {
    const p = nyParts(date);
    return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(date.getTime() / 1000) * 1000;
}

function nyWallToUtc(y, m, d, h, mi) {
    const guess = Date.UTC(y, m - 1, d, h, mi);
    let utc = guess - tzOffsetMs(new Date(guess));
    utc = guess - tzOffsetMs(new Date(utc));
    return utc;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function weekdayName(unixSeconds) {
    return new Intl.DateTimeFormat("en-US", { timeZone: TIMEZONE, weekday: "long" }).format(new Date(unixSeconds * 1000));
}

// "12/22", "12/22/2026" or "2026-12-22" -> {y, m, d}. A date without a year means the next time it occurs.
function parseRaidDate(text, now = new Date()) {
    const str = text.trim();
    let m, y, mo, d;
    if ((m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) {
        y = +m[1]; mo = +m[2]; d = +m[3];
    } else if ((m = str.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/))) {
        mo = +m[1]; d = +m[2];
        if (m[3]) y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    } else {
        return null;
    }

    const valid = (yy) => {
        const t = new Date(Date.UTC(yy, mo - 1, d));
        return t.getUTCFullYear() === yy && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
    };

    if (y === undefined) {
        const today = nyParts(now);
        y = today.y;
        const earlierThisYear = mo < today.m || (mo === today.m && d < today.d);
        if (earlierThisYear) y++;
    }
    return valid(y) ? { y, m: mo, d } : null;
}

// "8:30 PM", "8:30pm", "8pm" or 24-hour "20:30" -> {h, mi}
function parseRaidTime(text) {
    const str = text.trim().toLowerCase().replace(/\s+/g, "");
    const m = str.match(/^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?$/);
    if (!m) return null;
    let h = +m[1];
    const mi = m[2] ? +m[2] : 0;
    if (mi > 59) return null;
    if (m[3]) {
        if (h < 1 || h > 12) return null;
        const pm = m[3].startsWith("p");
        h = (h % 12) + (pm ? 12 : 0);
    } else if (!(h >= 13 && h <= 23) && h !== 0) {
        return null; // 8:30 alone is ambiguous
    }
    return { h, mi };
}

// Returns {startsAt} (unix seconds) or {error}. Times are Eastern.
function parseRaidStart(dateText, timeText, now = new Date()) {
    const date = parseRaidDate(dateText, now);
    if (!date) return { error: "I couldn't read that date. Try `12/22`, `12/22/2026` or `2026-12-22`." };
    const time = parseRaidTime(timeText || DEFAULT_TIME);
    if (!time) return { error: "I couldn't read that time. Try `8:30 PM` or `20:30` (Eastern time)." };
    const utc = nyWallToUtc(date.y, date.m, date.d, time.h, time.mi);
    if (utc <= now.getTime()) return { error: "That date and time is already in the past." };
    return { startsAt: Math.floor(utc / 1000) };
}

// ---------- roster embed ----------

function lookupSpec(className, specName) {
    const cls = CLASSES[className];
    if (!cls) return null;
    return cls.find((s) => s.spec === specName) || null;
}

// spec emoji name -> "<:name:id>", filled from the bot's application emoji at startup
const specEmoji = new Map();

async function loadSpecEmoji(client) {
    const emojis = await client.application.emojis.fetch();
    specEmoji.clear();
    emojis.forEach((e) => {
        if (e.name && e.name.startsWith("spec_")) specEmoji.set(e.name, e.toString());
    });
    console.log(`Loaded ${specEmoji.size} spec emoji.`);
}

function slotLine(signup, slot, iconFor) {
    if (!signup.class) return `\`${slot}\` <@${signup.user_id}>`;
    const emoji = specEmoji.get(emojiName(signup.class, signup.spec)) || iconFor(signup.role);
    return `\`${slot}\` ${emoji} <@${signup.user_id}>`;
}

function fieldValue(lines) {
    if (lines.length === 0) return "—";
    let text = lines.join("\n");
    if (text.length > 1024) text = text.slice(0, 1020) + "\n…";
    return text;
}

function buildRaidEmbed(event, signups, client) {
    const iconFor = (role) => roleIcon(client, event.guild_id, role);
    // slot numbers follow the order people first signed up
    const numbered = signups.map((s, i) => ({ ...s, slot: i + 1 }));
    const available = numbered.filter((s) => s.status === "available");
    const maybe = numbered.filter((s) => s.status === "maybe");
    const unavailable = numbered.filter((s) => s.status === "unavailable");

    const roleCounts = Object.entries(ROLES)
        .map(([role, info]) => `${iconFor(role)} **${available.filter((s) => s.role === role).length}** ${info.label}`)
        .join("  ·  ");

    const embed = new EmbedBuilder()
        .setColor(0xc9a227)
        .setTitle(event.raid_name)
        .setDescription(event.description || DEFAULT_DESCRIPTION);

    const fields = [
        { name: "📅 Date", value: `<t:${event.starts_at}:D>`, inline: true },
        { name: "🕗 Time", value: `<t:${event.starts_at}:t>`, inline: true },
        { name: "⏳ Starts", value: `<t:${event.starts_at}:R>`, inline: true },
        {
            name: `Signed up: ${available.length}/${event.size}${available.length > event.size ? ` (${available.length - event.size} over)` : ""}`,
            value: roleCounts,
            inline: false,
        },
    ];

    // one column per class, three across, like Raid-Helper
    for (const className of Object.keys(CLASSES)) {
        const people = available.filter((s) => s.class === className);
        if (people.length === 0) continue;
        fields.push({
            name: `${className} (${people.length})`,
            value: fieldValue(people.map((s) => slotLine(s, s.slot, iconFor))),
            inline: true,
        });
    }

    if (maybe.length > 0) {
        fields.push({ name: `❔ Maybe (${maybe.length})`, value: fieldValue(maybe.map((s) => slotLine(s, s.slot, iconFor))), inline: false });
    }
    if (unavailable.length > 0) {
        fields.push({ name: `❌ Unavailable (${unavailable.length})`, value: fieldValue(unavailable.map((s) => slotLine(s, s.slot, iconFor))), inline: false });
    }

    embed.addFields(fields);
    return embed;
}

function buildButtons(eventId) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`raid:btn:${eventId}:available`).setLabel("Available").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`raid:btn:${eventId}:maybe`).setLabel("Maybe").setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`raid:btn:${eventId}:unavailable`).setLabel("Unavailable").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`raid:btn:${eventId}:edit`).setLabel("Edit class/spec").setStyle(ButtonStyle.Secondary),
    );
}

// ---------- database helpers ----------

function getEvent(eventId) {
    return db.prepare("SELECT * FROM raid_events WHERE id = ?").get(eventId);
}

function getSignups(eventId) {
    return db.prepare("SELECT * FROM raid_signups WHERE event_id = ? ORDER BY rowid").all(eventId);
}

function saveSignup(eventId, userId, status, className, specName, role) {
    db.prepare(`
        INSERT INTO raid_signups (event_id, user_id, status, class, spec, role)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(event_id, user_id) DO UPDATE SET
            status = excluded.status,
            class = excluded.class,
            spec = excluded.spec,
            role = excluded.role,
            updated_at = datetime('now')
    `).run(eventId, userId, status, className, specName, role);
}

function getProfile(guildId, userId) {
    const row = db.prepare("SELECT class, spec FROM raid_profiles WHERE guild_id = ? AND user_id = ?").get(guildId, userId);
    if (!row) return null;
    const info = lookupSpec(row.class, row.spec);
    return info ? { class: row.class, spec: row.spec, role: info.role } : null;
}

function saveProfile(guildId, userId, className, specName) {
    db.prepare(`
        INSERT INTO raid_profiles (guild_id, user_id, class, spec) VALUES (?, ?, ?, ?)
        ON CONFLICT(guild_id, user_id) DO UPDATE SET class = excluded.class, spec = excluded.spec
    `).run(guildId, userId, className, specName);
}

async function refreshRoster(client, eventId) {
    const event = getEvent(eventId);
    if (!event || !event.message_id) return;
    try {
        const channel = await client.channels.fetch(event.channel_id);
        await channel.messages.edit(event.message_id, {
            embeds: [buildRaidEmbed(event, getSignups(eventId), client)],
        });
    } catch (error) {
        console.error(`Failed to refresh raid roster (event ${eventId}):`, error);
    }
}

// ---------- posting ----------

// Posts one raid sign-up message. Returns { eventId, message }.
async function postRaid(client, { guildId, channelId, roleId, startsAt, size, description = null }) {
    const channel = await client.channels.fetch(channelId);
    const raidName = `${weekdayName(startsAt)} ${size}-Man Raid`;

    const result = db
        .prepare("INSERT INTO raid_events (guild_id, channel_id, message_id, raid_name, size, starts_at, description) VALUES (?, ?, '', ?, ?, ?, ?)")
        .run(guildId, channelId, raidName, size, startsAt, description);
    const eventId = Number(result.lastInsertRowid);

    try {
        const event = getEvent(eventId);
        const message = await channel.send({
            content: roleId ? `<@&${roleId}> Raid sign-ups are open!` : undefined,
            embeds: [buildRaidEmbed(event, [], client)],
            components: [buildButtons(eventId)],
        });
        db.prepare("UPDATE raid_events SET message_id = ? WHERE id = ?").run(message.id, eventId);
        return { eventId, message };
    } catch (error) {
        db.prepare("DELETE FROM raid_events WHERE id = ?").run(eventId);
        throw error;
    }
}

// ---------- export ----------

// Plain-data snapshot of raids and their sign-ups, for use outside Discord (e.g. a website).
// names: Map of userId -> { displayName, username } (optional)
function buildExport(guildId, { upcomingOnly = true, names = new Map(), now = new Date() } = {}) {
    const cutoff = Math.floor(now.getTime() / 1000) - 12 * 3600; // keep a raid listed for a while after it starts
    const events = upcomingOnly
        ? db.prepare("SELECT * FROM raid_events WHERE guild_id = ? AND starts_at >= ? ORDER BY starts_at, id").all(guildId, cutoff)
        : db.prepare("SELECT * FROM raid_events WHERE guild_id = ? ORDER BY starts_at, id").all(guildId);

    const raids = events.map((event) => {
        const signups = getSignups(event.id).map((s, i) => {
            const who = names.get(s.user_id) || {};
            return {
                slot: i + 1,
                userId: s.user_id,
                displayName: who.displayName ?? null,
                username: who.username ?? null,
                status: s.status,
                class: s.class,
                spec: s.spec,
                role: s.role,
            };
        });
        const available = signups.filter((s) => s.status === "available");
        const count = (role) => available.filter((s) => s.role === role).length;
        return {
            id: event.id,
            name: event.raid_name,
            size: event.size,
            description: event.description ?? null,
            startsAt: new Date(event.starts_at * 1000).toISOString(),
            startsAtUnix: event.starts_at,
            channelId: event.channel_id,
            messageId: event.message_id || null,
            counts: {
                available: available.length,
                maybe: signups.filter((s) => s.status === "maybe").length,
                unavailable: signups.filter((s) => s.status === "unavailable").length,
                tank: count("tank"),
                healer: count("healer"),
                melee: count("melee"),
                ranged: count("ranged"),
            },
            signups,
        };
    });

    return { exportedAt: now.toISOString(), guildId, raids };
}

// Called once when the bot is ready.
function initRaid(client) {
    loadSpecEmoji(client).catch((error) =>
        console.error("Could not load spec emoji (using role icons instead):", error.message));
}

// ---------- interactions ----------

function classSelect(eventId, status) {
    return new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId(`raid:class:${eventId}:${status}`)
            .setPlaceholder("Choose your class")
            .addOptions(Object.keys(CLASSES).map((name) => ({ label: name, value: name }))),
    );
}

function specSelect(eventId, status, className) {
    return new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId(`raid:spec:${eventId}:${status}:${className}`)
            .setPlaceholder(`Choose your ${className} spec`)
            .addOptions(CLASSES[className].map((s) => ({ label: s.spec, value: s.spec, description: ROLES[s.role].label }))),
    );
}

// ---------- /raid-post modal ----------

function buildRaidModal() {
    const sizeSelect = new StringSelectMenuBuilder()
        .setCustomId("raidSize")
        .setMinValues(1)
        .setMaxValues(1)
        .setRequired(true)
        .addOptions(
            ...SIZES.map((n) => new StringSelectMenuOptionBuilder().setLabel(`${n} man`).setValue(String(n)).setDefault(n === 20)),
        );

    const dateInput = new TextInputBuilder()
        .setCustomId("raidDate")
        .setStyle(TextInputStyle.Short)
        .setPlaceholder("Ex: 12/22 or 12/22/2026")
        .setRequired(true);

    const timeInput = new TextInputBuilder()
        .setCustomId("raidTime")
        .setStyle(TextInputStyle.Short)
        .setValue(DEFAULT_TIME)
        .setRequired(true);

    const descriptionInput = new TextInputBuilder()
        .setCustomId("raidDescription")
        .setStyle(TextInputStyle.Paragraph)
        .setValue(DEFAULT_DESCRIPTION)
        .setMaxLength(1000)
        .setRequired(false);

    return new ModalBuilder()
        .setCustomId("raid:modal")
        .setTitle("New Raid Sign-up")
        .addLabelComponents(
            new LabelBuilder().setLabel("Raid size").setStringSelectMenuComponent(sizeSelect),
            new LabelBuilder().setLabel("Date").setTextInputComponent(dateInput),
            new LabelBuilder().setLabel("Time").setDescription("Eastern time, e.g. 8:30 PM or 20:30").setTextInputComponent(timeInput),
            new LabelBuilder().setLabel("Description").setTextInputComponent(descriptionInput),
        );
}

async function handleRaidModalSubmit(interaction) {
    const ephemeral = MessageFlags.Ephemeral;
    const size = Number(interaction.fields.getStringSelectValues("raidSize")[0]);
    const dateText = interaction.fields.getTextInputValue("raidDate");
    const timeText = interaction.fields.getTextInputValue("raidTime");
    const description = interaction.fields.getTextInputValue("raidDescription").trim() || DEFAULT_DESCRIPTION;

    const parsed = SIZES.includes(size) ? parseRaidStart(dateText, timeText) : { error: "Pick a raid size." };
    if (parsed.error) {
        // echo the description back so it doesn't have to be retyped
        await interaction.reply({
            content: `${parsed.error}\nRun \`/raid-post\` again. Your description, in case you want to copy it:\n>>> ${description.slice(0, 1500)}`,
            flags: ephemeral,
        });
        return;
    }

    // post in the channel chosen with /raid-setup, or right here if none was set
    const settings = db.prepare("SELECT * FROM raid_settings WHERE guild_id = ?").get(interaction.guild.id);
    await interaction.deferReply({ flags: ephemeral });
    await postRaid(interaction.client, {
        guildId: interaction.guild.id,
        channelId: settings ? settings.channel_id : interaction.channelId,
        roleId: settings ? settings.role_id : null,
        startsAt: parsed.startsAt,
        size,
        description,
    });
    await interaction.editReply("Raid sign-up posted.");
}

// Returns true if the interaction belonged to the raid feature.
async function handleRaidInteraction(interaction) {
    const id = interaction.customId;
    if (!id || !id.startsWith("raid:")) return false;

    if (interaction.isModalSubmit()) {
        try {
            await handleRaidModalSubmit(interaction);
        } catch (error) {
            console.error("Raid modal error:", error);
            const payload = { content: "Couldn't post the raid sign-up. Check the bot's permissions in that channel.", flags: MessageFlags.Ephemeral };
            if (interaction.replied || interaction.deferred) await interaction.editReply(payload.content).catch(() => {});
            else await interaction.reply(payload).catch(() => {});
        }
        return true;
    }

    try {
        const [, kind, eventIdRaw, status, className] = id.split(":");
        const eventId = Number(eventIdRaw);
        const event = getEvent(eventId);
        const ephemeral = MessageFlags.Ephemeral;

        if (!event || !(STATUS_LABELS[status] || status === "edit")) {
            const payload = { content: "This raid post is no longer active.", components: [] };
            if (interaction.isButton()) await interaction.reply({ ...payload, flags: ephemeral });
            else await interaction.update(payload);
            return true;
        }

        // updates the public roster message in place, with no reply to the person who clicked
        const updateRoster = (client) =>
            interaction.update({ embeds: [buildRaidEmbed(event, getSignups(eventId), client)] });

        if (kind === "btn" && interaction.isButton()) {
            if (status === "unavailable") {
                saveSignup(eventId, interaction.user.id, "unavailable", null, null, null);
                await updateRoster(interaction.client);
                return true;
            }

            if (status === "edit") {
                await interaction.reply({
                    content: "Choose your class:",
                    components: [classSelect(eventId, "edit")],
                    flags: ephemeral,
                });
                return true;
            }

            // Available / Maybe
            const profile = getProfile(event.guild_id, interaction.user.id);
            if (profile) {
                saveSignup(eventId, interaction.user.id, status, profile.class, profile.spec, profile.role);
                await updateRoster(interaction.client);
                return true;
            }
            // first time: we need their class and spec
            await interaction.reply({
                content: `Signing up as **${STATUS_LABELS[status]}** for the ${event.raid_name}. What are you bringing?`,
                components: [classSelect(eventId, status)],
                flags: ephemeral,
            });
            return true;
        }

        if (kind === "class" && interaction.isStringSelectMenu()) {
            const chosen = interaction.values[0];
            if (!CLASSES[chosen] || status === "unavailable") return true;
            await interaction.update({
                content: `**${chosen}**: which spec?`,
                components: [specSelect(eventId, status, chosen)],
            });
            return true;
        }

        if (kind === "spec" && interaction.isStringSelectMenu()) {
            const specInfo = lookupSpec(className, interaction.values[0]);
            if (!specInfo || status === "unavailable") return true;
            saveProfile(event.guild_id, interaction.user.id, className, specInfo.spec);

            const label = `**${specInfo.spec} ${className}**`;
            if (status === "edit") {
                // keep their current answer, just change class/spec
                const existing = db
                    .prepare("SELECT status FROM raid_signups WHERE event_id = ? AND user_id = ?")
                    .get(eventId, interaction.user.id);
                if (existing && (existing.status === "available" || existing.status === "maybe")) {
                    saveSignup(eventId, interaction.user.id, existing.status, className, specInfo.spec, specInfo.role);
                    await interaction.update({ content: `✅ Updated to ${label}.`, components: [] });
                    await refreshRoster(interaction.client, eventId);
                } else {
                    await interaction.update({
                        content: `✅ Saved ${label}. Click Available or Maybe to sign up.`,
                        components: [],
                    });
                }
                return true;
            }

            saveSignup(eventId, interaction.user.id, status, className, specInfo.spec, specInfo.role);
            await interaction.update({
                content: `✅ You're **${STATUS_LABELS[status]}** for the ${event.raid_name} as ${label}.`,
                components: [],
            });
            await refreshRoster(interaction.client, eventId);
            return true;
        }
    } catch (error) {
        console.error("Raid interaction error:", error);
        try {
            const payload = { content: "Something went wrong with that sign-up. Please try again.", flags: MessageFlags.Ephemeral };
            if (interaction.replied || interaction.deferred) await interaction.followUp(payload);
            else await interaction.reply(payload);
        } catch (_) { /* nothing more we can do */ }
    }
    return true;
}

module.exports = {
    CLASSES,
    ROLES,
    SIZES,
    DEFAULT_TIME,
    DEFAULT_DESCRIPTION,
    parseRaidStart,
    buildRaidEmbed,
    postRaid,
    buildRaidModal,
    buildExport,
    initRaid,
    handleRaidInteraction,
    loadSpecEmoji,
};
