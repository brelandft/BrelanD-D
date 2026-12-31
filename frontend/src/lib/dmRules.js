// Rules text and small calculators for the Kid View "full readout" popups.
// Everything here is a PARAPHRASED summary of the 2024 D&D rules (the campaign
// baseline), written so a DM can run an action without looking anything up.
// Check the book for rare edge cases.

import { mod, fmtMod } from "./gameData";

const ABBR = { strength: "STR", dexterity: "DEX", constitution: "CON", intelligence: "INT", wisdom: "WIS", charisma: "CHA" };
const DAMAGE_TYPES = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];

// ---------- spellcasting numbers ----------

export const CASTING_ABILITY = {
  sorcerer: "cha", bard: "cha", warlock: "cha", paladin: "cha",
  wizard: "int", cleric: "wis", druid: "wis", ranger: "wis", monk: "wis",
};

export function spellNumbers(className, abilities, prof) {
  const key = CASTING_ABILITY[(className || "").toLowerCase()];
  if (!key) return null;
  const m = mod(abilities[key]);
  return { key, label: key.toUpperCase(), mod: m, attack: m + prof, dc: 8 + prof + m };
}

// ---------- weapons ----------

export const MASTERY_TEXT = {
  Cleave: "On a melee hit, you can also attack a second creature within 5 ft of the first (and in reach). That attack does not add your ability modifier to damage. Once per turn.",
  Graze: "If your attack roll misses, the target still takes damage equal to the ability modifier you used for the attack (same damage type).",
  Nick: "When you make the extra attack of the Light property, you can make it as part of your Attack action instead of as a Bonus Action. Once per turn.",
  Push: "On a hit, you can push a Large or smaller target up to 10 ft straight away from you.",
  Sap: "On a hit, the target has Disadvantage on its next attack roll before the start of your next turn.",
  Slow: "On a hit that deals damage, reduce the target's Speed by 10 ft until the start of your next turn. Penalties from multiple hits do not stack.",
  Topple: "On a hit, the target makes a Constitution save (DC 8 + your attack ability modifier + proficiency) or falls Prone.",
  Vex: "On a hit that deals damage, you have Advantage on your next attack roll against that target before the end of your next turn.",
};

// base weapon -> [mastery, range text, versatile two-handed dice]
const WEAPON_TABLE = {
  dagger: ["Nick", "Thrown 20/60 ft"],
  handaxe: ["Vex", "Thrown 20/60 ft"],
  javelin: ["Slow", "Thrown 30/120 ft"],
  "light hammer": ["Nick", "Thrown 20/60 ft"],
  mace: ["Sap"],
  quarterstaff: ["Topple", null, "1d8"],
  sickle: ["Nick"],
  spear: ["Sap", "Thrown 20/60 ft", "1d8"],
  club: ["Slow"],
  greatclub: ["Push"],
  "light crossbow": ["Slow", "80/320 ft"],
  shortbow: ["Vex", "80/320 ft"],
  sling: ["Slow", "30/120 ft"],
  dart: ["Vex", "Thrown 20/60 ft"],
  battleaxe: ["Topple", null, "1d10"],
  flail: ["Sap"],
  glaive: ["Graze"],
  greataxe: ["Cleave"],
  greatsword: ["Graze"],
  halberd: ["Cleave"],
  lance: ["Topple"],
  longsword: ["Sap", null, "1d10"],
  maul: ["Topple"],
  morningstar: ["Sap"],
  pike: ["Push"],
  rapier: ["Vex"],
  scimitar: ["Nick"],
  shortsword: ["Vex"],
  trident: ["Topple", "Thrown 20/60 ft", "1d8"],
  "war pick": ["Sap"],
  warhammer: ["Push", null, "1d10"],
  whip: ["Slow"],
  longbow: ["Slow", "150/600 ft"],
  "hand crossbow": ["Vex", "30/120 ft"],
  "heavy crossbow": ["Push", "100/400 ft"],
};

// Custom/homebrew weapons: look for the real weapon name in their name or description.
export function baseWeaponFor(item) {
  const hay = `${item.name} ${item.description || ""}`.toLowerCase();
  const names = Object.keys(WEAPON_TABLE).sort((a, b) => b.length - a.length);
  const direct = names.find((n) => item.name.toLowerCase().includes(n));
  if (direct) return direct;
  return names.find((n) => hay.includes(n)) || null;
}
export function weaponExtras(base) {
  const row = base ? WEAPON_TABLE[base] : null;
  if (!row) return {};
  return { mastery: row[0], masteryText: MASTERY_TEXT[row[0]], range: row[1] || null, versatileDice: row[2] || null };
}

