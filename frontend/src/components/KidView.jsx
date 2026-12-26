import React, { useRef, useState } from "react";
import { Camera, Volume2 } from "lucide-react";
import { T, fontDisplay, fontBody, fontMono, SKILLS, mod, fmtMod, profBonusForLevel } from "../lib/gameData";
import { classImageFor, COLOR_HEX } from "../lib/sprites";
import { portraitUrl, uploadCharacterPortrait } from "../lib/api";

// A big-text, low-clutter view of one character for a young or new player.
// Read-only on purpose: HP and gear are changed on the normal sheet (or by
// the DM), so little fingers can't wreck anything.

function speak(text) {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.85;
    window.speechSynthesis.speak(u);
  } catch { /* speech is a nice-to-have */ }
}

// Shrinks a photo to a small JPEG so uploads are quick on any device.
function resizeToJpeg(file, maxSize = 600) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read that picture."))), "image/jpeg", 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that picture.")); };
    img.src = url;
  });
}

// What each class can do that a beginner should know about. Written in plain
// words; `when` is shown as a small tag so kids learn which slot it uses.
const CLASS_CARDS = {
  ranger: [
    { icon: "🐾", title: "Command your animal friend", when: "Bonus Action", text: "Tell your animal companion what to do. It fights next to you!" },
  ],
  sorcerer: [
    { icon: "✨", title: "Innate Sorcery", when: "Bonus Action", text: "Wake up your magic! Your spells get stronger for a little while." },
  ],
  rogue: [
    { icon: "🗡️", title: "Sneak Attack", when: "Free, once a turn", text: "If a friend is next to the bad guy, or you have advantage, your hit does extra damage." },
    { icon: "🏃", title: "Cunning Action", when: "Bonus Action", text: "Dash, step away safely, or hide. All as a bonus!" },
  ],
  barbarian: [
    { icon: "😡", title: "Rage!", when: "Bonus Action", text: "Hit harder, and monsters hurt you less." },
    { icon: "💥", title: "Reckless Attack", when: "Part of your Attack", text: "Roll two d20s and keep the best. But the bad guys also get an easier time hitting you." },
  ],
};

const EVERYONE_CARDS = [
  { icon: "💨", title: "Dash", text: "Run! You can move double this turn." },
  { icon: "🛡️", title: "Dodge", text: "Bad guys have a harder time hitting you." },
  { icon: "🤝", title: "Help a friend", text: "Your friend gets a better roll on their next try." },
  { icon: "🫣", title: "Hide", text: "Try to sneak out of sight." },
];

function weaponInfo(row, item, abilities, prof) {
  const props = (item.properties || []).map((p) => String(p).toLowerCase());
  const subtype = String(item.subtype || "").toLowerCase();
  const ranged = subtype.includes("ranged") || props.some((p) => p.startsWith("ammunition"));
  const finesse = props.some((p) => p.startsWith("finesse"));
  const strMod = mod(abilities.str), dexMod = mod(abilities.dex);
  const useMod = ranged ? dexMod : finesse ? Math.max(strMod, dexMod) : strMod;
  return {
    name: item.name,
    ranged,
    toHit: useMod + prof,
    dice: item.damage ? item.damage.dice : null,
    dmgBonus: useMod,
    dmgType: item.damage ? item.damage.type : "",
  };
}

function Tile({ icon, label, value, sub, color, onSpeak }) {
  return (
    <button onClick={onSpeak} className="rounded-2xl p-4 text-center flex-1 min-w-[150px]" style={{ background: T.panel2, border: `3px solid ${color}`, cursor: "pointer" }}>
      <div style={{ fontSize: "40px", lineHeight: 1 }}>{icon}</div>
      <div style={{ ...fontBody, color: T.parchmentDim, fontSize: "18px", marginTop: 4 }}>{label}</div>
      <div style={{ ...fontMono, color: T.parchment, fontSize: "56px", lineHeight: 1.1, fontWeight: 700 }}>{value}</div>
      {sub && <div style={{ ...fontBody, color: T.parchmentDim, fontSize: "18px" }}>{sub}</div>}
    </button>
  );
}

