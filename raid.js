const cron = require("node-cron");
const db = require("./db");
const { emojiName } = require("./specIcons");
const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    StringSelectMenuBuilder,
    MessageFlags,
} = require("discord.js");

const TIMEZONE = "America/New_York";
const RAID_HOUR = 20;   // 8:30 PM Eastern
const RAID_MINUTE = 30;
const POST_HOUR = 12;   // weekly post goes up at noon Eastern on the chosen day

// The raid nights. weekday: 0 = Sunday ... 6 = Saturday
const RAIDS = [
    { name: "Tuesday 20-Man Raid", weekday: 2, size: 20 },
    { name: "Thursday 10-Man Raid", weekday: 4, size: 10 },
];

const ROLES = {
    tank: { label: "Tanks", emoji: "🛡️" },
    healer: { label: "Healers", emoji: "💚" },
    melee: { label: "Melee DPS", emoji: "⚔️" },
    ranged: { label: "Ranged DPS", emoji: "🏹" },
};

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

// Unix seconds of the next 8:30 PM Eastern on the given weekday (strictly in the future)
function nextRaidStart(weekday, now = new Date()) {
    const t = nyParts(now);
    for (let i = 0; i <= 7; i++) {
        const day = new Date(Date.UTC(t.y, t.m - 1, t.d + i));
        if (day.getUTCDay() !== weekday) continue;
        const utc = nyWallToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), RAID_HOUR, RAID_MINUTE);
        if (utc > now.getTime()) return Math.floor(utc / 1000);
    }
    return null;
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

function slotLine(signup, slot) {
    if (!signup.class) return `\`${slot}\` <@${signup.user_id}>`;
    const emoji = specEmoji.get(emojiName(signup.class, signup.spec)) || (ROLES[signup.role] ? ROLES[signup.role].emoji : "");
    return `\`${slot}\` ${emoji} <@${signup.user_id}> · ${signup.spec}`;
}

function fieldValue(lines) {
    if (lines.length === 0) return "—";
    let text = lines.join("\n");
    if (text.length > 1024) text = text.slice(0, 1020) + "\n…";
    return text;
}

function buildRaidEmbed(event, signups) {
    // slot numbers follow the order people first signed up
    const numbered = signups.map((s, i) => ({ ...s, slot: i + 1 }));
    const available = numbered.filter((s) => s.status === "available");
    const maybe = numbered.filter((s) => s.status === "maybe");
    const unavailable = numbered.filter((s) => s.status === "unavailable");

    const roleCounts = Object.entries(ROLES)
        .map(([role, info]) => `${info.emoji} **${available.filter((s) => s.role === role).length}** ${info.label}`)
        .join("  ·  ");

    const embed = new EmbedBuilder()
        .setColor(0xc9a227)
        .setTitle(`⚔️ ${event.raid_name}`)
        .setDescription("Use the buttons below to sign up. Your last class and spec are remembered, and you can change them each time.");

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
            value: fieldValue(people.map((s) => slotLine(s, s.slot))),
            inline: true,
        });
    }

    if (maybe.length > 0) {
        fields.push({ name: `❔ Maybe (${maybe.length})`, value: fieldValue(maybe.map((s) => slotLine(s, s.slot))), inline: false });
    }
    if (unavailable.length > 0) {
        fields.push({ name: `❌ Unavailable (${unavailable.length})`, value: fieldValue(unavailable.map((s) => slotLine(s, s.slot))), inline: false });
    }

    embed.addFields(fields);
    return embed;
}

function buildButtons(eventId) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`raid:btn:${eventId}:available`).setLabel("Available").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`raid:btn:${eventId}:maybe`).setLabel("Maybe").setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`raid:btn:${eventId}:unavailable`).setLabel("Unavailable").setStyle(ButtonStyle.Danger),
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
            embeds: [buildRaidEmbed(event, getSignups(eventId))],
        });
    } catch (error) {
        console.error(`Failed to refresh raid roster (event ${eventId}):`, error);
    }
}

// ---------- posting ----------

// Posts this week's raid messages. Returns how many were posted (skips ones that already exist).
async function postWeeklyRaids(client, settings, now = new Date(), { replace = false } = {}) {
    const channel = await client.channels.fetch(settings.channel_id);
    let posted = 0;

    for (const raid of RAIDS) {
        const startsAt = nextRaidStart(raid.weekday, now);
        const existing = db
            .prepare("SELECT id FROM raid_events WHERE guild_id = ? AND starts_at = ?")
            .get(settings.guild_id, startsAt);
        if (existing && !replace) continue;

        if (existing) {
            // testing: remove the old post and its sign-ups, then post fresh
            const old = getEvent(existing.id);
            if (old && old.message_id) {
                await channel.messages.delete(old.message_id).catch(() => {});
            }
            db.prepare("DELETE FROM raid_signups WHERE event_id = ?").run(existing.id);
            db.prepare("DELETE FROM raid_events WHERE id = ?").run(existing.id);
        }

        const result = db
            .prepare("INSERT INTO raid_events (guild_id, channel_id, message_id, raid_name, size, starts_at) VALUES (?, ?, '', ?, ?, ?)")
            .run(settings.guild_id, settings.channel_id, raid.name, raid.size, startsAt);
        const eventId = Number(result.lastInsertRowid);

        try {
            const event = getEvent(eventId);
            const message = await channel.send({
                content: settings.role_id ? `<@&${settings.role_id}> Raid sign-ups are open!` : undefined,
                embeds: [buildRaidEmbed(event, [])],
                components: [buildButtons(eventId)],
            });
            db.prepare("UPDATE raid_events SET message_id = ? WHERE id = ?").run(message.id, eventId);
            posted++;
        } catch (error) {
            db.prepare("DELETE FROM raid_events WHERE id = ?").run(eventId);
            throw error;
        }
    }
    return posted;
}