export const PROPERTY_TEXT = {
  ammunition: "Needs ammunition to make a ranged attack (drawing it is part of the attack). Recover half of spent ammo after a fight.",
  finesse: "Use STRENGTH or DEXTERITY for the attack and damage rolls (same one for both).",
  heavy: "Disadvantage on attacks if the wielder has STR (melee) or DEX (ranged) lower than 13.",
  light: "Good for fighting with two weapons: after an Attack action with a Light weapon, a Bonus Action attack with a different Light weapon (no ability modifier on its damage).",
  loading: "Only one attack per action, bonus action or reaction, no matter how many attacks you have.",
  reach: "Adds 5 ft of reach (10 ft total).",
  thrown: "Can be thrown to make a ranged attack, using the same ability modifier as for melee.",
  "two-handed": "Needs two hands to make the attack.",
  versatile: "Can be used one-handed or two-handed. Two-handed uses the larger damage die.",
  monk: "A Monk weapon (Martial Arts can use it).",
  range: "Ranged attack. Disadvantage beyond normal range, not possible beyond long range.",
};
export function propertyExplain(p) {
  const key = String(p).toLowerCase().replace(/\s*\(.*\)/, "").trim();
  return PROPERTY_TEXT[key] || null;
}

// ---------- spell analysis ----------

export function cantripTier(level) {
  return level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
}
function scaleDice(dice, mult) {
  return dice.replace(/^(\d+)d(\d+)/, (_, n, s) => `${Number(n) * mult}d${s}`);
}

export function analyzeSpell(spell, characterLevel) {
  const text = spell.description || "";
  const atk = /\b(ranged|melee) spell attack/i.exec(text);
  const saves = [...new Set([...text.matchAll(/\b(strength|dexterity|constitution|intelligence|wisdom|charisma) saving throws?/gi)].map((m) => ABBR[m[1].toLowerCase()]))];
  const half = /half as much damage|half damage/i.test(text);
  const damage = [];
  for (const m of text.matchAll(/(\d+d\d+(?:\s*\+\s*\d+)?)\s*([a-z]+)?\s*damage/gi)) {
    const type = m[2] && DAMAGE_TYPES.includes(m[2].toLowerCase()) ? m[2].toLowerCase() : null;
    const dice = m[1].replace(/\s+/g, " ");
    damage.push({ dice, type, scaled: spell.level === 0 && characterLevel >= 5 ? scaleDice(dice, cantripTier(characterLevel)) : null });
  }
  const heal = /regains? (?:a number of )?hit points equal to ([^.]+)\./i.exec(text);
  return {
    attack: atk ? atk[1].toLowerCase() : null,
    saves, halfOnSave: half,
    damage: damage.filter((d, i, a) => a.findIndex((x) => x.dice === d.dice && x.type === d.type) === i).slice(0, 4),
    healing: heal ? heal[1].trim() : null,
  };
}

// ---------- expertise (the sheet has no expertise toggle; it is written in the notes) ----------

export function expertiseSkills(notes, proficientSkills) {
  const lines = String(notes || "").split("\n").filter((l) => /expertise/i.test(l));
  if (!lines.length) return new Set();
  const found = new Set();
  for (const sk of proficientSkills || []) {
    if (lines.some((l) => l.toLowerCase().includes(sk.toLowerCase()))) found.add(sk);
  }
  return found;
}

// ---------- class powers ----------
// kid: the short, friendly text. rules: full paragraphs for the DM.
// rolls(ctx): the exact numbers to roll. passive: always on, no action needed.

const sneakDice = (level) => `${Math.ceil(level / 2)}d6`;