function ActionCard({ icon, title, when, text, accent }) {
  return (
    <div className="rounded-2xl p-4 flex gap-4 items-start" style={{ background: T.panel2, border: `2px solid ${T.line}` }}>
      <div style={{ fontSize: "48px", lineHeight: 1 }}>{icon}</div>
      <div className="flex-1">
        <div className="flex items-center gap-3 flex-wrap">
          <span style={{ ...fontDisplay, color: T.parchment, fontSize: "30px", fontWeight: 700 }}>{title}</span>
          {when && (
            <span className="rounded-full px-3 py-0.5" style={{ ...fontBody, fontSize: "15px", background: accent, color: "#fff" }}>{when}</span>
          )}
        </div>
        <p style={{ ...fontBody, color: T.parchment, fontSize: "22px", lineHeight: 1.35 }}>{text}</p>
      </div>
      <button onClick={() => speak(`${title}. ${text}`)} title="Read it to me" className="p-2 rounded-full" style={{ background: T.void, border: `1px solid ${T.line}` }}>
        <Volume2 size={26} color={T.gold} />
      </button>
    </div>
  );
}

function SectionTitle({ children }) {
  return <h2 style={{ ...fontDisplay, color: T.gold, fontSize: "36px", fontWeight: 700 }} className="mt-8 mb-3">{children}</h2>;
}

