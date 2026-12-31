import React, { useRef, useState } from "react";
import { Camera, Volume2 } from "lucide-react";
import { T, fontDisplay, fontBody, fontMono, SKILLS, mod, fmtMod, profBonusForLevel } from "../lib/gameData";
import { classImageFor, COLOR_HEX } from "../lib/sprites";
import { portraitUrl, uploadCharacterPortrait } from "../lib/api";
import {
  spellNumbers, analyzeSpell, cantripTier, baseWeaponFor, weaponExtras, propertyExplain,
  expertiseSkills, CLASS_CARDS, EVERYONE_CARDS, TURN_CARDS,
} from "../lib/dmRules";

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

function weaponInfo(row, item, abilities, prof, hasArchery) {
  const props = (item.properties || []).map((p) => String(p).toLowerCase());
  const subtype = String(item.subtype || "").toLowerCase();
  const ranged = subtype.includes("ranged") || props.some((p) => p.startsWith("ammunition"));
  const finesse = props.some((p) => p.startsWith("finesse"));
  const strMod = mod(abilities.str), dexMod = mod(abilities.dex);
  const useMod = ranged ? dexMod : finesse ? Math.max(strMod, dexMod) : strMod;
  const abilityLabel = useMod === dexMod && (ranged || (finesse && dexMod >= strMod)) ? "DEX" : "STR";
  const archery = ranged && hasArchery ? 2 : 0;
  const base = baseWeaponFor(item);
  return {
    name: item.name,
    item,
    ranged,
    abilityLabel,
    archery,
    toHit: useMod + prof + archery,
    dice: item.damage ? item.damage.dice : null,
    dmgBonus: useMod,
    dmgType: item.damage ? item.damage.type : "",
    ...weaponExtras(base),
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

function ActionCard({ icon, title, when, text, accent, onOpen }) {
  const clickable = !!onOpen;
  return (
    <div
      className="rounded-2xl p-4 flex gap-4 items-start"
      style={{ background: T.panel2, border: `2px solid ${T.line}`, cursor: clickable ? "pointer" : "default" }}
      onClick={onOpen}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={clickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } } : undefined}
    >
      <div style={{ fontSize: "48px", lineHeight: 1 }}>{icon}</div>
      <div className="flex-1">
        <div className="flex items-center gap-3 flex-wrap">
          <span style={{ ...fontDisplay, color: T.parchment, fontSize: "30px", fontWeight: 700 }}>{title}</span>
          {when && (
            <span className="rounded-full px-3 py-0.5" style={{ ...fontBody, fontSize: "15px", background: accent, color: "#fff" }}>{when}</span>
          )}
        </div>
        <p style={{ ...fontBody, color: T.parchment, fontSize: "22px", lineHeight: 1.35 }}>{text}</p>
        {clickable && <p style={{ ...fontBody, color: T.gold, fontSize: "15px", marginTop: 4 }}>Tap for the full readout ›</p>}
      </div>
      <button onClick={(e) => { e.stopPropagation(); speak(`${title}. ${text}`); }} title="Read it to me" className="p-2 rounded-full" style={{ background: T.void, border: `1px solid ${T.line}` }}>
        <Volume2 size={26} color={T.gold} />
      </button>
    </div>
  );
}

// ---------- full readout popup (for the DM) ----------

function RollTile({ label, value, sub }) {
  return (
    <div className="rounded-xl p-3" style={{ background: T.void, border: `2px solid ${T.gold}`, minWidth: 150, flex: "1 1 150px" }}>
      <div style={{ ...fontBody, color: T.parchmentDim, fontSize: "14px", textTransform: "uppercase", letterSpacing: 1 }}>{label}</div>
      <div style={{ ...fontMono, color: T.gold, fontSize: "28px", fontWeight: 700, lineHeight: 1.15 }}>{value}</div>
      {sub && <div style={{ ...fontBody, color: T.parchmentDim, fontSize: "15px", lineHeight: 1.3 }}>{sub}</div>}
    </div>
  );
}

function FactRow({ k, v }) {
  if (v === null || v === undefined || v === "") return null;
  return (
    <div className="flex gap-3" style={{ fontSize: "17px", lineHeight: 1.4 }}>
      <span style={{ ...fontBody, color: T.parchmentDim, minWidth: 110 }}>{k}</span>
      <span style={{ ...fontBody, color: T.parchment }}>{v}</span>
    </div>
  );
}