export const CLASS_CARDS = {
  ranger: [
    {
      id: "companion", icon: "🐾", title: "Command your animal friend", when: "Bonus Action", subclass: "Beast Master",
      kid: "Tell your animal companion what to do. It fights next to you!",
      rules: [
        "Beast Master: Primal Companion. The ranger's companion is a Beast of the Land (Sweetie Cat, a white tiger). It acts on the ranger's turn.",
        "With no command, the beast can move and use its Reaction on its own, but the only action it takes is Dodge. As a Bonus Action the ranger can command it to take an action from its stat block or another action (Dash, Disengage, Help...).",
        "If the ranger is Incapacitated, the beast acts on its own and is not limited to Dodge.",
        "Rend: melee attack using the ranger's spell attack bonus. Charge: if the beast moves 20 ft straight toward a target and then hits it with Rend on the same turn, the target takes an extra 1d6 slashing damage and must succeed on a Strength saving throw (against the ranger's spell save DC) or be knocked Prone.",
      ],
      rolls: (c) => [
        { label: "Sweetie: Rend (attack)", value: `d20 ${fmtMod(c.spell.attack)}`, sub: `vs AC. Hit: 1d8 ${fmtMod(2 + c.prof)} slashing` },
        { label: "Sweetie: Charge bonus", value: "+1d6 slashing", sub: `if it moved 20+ ft straight first. Target also rolls a STR save vs DC ${c.spell.dc} or is Prone` },
        { label: "Sweetie's body", value: `AC ${13 + c.prof} · HP ${5 + 5 * c.level}`, sub: "speed 40 ft, climb 40 ft" },
      ],
    },
    {
      id: "archery", icon: "🏹", title: "Archery", passive: true, when: "Always on",
      kid: "Your arrows fly extra true.",
      rules: ["Fighting Style: Archery. +2 to attack rolls made with ranged weapons (already included in the attack numbers on the weapon cards)."],
    },
    {
      id: "deft", icon: "🧭", title: "Deft Explorer", passive: true, when: "Always on",
      kid: "You are an expert at something special.",
      rules: ["Expertise: double the proficiency bonus on one chosen skill (see 'You are great at' for the final number). Also gains two extra languages."],
    },
  ],
  sorcerer: [
    {
      id: "innate", icon: "✨", title: "Innate Sorcery", when: "Bonus Action",
      kid: "Wake up your magic! Your spells get stronger for a little while.",
      rules: [
        "Bonus Action. For 1 minute (ends early if Incapacitated): the sorcerer's spell save DC is +1, and she has Advantage on the attack rolls of Sorcerer spells she casts.",
        "Two uses per Long Rest. She can regain one use by spending 2 Sorcery Points (when she has none left).",
      ],
      rolls: (c) => [
        { label: "Spell save DC while active", value: `${c.spell.dc + 1}`, sub: `normally ${c.spell.dc}` },
        { label: "Spell attacks while active", value: `2d20 keep high ${fmtMod(c.spell.attack)}`, sub: "Advantage" },
      ],
    },
    {
      id: "font", icon: "🔮", title: "Sorcery Points", when: "Bonus Action",
      kid: "Turn your magic stars into magic points, or magic points into stars.",
      rules: [
        "Font of Magic: the sorcerer has Sorcery Points equal to her sorcerer level (they come back on a Long Rest).",
        "Bonus Action: spend a spell slot to gain that many Sorcery Points, OR spend points to create a spell slot: level 1 costs 2, level 2 costs 3, level 3 costs 5 (up to level 5). Created slots vanish on a Long Rest.",
      ],
      rolls: (c) => [{ label: "Sorcery Points", value: `${c.level}`, sub: "total at this level" }],
    },
    {
      id: "seeking", icon: "🎯", title: "Seeking Spell", when: "When you miss", metaOption: true,
      kid: "Missed with a spell? Spend a point to roll again!",
      rules: ["Metamagic (1 Sorcery Point). When she makes an attack roll for a spell and MISSES, she can spend 1 Sorcery Point to reroll the d20 and must use the new roll. Can be used on top of another Metamagic option on the same spell."],
      rolls: (c) => [{ label: "Reroll the miss", value: `d20 ${fmtMod(c.spell.attack)}`, sub: "costs 1 Sorcery Point. Must keep the new roll" }],
    },
    {
      id: "twinned", icon: "👯", title: "Twinned Spell", when: "When you cast", metaOption: true,
      kid: "Hit two targets with one spell!",
      rules: ["Metamagic (1 Sorcery Point). When she casts a spell that can target only one creature (and doesn't have a range of Self), she can spend 1 Sorcery Point to target a second creature in range with the same spell. The spell must be incapable of targeting more than one creature at its current level."],
    },
    {
      id: "draconic", icon: "🐉", title: "Dragon Scales", passive: true, when: "Always on", subclass: "Draconic",
      kid: "Your dragon blood protects you.",
      rules: [
        "Draconic Resilience: +1 Hit Point per sorcerer level, and when not wearing armor her AC is 10 + DEX modifier + CHA modifier.",
        "Draconic Spells: Alter Self, Chromatic Orb, Command and Dragon's Breath are always prepared (they don't count against spells known).",
      ],
    },
  ],
  rogue: [
    {
      id: "sneak", icon: "🗡️", title: "Sneak Attack", when: "Free, once a turn",
      kid: "If a friend is next to the bad guy, or you have advantage, your hit does extra damage.",
      rules: [
        "Once per turn, add extra damage to one attack that HITS, if the weapon has Finesse or is Ranged AND either: (a) the rogue has Advantage on the attack roll, or (b) another enemy of the target is within 5 ft of it and isn't Incapacitated, and the rogue doesn't have Disadvantage.",
        "The extra damage is the same type as the weapon. It can also be used on other creatures' turns (for example on an opportunity attack).",
      ],
      rolls: (c) => [{ label: "Sneak Attack damage", value: `+${sneakDice(c.level)}`, sub: "added to the weapon damage, once per turn" }],
      adds: (c) => `Sneak Attack: +${sneakDice(c.level)} once per turn (see the Sneak Attack rules for conditions)`,
    },
    {
      id: "cunning", icon: "🏃", title: "Cunning Action", when: "Bonus Action",
      kid: "Dash, step away safely, or hide. All as a bonus!",
      rules: ["Bonus Action: take the Dash, Disengage or Hide action."],
    },
    {
      id: "steady", icon: "🎯", title: "Steady Aim", when: "Bonus Action",
      kid: "Hold still and take a careful shot.",
      rules: ["Bonus Action: gain Advantage on your next attack roll this turn. Only if the rogue has not moved this turn, and her Speed is 0 until the end of the turn. A good way to turn on Sneak Attack."],
    },
    {
      id: "fasthands", icon: "🤲", title: "Fast Hands", when: "Bonus Action", subclass: "Thief",
      kid: "Quick fingers! Pick a pocket or open a lock as a bonus.",
      rules: ["Thief: with Cunning Action, the bonus action can also be a Sleight of Hand check, using Thieves' Tools to pick a lock or disarm a trap, or the Utilize action (use an object)."],
    },
    {
      id: "expertise", icon: "⭐", title: "Expertise", passive: true, when: "Always on",
      kid: "You are extra good at two things.",
      rules: ["Double the proficiency bonus on two chosen skills (see 'You are great at' for the final numbers)."],
    },
    {
      id: "secondstory", icon: "🧗", title: "Second-Story Work", passive: true, when: "Always on", subclass: "Thief",
      kid: "You climb like a cat.",
      rules: ["Thief: climbing doesn't cost extra movement (climb speed equals walking speed), and jump distance uses DEX instead of STR."],
    },
  ],
  barbarian: [
    {
      id: "rage", icon: "😡", title: "Rage!", when: "Bonus Action",
      kid: "Hit harder, and monsters hurt you less.",
      rules: [
        "Bonus Action. While raging (not wearing heavy armor): Resistance (half damage) to bludgeoning, piercing and slashing damage; +2 damage on attacks made with Strength; Advantage on Strength checks and Strength saving throws; can't cast spells or keep Concentration.",
        "The rage lasts until the end of the barbarian's next turn, and can be extended each turn by making an attack roll against an enemy, forcing an enemy to make a saving throw, or using a Bonus Action. It ends after 10 minutes total.",
        "Uses: 3 per Long Rest at level 3 (regain one on a Short Rest).",
      ],
      rolls: (c) => [{ label: "Extra damage while raging", value: "+2", sub: "on Strength attacks (add to the weapon damage)" }],
      adds: () => "Rage: +2 damage on Strength attacks while raging",
    },
    {
      id: "reckless", icon: "💥", title: "Reckless Attack", when: "Part of your Attack",
      kid: "Roll two d20s and keep the best. But the bad guys also get an easier time hitting you.",
      rules: ["When making the first attack on the turn, choose to attack recklessly: Advantage on all Strength-based attack rolls this turn, but attack rolls against the barbarian have Advantage until the start of his next turn."],
      rolls: (c) => [{ label: "Strength attacks this turn", value: `2d20 keep high`, sub: "Advantage. Enemies get Advantage against him until his next turn" }],
    },
    {
      id: "frenzy", icon: "🔥", title: "Frenzy", when: "Free, first hit each turn", subclass: "Berserker",
      kid: "Raging AND reckless? Your first hit does even more damage!",
      rules: ["Berserker: if the barbarian uses Reckless Attack while raging, the FIRST target he hits on his turn with a Strength attack takes extra damage: roll a number of d6s equal to his Rage Damage bonus (+2 at this level = 2d6). Same damage type as the weapon."],
      rolls: () => [{ label: "Frenzy extra damage", value: "+2d6", sub: "first hit each turn, only if raging AND reckless" }],
      adds: () => "Frenzy: +2d6 on the first hit each turn (raging + Reckless Attack)",
    },
    {
      id: "danger", icon: "👂", title: "Danger Sense", passive: true, when: "Always on",
      kid: "You feel danger coming.",
      rules: ["Advantage on Dexterity saving throws (unless Incapacitated)."],
    },
    {
      id: "unarmored", icon: "🛡️", title: "Tough Skin", passive: true, when: "Always on",
      kid: "Even with no armor you are hard to hit.",
      rules: ["Unarmored Defense: with no armor, AC = 10 + DEX modifier + CON modifier. A shield still adds its bonus."],
    },
  ],
};