export default function KidView({ character, referenceData }) {
  const fileRef = useRef(null);
  const [portraitFailed, setPortraitFailed] = useState(false);
  const [portraitSrc, setPortraitSrc] = useState(() => portraitUrl(character.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Reset the picture when switching characters.
  const [lastId, setLastId] = useState(character.id);
  if (lastId !== character.id) {
    setLastId(character.id);
    setPortraitSrc(portraitUrl(character.id));
    setPortraitFailed(false);
    setError(null);
  }

  const color = COLOR_HEX[character.sprite_color] || T.gold;
  const className = (character.class_name || "").toLowerCase();
  const prof = profBonusForLevel(character.level);
  const hp = character.hp;
  const speedSquares = Math.floor((character.speed || 30) / 5);
  const items = referenceData.items || [];
  const spells = referenceData.spells || [];
  const inventory = character.character_inventory || [];

  const weapons = ["main_hand", "off_hand"]
    .map((slot) => inventory.find((r) => r.slot === slot))
    .filter(Boolean)
    .map((row) => ({ row, item: items.find((i) => i.id === row.item_id) }))
    .filter((x) => x.item && x.item.item_type === "weapon")
    .map(({ row, item }) => weaponInfo(row, item, character.abilities, prof));

  const bestMod = Math.max(mod(character.abilities.str), mod(character.abilities.dex));
  const known = (character.spells_known || [])
    .map((ks) => spells.find((s) => s.id === ks.spell_id))
    .filter(Boolean);
  const cantrips = known.filter((s) => s.level === 0);
  const leveled = known.filter((s) => s.level > 0).sort((a, b) => a.level - b.level);
  const slots = (character.spell_slots || []).filter((s) => s.total > 0);
  const castMod = className === "sorcerer" ? mod(character.abilities.cha) : mod(character.abilities.wis);
  const spellHit = castMod + prof;

  const skills = SKILLS.filter(([name]) => (character.skill_proficiencies || []).includes(name))
    .map(([name, ab]) => ({ name, bonus: mod(character.abilities[ab]) + prof }));

  async function handleFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await resizeToJpeg(file);
      const url = await uploadCharacterPortrait(character.id, blob);
      setPortraitSrc(url);
      setPortraitFailed(false);
    } catch (err) {
      setError(err.message || "The picture did not upload. Ask a grown-up.");
    } finally {
      setBusy(false);
    }
  }

  const classCards = CLASS_CARDS[className] || [];
  // "Elven Lineage: Wood Elf" + "Elf" -> "Wood Elf" (don't say "Elf" twice).
  const sub = (character.subrace_name || "").replace("Elven Lineage: ", "");
  const raceLabel = sub && character.race_name && sub.toLowerCase().includes(character.race_name.toLowerCase())
    ? sub : [sub, character.race_name].filter(Boolean).join(" ");
  const attackText = weapons.length === 0
    ? `Roll a d20 and add ${fmtMod(bestMod + prof)}. Beat their Armor Class and you hit! Then roll your weapon's damage dice.`
    : null;

  return (
    <div className="p-4 sm:p-8 max-w-3xl mx-auto" style={{ ...fontBody }}>
      {/* Hero */}
      <div className="flex items-center gap-6 flex-wrap">
        <div className="relative">
          <div className="rounded-3xl overflow-hidden flex items-center justify-center" style={{ width: 220, height: 220, background: T.panel2, border: `6px solid ${color}` }}>
            {!portraitFailed ? (
              <img src={portraitSrc} alt={character.name} onError={() => setPortraitFailed(true)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <img src={classImageFor(character.class_name)} alt="" style={{ width: "80%", height: "80%", objectFit: "contain" }} />
            )}
          </div>
          <button onClick={() => fileRef.current && fileRef.current.click()} disabled={busy}
            className="absolute -bottom-3 -right-3 rounded-full flex items-center gap-2 px-4 py-2"
            style={{ background: color, color: "#fff", fontSize: "18px", border: `3px solid ${T.void}` }}>
            <Camera size={22} /> {busy ? "Sending…" : portraitFailed ? "Add my picture" : "New picture"}
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
        </div>
        <div>
          <div style={{ ...fontDisplay, color: T.parchment, fontSize: "64px", fontWeight: 700, lineHeight: 1 }}>{character.name}</div>
          <div style={{ color: T.parchmentDim, fontSize: "26px", marginTop: 8 }}>
            {raceLabel} {character.class_name} · Level {character.level}
          </div>
        </div>
      </div>
      {error && <p style={{ color: "#e6a08f", fontSize: "20px" }} className="mt-3">{error}</p>}

      {/* Big numbers */}
      <div className="flex gap-3 flex-wrap mt-8">
        <Tile icon="❤️" label="Hit Points" value={`${hp.current}`} sub={`out of ${hp.max}`} color={T.blood}
          onSpeak={() => speak(`You have ${hp.current} hit points out of ${hp.max}. When it gets to zero, you fall down. Tell the Dungeon Master if you get hurt.`)} />
        <Tile icon="🛡️" label="Armor Class" value={character.ac} sub="the number to beat" color={T.moss}
          onSpeak={() => speak(`Your armor class is ${character.ac}. A monster has to roll ${character.ac} or higher to hit you.`)} />
        <Tile icon="👟" label="Speed" value={speedSquares} sub="squares per turn" color={T.gold}
          onSpeak={() => speak(`You can move ${speedSquares} squares on your turn.`)} />
      </div>
      {hp.temp > 0 && <p style={{ color: T.gold, fontSize: "22px" }} className="mt-2">Plus {hp.temp} extra magic hit points!</p>}

      <div className="rounded-2xl p-4 mt-4" style={{ background: T.panel, border: `2px dashed ${T.moss}` }}>
        <p style={{ color: T.parchment, fontSize: "24px", lineHeight: 1.4 }}>
          🛡️ <b>What is Armor Class?</b> When a monster attacks you, it rolls a d20. If it rolls <b style={{ color: T.gold }}>{character.ac} or higher</b>, it hits you. Less than {character.ac}? It misses!
        </p>
      </div>

      {/* Turn */}
      <SectionTitle>On your turn</SectionTitle>
      <div className="flex flex-col gap-3">
        <ActionCard icon="🏃" title="Move" text={`Walk up to ${speedSquares} squares. You can move before or after your action.`} accent={T.gold} />
        <ActionCard icon="⚔️" title="Action" text="Pick ONE thing: attack, cast a spell, or any card below." accent={T.blood} />
        <ActionCard icon="⚡" title="Bonus Action" text="Only if one of your powers says so. It's an extra little thing!" accent={T.mossDim} />
        <ActionCard icon="✋" title="Reaction" text="Once per round, when something happens on someone else's turn." accent="#4a6d8b" />
      </div>

      {/* Attack */}
      <SectionTitle>Attack!</SectionTitle>
      <div className="flex flex-col gap-3">
        {weapons.map((w) => (
          <ActionCard key={w.name} icon={w.ranged ? "🏹" : "⚔️"} title={w.name} when="Action"
            text={`Roll a d20 and add ${fmtMod(w.toHit)}. If you beat their Armor Class, you hit! Then roll ${w.dice || "your weapon's dice"}${w.dmgBonus ? ` and add ${fmtMod(w.dmgBonus)}` : ""} for damage.`}
            accent={T.blood} />
        ))}
        {attackText && <ActionCard icon="⚔️" title="Attack with your weapon" when="Action" text={attackText} accent={T.blood} />}
      </div>

      {/* Class powers */}
      {classCards.length > 0 && (
        <>
          <SectionTitle>Your special powers</SectionTitle>
          <div className="flex flex-col gap-3">
            {classCards.map((c) => <ActionCard key={c.title} {...c} accent={T.mossDim} />)}
          </div>
        </>
      )}

      {/* Spells */}
      {known.length > 0 && (
        <>
          <SectionTitle>Your magic</SectionTitle>
          <p style={{ color: T.parchmentDim, fontSize: "22px" }} className="mb-3">
            Spell attacks: roll a d20 and add <b style={{ color: T.gold }}>{fmtMod(spellHit)}</b>.
          </p>
          {slots.length > 0 && (
            <div className="flex gap-6 flex-wrap mb-3">
              {slots.map((s) => (
                <div key={s.level}>
                  <div style={{ color: T.parchmentDim, fontSize: "18px" }}>Level {s.level} spell power</div>
                  <div style={{ fontSize: "34px", letterSpacing: 4 }}>
                    {Array.from({ length: s.total }).map((_, i) => (
                      <span key={i} style={{ opacity: i < s.total - (s.used || 0) ? 1 : 0.2 }}>⭐</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-3">
            {cantrips.map((s) => <SpellCard key={s.id} spell={s} tag="Use as much as you like!" />)}
            {leveled.map((s) => <SpellCard key={s.id} spell={s} tag={`Uses a level ${s.level} star`} />)}
          </div>
        </>
      )}

      {/* Everyone */}
      <SectionTitle>Anyone can do these</SectionTitle>
      <div className="flex flex-col gap-3">
        {EVERYONE_CARDS.map((c) => <ActionCard key={c.title} {...c} when="Action" accent={T.gold} />)}
      </div>

      {/* Skills */}
      {skills.length > 0 && (
        <>
          <SectionTitle>You are great at</SectionTitle>
          <p style={{ color: T.parchmentDim, fontSize: "22px" }} className="mb-3">When the DM asks for one of these, roll a d20 and add the number.</p>
          <div className="flex gap-3 flex-wrap">
            {skills.map((s) => (
              <div key={s.name} className="rounded-2xl px-4 py-3" style={{ background: T.panel2, border: `2px solid ${color}` }}>
                <span style={{ color: T.parchment, fontSize: "24px" }}>{s.name}</span>{" "}
                <span style={{ ...fontMono, color: T.gold, fontSize: "28px", fontWeight: 700 }}>{fmtMod(s.bonus)}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="rounded-2xl p-4 mt-8" style={{ background: T.panel, border: `2px solid ${T.line}` }}>
        <p style={{ color: T.parchment, fontSize: "22px", lineHeight: 1.4 }}>
          🎲 <b>The d20 rule:</b> Roll a d20 (the 20-sided die) and add your number. Bigger is better. A 20 on the die is a great roll, and a 1 is a goof!
        </p>
      </div>
    </div>
  );
}

function SpellCard({ spell, tag }) {
  const desc = (spell.description || "").replace(/\s+/g, " ").trim();
  const short = desc.length > 140 ? `${desc.slice(0, 137).trimEnd()}…` : desc;
  return <ActionCard icon={spell.level === 0 ? "🔮" : "🌟"} title={spell.name} when={tag} text={short || "A spell. Ask the DM what it does!"} accent="#7a5b8b" />;
}