// ---------- weekly scheduling ----------

const raidJobs = new Map(); // guild_id -> cron job

function scheduleRaidPosting(client, settings) {
    const old = raidJobs.get(settings.guild_id);
    if (old) old.stop();

    const job = cron.schedule(
        `0 ${POST_HOUR} * * ${settings.post_day}`,
        async () => {
            try {
                await postWeeklyRaids(client, settings);
            } catch (error) {
                console.error(`Weekly raid post failed (guild ${settings.guild_id}):`, error);
            }
        },
        { timezone: TIMEZONE },
    );
    raidJobs.set(settings.guild_id, job);
}

function startRaidScheduler(client) {
    const rows = db.prepare("SELECT * FROM raid_settings").all();
    for (const row of rows) scheduleRaidPosting(client, row);
    console.log(`Raid posting scheduled for ${rows.length} server(s).`);
    loadSpecEmoji(client).catch((error) => console.error("Could not load spec emoji (using role icons instead):", error.message));
}

// ---------- interactions ----------

function confirmRow(eventId, status) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`raid:confirm:${eventId}:${status}`).setLabel("Confirm").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`raid:change:${eventId}:${status}`).setLabel("Change class/spec").setStyle(ButtonStyle.Secondary),
    );
}

function editRow(eventId, status) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`raid:change:${eventId}:${status}`).setLabel("Edit class/spec").setStyle(ButtonStyle.Secondary),
    );
}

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

// Returns true if the interaction belonged to the raid feature.
async function handleRaidInteraction(interaction) {
    const id = interaction.customId;
    if (!id || !id.startsWith("raid:")) return false;

    try {
        const [, kind, eventIdRaw, status, className] = id.split(":");
        const eventId = Number(eventIdRaw);
        const event = getEvent(eventId);
        const ephemeral = MessageFlags.Ephemeral;

        if (!event || !STATUS_LABELS[status]) {
            const payload = { content: "This raid post is no longer active.", components: [] };
            if (interaction.isButton()) await interaction.reply({ ...payload, flags: ephemeral });
            else await interaction.update(payload);
            return true;
        }

        if (kind === "btn" && interaction.isButton()) {
            if (status === "unavailable") {
                saveSignup(eventId, interaction.user.id, "unavailable", null, null, null);
                await interaction.reply({
                    content: `Got it, you're marked **Unavailable** for the ${event.raid_name}.`,
                    flags: ephemeral,
                });
                await refreshRoster(interaction.client, eventId);
                return true;
            }
            const profile = getProfile(event.guild_id, interaction.user.id);
            if (profile) {
                await interaction.reply({
                    content: `Sign up as **${STATUS_LABELS[status]}** for the ${event.raid_name} as **${profile.spec} ${profile.class}**?`,
                    components: [confirmRow(eventId, status)],
                    flags: ephemeral,
                });
                return true;
            }
            await interaction.reply({
                content: `Signing up as **${STATUS_LABELS[status]}** for the ${event.raid_name}. What are you bringing?`,
                components: [classSelect(eventId, status)],
                flags: ephemeral,
            });
            return true;
        }

        if (kind === "change" && interaction.isButton()) {
            await interaction.update({
                content: `Signing up as **${STATUS_LABELS[status]}** for the ${event.raid_name}. What are you bringing?`,
                components: [classSelect(eventId, status)],
            });
            return true;
        }

        if (kind === "confirm" && interaction.isButton()) {
            const profile = getProfile(event.guild_id, interaction.user.id);
            if (!profile || status === "unavailable") {
                await interaction.update({
                    content: "Choose your class and spec:",
                    components: [classSelect(eventId, status === "unavailable" ? "available" : status)],
                });
                return true;
            }
            saveSignup(eventId, interaction.user.id, status, profile.class, profile.spec, profile.role);
            await interaction.update({
                content: `✅ You're **${STATUS_LABELS[status]}** for the ${event.raid_name} as **${profile.spec} ${profile.class}** (${ROLES[profile.role].label.replace(/s$/, "")}).`,
                components: [editRow(eventId, status)],
            });
            await refreshRoster(interaction.client, eventId);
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
            saveSignup(eventId, interaction.user.id, status, className, specInfo.spec, specInfo.role);
            saveProfile(event.guild_id, interaction.user.id, className, specInfo.spec);
            await interaction.update({
                content: `✅ You're **${STATUS_LABELS[status]}** for the ${event.raid_name} as **${specInfo.spec} ${className}** (${ROLES[specInfo.role].label.replace(/s$/, "")}).`,
                components: [editRow(eventId, status)],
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
    RAIDS,
    CLASSES,
    ROLES,
    nextRaidStart,
    buildRaidEmbed,
    postWeeklyRaids,
    scheduleRaidPosting,
    startRaidScheduler,
    handleRaidInteraction,
    loadSpecEmoji,
};
