// Run on your own PC:  node scripts/download-spec-icons.js
// Downloads one icon per spec into ./icons, named after the Discord emoji it will become.
const fs = require("node:fs");
const path = require("node:path");
const { SPEC_ICONS, emojiName } = require("../specIcons");

const OUT = path.join(__dirname, "..", "icons");
const SOURCE = (icon) => `https://wow.zamimg.com/images/wow/icons/large/${icon}.jpg`;

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    let ok = 0;
    const failed = [];

    for (const [key, icon] of Object.entries(SPEC_ICONS)) {
        const [className, specName] = key.split("|");
        const file = path.join(OUT, `${emojiName(className, specName)}.jpg`);
        try {
            const res = await fetch(SOURCE(icon), { headers: { "User-Agent": "Mozilla/5.0" } });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
            ok++;
        } catch (error) {
            failed.push(`${key} (${icon}): ${error.message}`);
        }
    }

    console.log(`Downloaded ${ok}/${Object.keys(SPEC_ICONS).length} icons to ${OUT}`);
    if (failed.length) {
        console.log("Failed:\n  " + failed.join("\n  "));
        console.log("\nFor any that failed, save an image yourself into the icons folder using the emoji name as the file name, e.g. icons/spec_druid_balance.png");
    }
})();
