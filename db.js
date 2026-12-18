const Database = require("better-sqlite3")

const db = new Database("bot.db")


db.exec(`
    CREATE TABLE IF NOT EXISTS scheduled_announcements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        role_id TEXT,
        message TEXT NOT NULL,
        cron_expression TEXT NOT NULL,
        timezone TEXT NOT NULL,
        end_date TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS guild_settings(
    guild_id TEXT PRIMARY KEY,
    welcome_channel_id TEXT
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS reaction_role_messages(
        message_id TEXT PRIMARY KEY,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        category_slug TEXT NOT NULL
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS countdown_messages(
        message_id TEXT PRIMARY KEY,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS raid_settings(
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL,
        role_id TEXT,
        post_day INTEGER NOT NULL DEFAULT 1
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS raid_events(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        message_id TEXT NOT NULL DEFAULT '',
        raid_name TEXT NOT NULL,
        size INTEGER NOT NULL,
        starts_at INTEGER NOT NULL
    )
`);

//earlier versions of this table had UNIQUE(guild_id, starts_at); rebuild without it so several raids can share a time
const raidEventsHasUnique = db.prepare("PRAGMA index_list(raid_events)").all().some((i) => i.unique && i.origin === "u");
if (raidEventsHasUnique) {
    db.exec(`
        BEGIN;
        CREATE TABLE raid_events_new(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            guild_id TEXT NOT NULL,
            channel_id TEXT NOT NULL,
            message_id TEXT NOT NULL DEFAULT '',
            raid_name TEXT NOT NULL,
            size INTEGER NOT NULL,
            starts_at INTEGER NOT NULL
        );
        INSERT INTO raid_events_new (id, guild_id, channel_id, message_id, raid_name, size, starts_at)
            SELECT id, guild_id, channel_id, message_id, raid_name, size, starts_at FROM raid_events;
        DROP TABLE raid_events;
        ALTER TABLE raid_events_new RENAME TO raid_events;
        COMMIT;
    `);
}

//raid posts have an editable description (added after the first release)
const raidEventColumns = db.prepare("PRAGMA table_info(raid_events)").all().map((c) => c.name);
if (!raidEventColumns.includes("description")) {
    db.exec("ALTER TABLE raid_events ADD COLUMN description TEXT");
}

db.exec(`
    CREATE TABLE IF NOT EXISTS raid_signups(
        event_id INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        status TEXT NOT NULL,
        class TEXT,
        spec TEXT,
        role TEXT,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (event_id, user_id)
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS raid_profiles(
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        class TEXT NOT NULL,
        spec TEXT NOT NULL,
        PRIMARY KEY (guild_id, user_id)
    )
`);

module.exports = db;