function DetailModal({ detail, onClose }) {
  if (!detail) return null;
  const { icon, title, tag, kid, rolls = [], facts = [], paragraphs = [], heading } = detail;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-8 overflow-y-auto" style={{ background: "rgba(0,0,0,0.78)" }} onClick={onClose}>
      <div className="rounded-3xl p-5 sm:p-7 w-full" style={{ maxWidth: 760, background: T.panel, border: `4px solid ${T.gold}` }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-4">
          <div style={{ fontSize: "52px", lineHeight: 1 }}>{icon}</div>
          <div className="flex-1">
            <div style={{ ...fontDisplay, color: T.parchment, fontSize: "36px", fontWeight: 700, lineHeight: 1.1 }}>{title}</div>
            {tag && <div style={{ ...fontBody, color: T.parchmentDim, fontSize: "18px", marginTop: 4 }}>{tag}</div>}
          </div>
          <button onClick={onClose} className="rounded-full px-4 py-2" style={{ background: T.void, border: `2px solid ${T.line}`, color: T.parchment, fontSize: "20px" }}>Close ✕</button>
        </div>

        {rolls.length > 0 && (
          <>
            <div style={{ ...fontDisplay, color: T.gold, fontSize: "22px", fontWeight: 700 }} className="mt-5 mb-2">DM: roll this</div>
            <div className="flex gap-3 flex-wrap">
              {rolls.map((r, i) => <RollTile key={i} {...r} />)}
            </div>
          </>
        )}

        {facts.length > 0 && (
          <div className="mt-5 rounded-xl p-3 flex flex-col gap-1" style={{ background: T.panel2, border: `1px solid ${T.line}` }}>
            {facts.map(([k, v]) => <FactRow key={k} k={k} v={v} />)}
          </div>
        )}

        <div style={{ ...fontDisplay, color: T.gold, fontSize: "22px", fontWeight: 700 }} className="mt-5 mb-2">{heading || "Full rules"}</div>
        <div className="flex flex-col gap-3">
          {paragraphs.map((p, i) => (
            <p key={i} style={{ ...fontBody, color: T.parchment, fontSize: "19px", lineHeight: 1.5, whiteSpace: "pre-line" }}>{p}</p>
          ))}
        </div>

        {kid && (
          <div className="rounded-xl p-3 mt-5" style={{ background: T.panel2, border: `2px dashed ${T.moss}` }}>
            <span style={{ ...fontBody, color: T.parchment, fontSize: "20px" }}>🧒 For the player: {kid}</span>
          </div>
        )}
      </div>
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
  const [detail, setDetail] = useState(null);

  // Reset the picture when switching characters.
  const [lastId, setLastId] = useState(character.id);
  if (lastId !== character.id) {
    setLastId(character.id);
    setPortraitSrc(portraitUrl(character.id));
    setPortraitFailed(false);
    setError(null);
    setDetail(null);
  }

  const color = COLOR_HEX[character.sprite_color] || T.gold;
  const className = (character.class_name || "").toLowerCase();
  const prof = profBonusForLevel(character.level);
  const hp = character.hp;
  const speedSquares = Math.floor((character.speed || 30) / 5);
  const items = referenceData.items || [];
  const spells = referenceData.spells || [];
  const inventory = character.character_inventory || [];

  const featIds = (character.feat_ids || []).map((f) => (typeof f === "string" ? f : f && (f.feat_id || f.id)));
  const feats = featIds.map((id) => (referenceData.feats || []).find((f) => f.id === id)).filter(Boolean);
  const hasArchery = feats.some((f) => /^archery$/i.test(f.name)) || /fighting style:?\s*archery|\barchery\b/i.test(character.features_notes || "");
  const notes = character.features_notes || "";

  const weapons = ["main_hand", "off_hand"]
    .map((slot) => inventory.find((r) => r.slot === slot))
    .filter(Boolean)
    .map((row) => ({ row, item: items.find((i) => i.id === row.item_id) }))
    .filter((x) => x.item && x.item.item_type === "weapon")
    .map(({ row, item }) => weaponInfo(row, item, character.abilities, prof, hasArchery));

  const bestMod = Math.max(mod(character.abilities.str), mod(character.abilities.dex));
  const known = (character.spells_known || [])
    .map((ks) => spells.find((s) => s.id === ks.spell_id))
    .filter(Boolean);
  const cantrips = known.filter((s) => s.level === 0);
  const leveled = known.filter((s) => s.level > 0).sort((a, b) => a.level - b.level);
  const slots = (character.spell_slots || []).filter((s) => s.total > 0);
  const spellNums = spellNumbers(className, character.abilities, prof);
  const spellHit = spellNums ? spellNums.attack : 0;

  const expertise = expertiseSkills(notes, character.skill_proficiencies);
  const skills = SKILLS.filter(([name]) => (character.skill_proficiencies || []).includes(name))
    .map(([name, ab]) => ({ name, expert: expertise.has(name), bonus: mod(character.abilities[ab]) + prof * (expertise.has(name) ? 2 : 1) }));

  // ---- build the popup contents ----
  const ctx = { level: character.level, prof, spell: spellNums || { attack: 0, dc: 8 + prof, label: "" }, abilities: character.abilities };

  function openTurn(key) {
    const t = TURN_CARDS[key];
    setDetail({ icon: t.icon, title: t.title, paragraphs: t.rules });
  }
  function openCard(c, tag) {
    const rolls = c.rolls ? c.rolls(ctx) : [];
    setDetail({ icon: c.icon, title: c.title, tag: [tag || c.when, c.subclass].filter(Boolean).join(" · "), kid: c.kid, rolls, paragraphs: c.rules });
  }
  function openWeapon(w) {
    const it = w.item;
    const props = (it.properties || []).map((p) => {
      const why = propertyExplain(p);
      return why ? `${String(p)}: ${why}` : null;
    }).filter(Boolean);
    const sneak = (CLASS_CARDS[className] || []).filter((c) => c.adds).map((c) => c.adds(ctx));
    const rolls = [
      { label: "Attack roll", value: `d20 ${fmtMod(w.toHit)}`, sub: `vs the target's AC. ${w.abilityLabel} ${fmtMod(w.dmgBonus)}, proficiency ${fmtMod(prof)}${w.archery ? ", Archery +2" : ""}` },
      { label: "Damage", value: `${w.dice || "?"} ${w.dmgBonus ? fmtMod(w.dmgBonus) : ""}`.trim(), sub: w.dmgType ? `${w.dmgType} damage` : undefined },
      { label: "Crit (nat 20)", value: w.dice ? `double the dice` : "double the dice", sub: w.dice ? `roll ${w.dice.replace(/^(\d+)/, (n) => Number(n) * 2)} ${w.dmgBonus ? fmtMod(w.dmgBonus) : ""}`.trim() : "" },
    ];
    if (w.versatileDice) rolls.push({ label: "Two-handed", value: `${w.versatileDice} ${w.dmgBonus ? fmtMod(w.dmgBonus) : ""}`.trim(), sub: "if held in both hands" });
    const paragraphs = [];
    if (it.description) paragraphs.push(it.description);
    if (w.masteryText) paragraphs.push(`Weapon mastery: ${w.mastery}. ${w.masteryText} (Only usable if the character has mastery of this weapon.)`);
    props.forEach((p) => paragraphs.push(p));
    if (sneak.length) paragraphs.push(`Other damage that can be added: ${sneak.join("; ")}.`);
    if (!paragraphs.length) paragraphs.push("A plain weapon. Roll to hit, then roll damage.");
    setDetail({
      icon: w.ranged ? "🏹" : "⚔️", title: w.name, tag: `${it.subtype || "Weapon"} · Action to attack`,
      rolls,
      facts: [["Range", w.range || (w.ranged ? "see weapon" : "Melee, 5 ft")], ["Properties", (it.properties || []).join(", ") || "none"], ["Mastery", w.mastery]],
      paragraphs, heading: "How it works",
      kid: `Roll a d20 and add ${fmtMod(w.toHit)}. If you beat their Armor Class, roll ${w.dice || "your weapon's dice"}${w.dmgBonus ? ` and add ${fmtMod(w.dmgBonus)}` : ""}.`,
    });
  }
  function openSpell(sp) {
    const an = analyzeSpell(sp, character.level);
    const rolls = [];
    if (an.attack && spellNums) rolls.push({ label: `${an.attack === "melee" ? "Melee" : "Ranged"} spell attack`, value: `d20 ${fmtMod(spellNums.attack)}`, sub: `vs the target's AC (${spellNums.label} ${fmtMod(spellNums.mod)} + proficiency ${fmtMod(prof)})` });
    if (an.saves.length && spellNums) rolls.push({ label: "TARGET rolls a save", value: `${an.saves.join(" or ")} save · DC ${spellNums.dc}`, sub: `8 + proficiency ${prof} + ${spellNums.label} ${fmtMod(spellNums.mod)}${an.halfOnSave ? ". Half damage on a success" : ""}` });
    an.damage.forEach((d) => rolls.push({ label: sp.level === 0 && d.scaled ? "Damage (scaled to level)" : "Damage", value: d.scaled || d.dice, sub: d.type ? `${d.type}${d.scaled ? ` (base ${d.dice})` : ""}` : d.scaled ? `base ${d.dice}` : undefined }));
    if (an.healing) rolls.push({ label: "Healing", value: an.healing.replace(/\s+/g, " "), sub: "hit points regained" });
    if (!rolls.length && spellNums) rolls.push({ label: "If the spell needs a save", value: `DC ${spellNums.dc}`, sub: `${spellNums.label} save DC. Spell attack would be d20 ${fmtMod(spellNums.attack)}` });
    const comp = (sp.components || []).join(", ");
    const facts = [
      ["Level", sp.level === 0 ? `Cantrip (${sp.school || ""})` : `${sp.level}${["st", "nd", "rd"][sp.level - 1] || "th"} level ${sp.school || ""}`],
      ["Casting time", sp.casting_time], ["Range", sp.range],
      ["Components", comp + (sp.material ? ` (${sp.material})` : "")],
      ["Duration", `${sp.concentration ? "Concentration, " : ""}${sp.duration || ""}`],
      ["Ritual", sp.ritual ? "Yes" : null],
    ];
    const paragraphs = [(sp.description || "No description saved for this spell.").trim()];
    if (sp.higher_levels) paragraphs.push(`At higher levels: ${sp.higher_levels}`);
    if (sp.level === 0 && character.level >= 5) paragraphs.push(`Cantrip power: this character is level ${character.level}, so damage dice are multiplied by ${cantripTier(character.level)}.`);
    setDetail({
      icon: sp.level === 0 ? "🔮" : "🌟", title: sp.name,
      tag: sp.concentration ? "Spell · needs concentration (a new concentration spell ends the old one)" : "Spell",
      rolls, facts, paragraphs, heading: "Full spell text",
      kid: (sp.description || "").replace(/\s+/g, " ").slice(0, 160),
    });
  }
  function openFeat(f) {
    const paragraphs = [];
    if (f.description) paragraphs.push(f.description);
    (Array.isArray(f.benefits) ? f.benefits : []).forEach((b) => paragraphs.push(`• ${typeof b === "string" ? b : b.description || b.name || ""}`));
    if (!paragraphs.length) paragraphs.push("No description saved for this feat.");
    setDetail({ icon: "🎖️", title: f.name, tag: `Feat${f.prerequisite ? ` · needs ${f.prerequisite}` : ""}`, paragraphs });
  }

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

  const classCards = (CLASS_CARDS[className] || []).filter((c) => {
    if (c.metaOption) return new RegExp(c.title.replace(/ Spell$/, ""), "i").test(notes);
    if (c.id === "archery") return hasArchery;
    if (c.id === "deft") return /deft explorer/i.test(notes);
    return true;
  });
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
        <ActionCard icon="🏃" title="Move" text={`Walk up to ${speedSquares} squares. You can move before or after your action.`} accent={T.gold} onOpen={() => openTurn("move")} />
        <ActionCard icon="⚔️" title="Action" text="Pick ONE thing: attack, cast a spell, or any card below." accent={T.blood} onOpen={() => openTurn("action")} />
        <ActionCard icon="⚡" title="Bonus Action" text="Only if one of your powers says so. It's an extra little thing!" accent={T.mossDim} onOpen={() => openTurn("bonus")} />
        <ActionCard icon="✋" title="Reaction" text="Once per round, when something happens on someone else's turn." accent="#4a6d8b" onOpen={() => openTurn("reaction")} />
      </div>

      {/* Attack */}
      <SectionTitle>Attack!</SectionTitle>
      <div className="flex flex-col gap-3">
        {weapons.map((w) => (
          <ActionCard key={w.name} icon={w.ranged ? "🏹" : "⚔️"} title={w.name} when="Action"
            text={`Roll a d20 and add ${fmtMod(w.toHit)}. If you beat their Armor Class, you hit! Then roll ${w.dice || "your weapon's dice"}${w.dmgBonus ? ` and add ${fmtMod(w.dmgBonus)}` : ""} for damage.`}
            accent={T.blood} onOpen={() => openWeapon(w)} />
        ))}
        {attackText && <ActionCard icon="⚔️" title="Attack with your weapon" when="Action" text={attackText} accent={T.blood} />}
      </div>

      {/* Class powers */}
      {classCards.length > 0 && (
        <>
          <SectionTitle>Your special powers</SectionTitle>
          <div className="flex flex-col gap-3">
            {classCards.map((c) => <ActionCard key={c.id} icon={c.icon} title={c.title} when={c.when} text={c.kid} accent={T.mossDim} onOpen={() => openCard(c)} />)}
          </div>
        </>
      )}

      {/* Spells */}
      {known.length > 0 && (
        <>
          <SectionTitle>Your magic</SectionTitle>
          <p style={{ color: T.parchmentDim, fontSize: "22px" }} className="mb-3">
            Spell attacks: roll a d20 and add <b style={{ color: T.gold }}>{fmtMod(spellHit)}</b>.{spellNums && <> Spell save DC: <b style={{ color: T.gold }}>{spellNums.dc}</b>.</>}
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
            {cantrips.map((s) => <SpellCard key={s.id} spell={s} tag="Use as much as you like!" onOpen={() => openSpell(s)} />)}
            {leveled.map((s) => <SpellCard key={s.id} spell={s} tag={`Uses a level ${s.level} star`} onOpen={() => openSpell(s)} />)}
          </div>
        </>
      )}

      {/* Everyone */}
      <SectionTitle>Anyone can do these</SectionTitle>
      <div className="flex flex-col gap-3">
        {EVERYONE_CARDS.map((c) => <ActionCard key={c.id} icon={c.icon} title={c.title} text={c.kid} when="Action" accent={T.gold} onOpen={() => openCard(c, "Action")} />)}
      </div>

      {/* Feats */}
      {feats.length > 0 && (
        <>
          <SectionTitle>Special talents</SectionTitle>
          <div className="flex flex-col gap-3">
            {feats.map((f) => <ActionCard key={f.id} icon="🎖️" title={f.name} text={((f.description || "").replace(/\s+/g, " ").trim().slice(0, 140)) || "A special talent."} accent={T.gold} onOpen={() => openFeat(f)} />)}
          </div>
        </>
      )}

      {/* Skills */}
      {skills.length > 0 && (
        <>
          <SectionTitle>You are great at</SectionTitle>
          <p style={{ color: T.parchmentDim, fontSize: "22px" }} className="mb-3">When the DM asks for one of these, roll a d20 and add the number.</p>
          <div className="flex gap-3 flex-wrap">
            {skills.map((s) => (
              <div key={s.name} className="rounded-2xl px-4 py-3" style={{ background: T.panel2, border: `2px solid ${color}` }}>
                <span style={{ color: T.parchment, fontSize: "24px" }}>{s.name}{s.expert ? " ⭐" : ""}</span>{" "}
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
    <DetailModal detail={detail} onClose={() => setDetail(null)} />
    </div>
  );
}

function SpellCard({ spell, tag, onOpen }) {
  const desc = (spell.description || "").replace(/\s+/g, " ").trim();
  const short = desc.length > 140 ? `${desc.slice(0, 137).trimEnd()}…` : desc;
  return <ActionCard icon={spell.level === 0 ? "🔮" : "🌟"} title={spell.name} when={tag} text={short || "A spell. Ask the DM what it does!"} accent="#7a5b8b" onOpen={onOpen} />;
}
