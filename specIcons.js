// Maps "Class|Spec" to the in-game icon file name (as used by WoW's icon CDNs).
// The Discord emoji name is derived from the class and spec, e.g. spec_druid_feral_tank.
const SPEC_ICONS = {
    "Druid|Balance": "spell_nature_starfall",
    "Druid|Feral (Tank)": "ability_racial_bearform",
    "Druid|Feral (DPS)": "ability_druid_catform",
    "Druid|Restoration": "spell_nature_healingtouch",

    "Hunter|Beast Mastery": "ability_hunter_beasttaming",
    "Hunter|Marksmanship": "ability_marksmanship",
    "Hunter|Survival": "ability_hunter_swiftstrike",

    "Mage|Arcane": "spell_holy_magicalsentry",
    "Mage|Fire": "spell_fire_firebolt02",
    "Mage|Frost": "spell_frost_frostbolt02",

    "Paladin|Holy": "spell_holy_holybolt",
    "Paladin|Protection": "spell_holy_devotionaura",
    "Paladin|Retribution": "spell_holy_auraoflight",

    "Priest|Discipline": "spell_holy_wordfortitude",
    "Priest|Holy": "spell_holy_guardianspirit",
    "Priest|Shadow": "spell_shadow_shadowwordpain",

    "Rogue|Assassination": "ability_rogue_eviscerate",
    "Rogue|Combat": "ability_backstab",
    "Rogue|Subtlety": "ability_stealth",

    "Shaman|Elemental": "spell_nature_lightning",
    "Shaman|Enhancement": "spell_nature_lightningshield",
    "Shaman|Restoration": "spell_nature_magicimmunity",

    "Warlock|Affliction": "spell_shadow_deathcoil",
    "Warlock|Demonology": "spell_shadow_metamorphosis",
    "Warlock|Destruction": "spell_shadow_rainoffire",

    "Warrior|Arms": "ability_rogue_eviscerate",
    "Warrior|Fury": "ability_warrior_innerrage",
    "Warrior|Protection": "ability_warrior_defensivestance",
};

function emojiName(className, specName) {
    return ("spec_" + `${className}_${specName}`.toLowerCase().replace(/[^a-z0-9]+/g, "_")).replace(/_+$/, "");
}

module.exports = { SPEC_ICONS, emojiName };