export const EVERYONE_CARDS = [
  {
    id: "dash", icon: "💨", title: "Dash", kid: "Run! You can move double this turn.",
    rules: ["Action. Gain extra movement for the rest of the turn equal to your Speed (after modifiers). Moving through difficult terrain still costs extra."],
  },
  {
    id: "dodge", icon: "🛡️", title: "Dodge", kid: "Bad guys have a harder time hitting you.",
    rules: ["Action. Until the start of your next turn, attack rolls against you have Disadvantage if you can see the attacker, and you have Advantage on Dexterity saving throws. Lost if you are Incapacitated or your Speed is 0."],
  },
  {
    id: "help", icon: "🤝", title: "Help a friend", kid: "Your friend gets a better roll on their next try.",
    rules: ["Action. Either: (a) give an ally Advantage on their next ability check for a task you could help with, or (b) give an ally Advantage on their next attack roll against an enemy within 5 ft of you, before the start of your next turn."],
  },
  {
    id: "hide", icon: "🫣", title: "Hide", kid: "Try to sneak out of sight.",
    rules: [
      "Action. You must be out of sight (Heavily Obscured or behind Three-Quarters or Total Cover). Make a Dexterity (Stealth) check; DC 15.",
      "On a success you have the Invisible condition (to those who can't see you) and the DC you rolled is what others must beat to find you. It ends if you make noise louder than a whisper, make an attack roll, or cast a spell with a Verbal component.",
    ],
  },
];

export const TURN_CARDS = {
  move: {
    title: "Move", icon: "🏃",
    rules: ["On your turn you can move up to your Speed, split before and after your action. Difficult terrain costs 1 extra foot per foot. Standing up from Prone costs half your movement. Leaving a creature's reach can provoke an opportunity attack (unless you Disengage)."],
  },
  action: {
    title: "Action", icon: "⚔️",
    rules: ["One action per turn. Choices: Attack, Cast a Spell (casting time 1 action), Dash, Disengage, Dodge, Help, Hide, Influence, Magic, Ready, Search, Study, Utilize.", "Attack: make one attack (Extra Attack at higher levels adds more)."],
  },
  bonus: {
    title: "Bonus Action", icon: "⚡",
    rules: ["Only available when a feature or spell says it uses a Bonus Action. One per turn. A Bonus Action spell limits other spells that turn: only a cantrip with a casting time of 1 action can be cast alongside it."],
  },
  reaction: {
    title: "Reaction", icon: "✋",
    rules: ["One reaction per round, used on any turn (including other creatures' turns) when its trigger happens. Common: Opportunity Attack (an enemy you can see leaves your reach: make one melee attack), a spell like Shield, or a readied action. It resets at the start of your own turn."],
  },
};
