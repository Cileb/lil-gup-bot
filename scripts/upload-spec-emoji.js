// Run on your own PC after downloading the icons:  node scripts/upload-spec-emoji.js
// Uploads each file in ./icons as an application emoji (usable by the bot in any server).
require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const { REST, Routes } = require("discord.js");

const DIR = path.join(__dirname, "..", "icons");
const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif" };

(async () => {
    const rest = new REST().setToken(process.env.DISCORD_TOKEN);
    const existing = await rest.get(Routes.applicationEmojis(process.env.CLIENT_ID));
    const have = new Set((existing.items || []).map((e) => e.name));

    let added = 0;
    for (const file of fs.readdirSync(DIR)) {
        const ext = path.extname(file).toLowerCase();
        const name = path.basename(file, ext);
        if (!MIME[ext] || !name.startsWith("spec_")) continue;
        if (have.has(name)) { console.log(`skip ${name} (already uploaded)`); continue; }

        const image = `data:${MIME[ext]};base64,${fs.readFileSync(path.join(DIR, file)).toString("base64")}`;
        try {
            await rest.post(Routes.applicationEmojis(process.env.CLIENT_ID), { body: { name, image } });
            console.log(`uploaded ${name}`);
            added++;
        } catch (error) {
            console.error(`failed ${name}: ${error.message}`);
        }
    }
    console.log(`Done. ${added} new emoji uploaded. Restart the bot so it picks them up.`);
})();
