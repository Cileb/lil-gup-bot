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
        starts_at INTEGER NOT NULL,
        UNIQUE(guild_id, starts_at)
    )
`);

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