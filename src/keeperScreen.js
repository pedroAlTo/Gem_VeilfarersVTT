import { CONDITIONS } from './conditions.js';
import { escapeHTML as e } from './ui.js';

// Keeper screen: the rules a Keeper looks up at the table, on one page.
// Every value comes from the Corebook 12.7 (ch. 7 Resting, ch. 9 Core Mechanics, ch. 10 Combat)
// and the Keeper's Companion 12.7 (Fear moves). Rule terms stay in English, as in the rest of the app.
// The standard conditions are read from conditions.js, which holds their canonical text.

const table = (head, rows) => `<table><thead><tr>${head.map(cell => `<th>${cell}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const list = items => `<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`;

const CARDS = {
  es: [
    ['Duality Roll', `<p><strong>2d12 + Trait</strong> contra la DC. El dado mayor marca el resultado.</p>${table(['Resultado', 'Efecto'], [
      ['<b>Critical Success</b> (dobles, incluso 1+1)', 'Éxito. Awakened: limpia 1 Stress y +1 Hope. Sleeping: limpia 1 Stress, +1 Effort y +1 Resolve.'],
      ['Success with Hope', 'Éxito y +1 Hope (Effort en Sleeping).'],
      ['Success with Fear', 'Éxito con un coste: +1 Fear (máx. 12) y una sola consecuencia declarada o impresa.'],
      ['Failure with Hope', 'Fallo; avance de Path, sin beneficio nuevo.'],
      ['Failure with Fear', 'Fallo, +1 Fear y una sola consecuencia declarada o impresa.'],
    ])}<p>Daño crítico: el jugador dobla los dados de daño (modificadores fijos una vez); el Keeper los pone al máximo sin tirar.</p>`],
    ['Dificultades (DC)', `${table(['DC', 'Tarea'], [['5', 'Routine'], ['10', 'Easy'], ['15', 'Challenging (estándar)'], ['20', 'Difficult'], ['25', 'Extreme'], ['30', 'Nearly Impossible']])}<p><b>Tier DC</b>, contra algo con Tier (cerradura, sistema, red, dron, vehículo, nave o lugar): Tier 1 DC 10 · 2 DC 15 · 3 DC 20 · 4 DC 25 · 5 DC 30. Nunca contra criaturas o personajes, para el equipo propio ni en lugar de la DC impresa de un Power.</p><p>Solo estos valores. Se fija antes de que los dados se detengan y no cambia después.</p>`],
    ['Advantage y tipos de tirada', list([
      '<b>Advantage</b> +d6 · <b>Disadvantage</b> −d6. No se acumulan y se anulan entre sí. El d6 no cambia qué dado domina.',
      '<b>Contested</b>: solo cuando está impreso.',
      '<b>Group</b>: umbral Anyone / Half / Most / All.',
      '<b>Extended</b> (reloj): Critical 3 · Success with Hope 2 · Success with Fear 2 (+Fear) · Failure with Hope 1 · Failure with Fear 0 (+Fear y complicación).',
    ])],
    ['Hope (jugadores)', list([
      'Máximo 6; empieza la sesión en 2.',
      'Se gana con una tirada con Hope (éxito o fallo) y con <b>Prepare</b>: +1 en Short Rest, +2 en Long Rest.',
      'Gastos: 1 para invocar una Experience (bono fijo), 1 para Help (da Advantage); los Powers cuestan 1–3. Se comprometen antes de tirar.',
    ])],
    ['Fear (Keeper)', `${list([
      'Inicio de sesión: <b>1d4+2</b>; máximo 12; no pasa a la sesión siguiente.',
      '+1 con Success with Fear o Failure with Fear.',
      'Una tirada fallida o dominada por Fear de un jugador te da el Spotlight gratis. Si no, 1 Fear para tomarlo.',
      '1 Fear: complicación establecida de antemano · 2 Fear: interrumpir una Action declarada · habilidades de los adversarios (coste impreso).',
    ])}${table(['Move', 'Coste'], [['Soft (aviso, foreshadowing)', 'Gratis'], ['Hard (peligro establecido)', '1–3 Fear, según lo impreso'], ['Devastating (giro de campaña)', '4+ Fear']])}`],
    ['Spotlight y ronda', list([
      'Un Spotlight del Keeper = un bloque de acciones.',
      'La ronda termina cuando todos los PC elegibles han tenido el Spotlight y el Keeper ha tomado uno; si no lo tomó, cierra con un bloque gratis.',
      'Los efectos de fin de ronda se resuelven entonces (Bleeding, Poisoned, On Fire…).',
      'Adversarios: una Fear Ability por ronda, más una Reaction defensiva.',
      '<b>Reaction Roll</b> de adversario: 2d12 + Trait (+0 si no está impreso); los dobles tienen éxito; sin recursos.',
    ])],
    ['Ataque y daño', `${list([
      'Ataque: Duality + Trait contra <b>Evasion</b>. Los dobles impactan con crítico.',
      'Proficiency: tira el dado indicado una vez por rango. El Trait no se suma al daño. Desarmado: d4 Physical.',
    ])}<p><b>Orden:</b> absorción → reducciones (Resistance) → Penetration → umbrales → Armor Slot → marcar HP.</p>${table(['Daño', 'HP'], [['Bajo Major (Minor)', '1'], ['Major', '2'], ['Severe', '3, +1 por cada 10 completos sobre Severe']])}${list([
      'Armor Slot: baja un escalón (Minor → nada). Sin armadura: umbrales 2/4.',
      '<b>Crushing</b> ignora un slot · <b>Direct</b> salta umbrales y armadura.',
      'Los HP temporales se marcan primero; las fuentes no se acumulan.',
    ])}`],
    ['Tipos de daño', table(['Tipo', 'Penetration', 'Lo anula'], [
      ['Physical', '0', '—'], ['Energy', '−2', 'Armadura Reflective'], ['Void', '−4', 'Wards'], ['Neural', '−4, +1 Stress si pierde HP', 'Wards'],
    ]) + '<p>Bleed y Crushing son tags, no tipos.</p>'],
    ['Stress', list([
      '6 por defecto. Lleno: <b>Overwhelmed</b> (no puede marcar ni pagar Stress, Disadvantage en todas las tiradas).',
      'En combate: +1 al marcar una herida Severe · +1 al ver caer en Dying a un aliado.',
    ])],
    ['Dying y Death Move', `${list([
      '<b>Dying</b>: no actúa. Estabilizar: aliado adyacente, Knowledge o Finesse DC 15.',
      'En cada Spotlight tira d12: 8+ marca progreso; 2 marcas → <b>Final</b>.',
      '<b>Final</b>: estabilizar DC 20; misma tirada de d12; 2 marcas → muere.',
      'Estabilizar borra el progreso pero no cura HP. Al volver: 1 HP y un Stress marcado como <b>Long Bruise</b> (solo lo quita un Long Rest).',
    ])}<p><b>Blaze of Glory</b> (opcional, sustituye la tirada de progreso; después el personaje muere sin remedio): sobrecargar un Power (efecto doble) · un Power hasta dos Levels más · una acción como Critical Success automático · golpe final (dados al máximo, resuelto como crítico).</p>`],
    ['Distancias y cobertura', `${table(['Banda', 'Libro', 'Regla del VTT'], [['Melee', 'contacto', 'adyacente o ≤ 1 m'], ['Very Close', '~5 m', '≤ 5 m'], ['Close', '5–20 m', '≤ 10 m'], ['Far', '20–100 m', '≤ 25 m'], ['Very Far', 'más allá de Far', '> 25 m (Extreme)']])}${list([
      'Moverse una banda es parte gratuita de la acción; dos bandas cuestan la acción. Difficult Terrain: una banda cuesta la Action.',
      'Cobertura frente a ataques a distancia: Light +1 Evasion · Heavy +3 · Total: no se le puede apuntar.',
    ])}`],
    ['Acciones especiales', table(['Acción', 'Efecto'], [
      ['Aim', 'Advantage en el siguiente ataque.'], ['Disarm', 'Ataque a −4, sin daño; el objetivo hace Reaction Roll (Strength o Finesse) contra tu total o suelta el arma.'],
      ['Push', 'Una banda; con crítico, dos bandas y Prone.'], ['Grapple', 'Strength enfrentada → ambos Restrained.'],
      ['Suppress', 'Finesse o Instinct contra DC 10 (abierto) / 15 (Light Cover) / 20 (Heavy Cover): los enemigos de la zona sin Total Cover tienen Disadvantage en su siguiente Action. Sin daño.'], ['Called Shot', 'Con Disadvantage y sin daño: suelta un objeto, desactiva un dispositivo expuesto o deja Dazed.'],
      ['Defend', '+2 Evasion hasta tu siguiente Spotlight.'], ['Sorpresa', 'Advantage en el primer ataque.'], ['Superados 3:1 en Melee', 'Disadvantage en los ataques.'],
    ])],
    ['Áreas y curación', list([
      'Área: Reaction Roll contra la DC (Agility explosiones, Strength venenos, Instinct mentales). Éxito: mitad de daño o sin efecto.',
      '<b>First Aid</b>: aliado orgánico en Melee, Knowledge o Finesse DC 10 → 1 HP y quita Bleeding; con Hope, además 1 Stress.',
      '<b>Field Repair</b>: Synthetic, Knowledge (Tech) DC 10.',
    ])],
    ['Descansos', `<p>Short y Long Rest: elige <b>dos movimientos distintos</b>.</p>${table(['Short Rest', 'Long Rest'], [
      ['Tend Wounds: 1d4+Tier HP', 'Recover: todos los HP'], ['Clear Stress: 1d4+Tier', 'Decompress: todo el Stress, también Long Bruise'],
      ['Repair Armor: 1d4+Tier slots', 'Repair All Armor'], ['Prepare: +1 Hope/Effort; Sleeping +1 Resolve', 'Prepare: +2 Hope/Effort; Sleeping Resolve al máximo'],
    ])}<p>Downtime: todo al máximo.</p>`],
    ['Sleeping: Effort y Resolve', list([
      '<b>Effort</b>: empieza en 2, máximo 6; +1 con una tirada significativa dominada por Hope.',
      '<b>Burnout</b>: con 0 Effort, una Feature cuesta 1 HP + 1 Stress (Burned Out); Stress máximo −1 hasta Recovery.',
      '<b>Resolve</b>: reserva de d4, de 2 a 6 (+1 en los niveles 3/5/7/9); persiste y solo suma al total. <b>Bear Down</b>: se gasta y se tira tras cualquier tirada.',
      'Common Efforts (1): Steady Hands +2 · Read the Room · Push Through. (2): The Opening (Advantage) · Try Again (relanza un dado) · Brace (baja un escalón de gravedad) · Cover the Angle (+2 a un aliado).',
      'Honed Edge: +nivel−1 al daño. Experiences gratis una vez por tirada.',
    ])],
  ],
  en: [
    ['Duality Roll', `<p><strong>2d12 + Trait</strong> against the DC. The higher die sets the outcome.</p>${table(['Result', 'Effect'], [
      ['<b>Critical Success</b> (doubles, even 1+1)', 'Success. Awakened: clear 1 Stress and +1 Hope. Sleeping: clear 1 Stress, +1 Effort and +1 Resolve.'],
      ['Success with Hope', 'Success and +1 Hope (Effort for Sleeping).'],
      ['Success with Fear', 'Success at a cost: +1 Fear (max 12) and exactly one declared or printed consequence.'],
      ['Failure with Hope', 'Failure; Path progress, no new benefit.'],
      ['Failure with Fear', 'Failure, +1 Fear and exactly one declared or printed consequence.'],
    ])}<p>Critical damage: a player doubles the damage dice (flat modifiers once); the Keeper sets them to maximum without rolling.</p>`],
    ['Difficulty (DC)', `${table(['DC', 'Task'], [['5', 'Routine'], ['10', 'Easy'], ['15', 'Challenging (standard)'], ['20', 'Difficult'], ['25', 'Extreme'], ['30', 'Nearly Impossible']])}<p><b>Tier DC</b>, against something with a Tier (lock, system, network, drone, vehicle, ship or location): Tier 1 DC 10 · 2 DC 15 · 3 DC 20 · 4 DC 25 · 5 DC 30. Never against creatures or characters, for your own equipment, or in place of a Power’s printed DC.</p><p>Only these values. Set before the dice come to rest and never changed afterwards.</p>`],
    ['Advantage and roll types', list([
      '<b>Advantage</b> +d6 · <b>Disadvantage</b> −d6. They do not stack and cancel each other. The d6 does not change which die dominates.',
      '<b>Contested</b>: only when printed.',
      '<b>Group</b>: threshold Anyone / Half / Most / All.',
      '<b>Extended</b> (clock): Critical 3 · Success with Hope 2 · Success with Fear 2 (+Fear) · Failure with Hope 1 · Failure with Fear 0 (+Fear and a complication).',
    ])],
    ['Hope (players)', list([
      'Maximum 6; a session starts at 2.',
      'Gained on a roll with Hope (success or failure) and with <b>Prepare</b>: +1 on a Short Rest, +2 on a Long Rest.',
      'Spends: 1 to invoke an Experience (flat bonus), 1 to Help (grants Advantage); Powers cost 1–3. Committed before the roll.',
    ])],
    ['Fear (Keeper)', `${list([
      'Session start: <b>1d4+2</b>; maximum 12; it does not carry over.',
      '+1 on Success with Fear or Failure with Fear.',
      'A failed or Fear-dominant player roll hands you the Spotlight for free. Otherwise, 1 Fear to take it.',
      '1 Fear: a complication established beforehand · 2 Fear: interrupt a declared Action · adversary abilities (printed cost).',
    ])}${table(['Move', 'Cost'], [['Soft (warning, foreshadowing)', 'Free'], ['Hard (established danger)', '1–3 Fear, as printed'], ['Devastating (campaign twist)', '4+ Fear']])}`],
    ['Spotlight and round', list([
      'One Keeper Spotlight = one block of actions.',
      'The round ends when every eligible PC has held the Spotlight and the Keeper has taken one; if not, the Keeper closes with a free block.',
      'End-of-round effects resolve then (Bleeding, Poisoned, On Fire…).',
      'Adversaries: one Fear Ability per round, plus one defensive Reaction.',
      'Adversary <b>Reaction Roll</b>: 2d12 + Trait (+0 if unprinted); doubles succeed; no resources.',
    ])],
    ['Attack and damage', `${list([
      'Attack: Duality + Trait against <b>Evasion</b>. Doubles hit critically.',
      'Proficiency: roll the listed die once per rank. No Trait is added to damage. Unarmed: d4 Physical.',
    ])}<p><b>Order:</b> absorption → reductions (Resistance) → Penetration → thresholds → Armor Slot → mark HP.</p>${table(['Damage', 'HP'], [['Below Major (Minor)', '1'], ['Major', '2'], ['Severe', '3, +1 per full 10 over Severe']])}${list([
      'Armor Slot: drops one tier (Minor → none). No armor: thresholds 2/4.',
      '<b>Crushing</b> ignores one slot · <b>Direct</b> skips thresholds and armor.',
      'Temporary HP is marked first; sources do not stack.',
    ])}`],
    ['Damage types', table(['Type', 'Penetration', 'Cancelled by'], [
      ['Physical', '0', '—'], ['Energy', '−2', 'Reflective armor'], ['Void', '−4', 'Wards'], ['Neural', '−4, +1 Stress if HP is lost', 'Wards'],
    ]) + '<p>Bleed and Crushing are tags, not types.</p>'],
    ['Stress', list([
      '6 by default. When full: <b>Overwhelmed</b> (cannot mark or pay Stress, Disadvantage on every roll).',
      'In combat: +1 when marking a Severe wound · +1 when watching an ally fall to Dying.',
    ])],
    ['Dying and Death Move', `${list([
      '<b>Dying</b>: cannot act. Stabilise: adjacent ally, Knowledge or Finesse DC 15.',
      'On each Spotlight roll a d12: 8+ marks progress; 2 marks → <b>Final</b>.',
      '<b>Final</b>: stabilise at DC 20; same d12 roll; 2 marks → dies.',
      'Stabilising clears progress but heals no HP. On return: 1 HP and one Stress slot marked as <b>Long Bruise</b> (only a Long Rest clears it).',
    ])}<p><b>Blaze of Glory</b> (optional, replaces the progress roll; the character then dies irrevocably): overload a Power (double effect) · a Power up to two Levels higher · one action as an automatic Critical Success · killing blow (maximum dice, resolved as a critical).</p>`],
    ['Range and cover', `${table(['Band', 'Book', 'VTT rule'], [['Melee', 'contact', 'adjacent or ≤ 1 m'], ['Very Close', '~5 m', '≤ 5 m'], ['Close', '5–20 m', '≤ 10 m'], ['Far', '20–100 m', '≤ 25 m'], ['Very Far', 'beyond Far', '> 25 m (Extreme)']])}${list([
      'Moving one band is free with the action; two bands cost the action. Difficult Terrain: one band costs the Action.',
      'Cover against ranged attacks: Light +1 Evasion · Heavy +3 · Total: cannot be targeted.',
    ])}`],
    ['Special actions', table(['Action', 'Effect'], [
      ['Aim', 'Advantage on the next attack.'], ['Disarm', 'Attack at −4, no damage; the target makes a Reaction Roll (Strength or Finesse) against your total or drops the weapon.'],
      ['Push', 'One band; on a critical, two bands and Prone.'], ['Grapple', 'Opposed Strength → both Restrained.'],
      ['Suppress', 'Finesse or Instinct against DC 10 (open) / 15 (Light Cover) / 20 (Heavy Cover): enemies in the area without Total Cover have Disadvantage on their next Action. No damage.'], ['Called Shot', 'At Disadvantage and no damage: drop a held item, take an exposed device offline or leave the target Dazed.'],
      ['Defend', '+2 Evasion until your next Spotlight.'], ['Surprise', 'Advantage on the first attack.'], ['Outnumbered 3:1 in Melee', 'Disadvantage on attacks.'],
    ])],
    ['Areas and healing', list([
      'Area: Reaction Roll against the DC (Agility for blasts, Strength for poisons, Instinct for mental). Success: half damage or no effect.',
      '<b>First Aid</b>: organic ally in Melee, Knowledge or Finesse DC 10 → 1 HP and clears Bleeding; with Hope, also 1 Stress.',
      '<b>Field Repair</b>: Synthetic, Knowledge (Tech) DC 10.',
    ])],
    ['Rests', `<p>Short and Long Rest: choose <b>two different moves</b>.</p>${table(['Short Rest', 'Long Rest'], [
      ['Tend Wounds: 1d4+Tier HP', 'Recover: all HP'], ['Clear Stress: 1d4+Tier', 'Decompress: all Stress, Long Bruise included'],
      ['Repair Armor: 1d4+Tier slots', 'Repair All Armor'], ['Prepare: +1 Hope/Effort; Sleeping +1 Resolve', 'Prepare: +2 Hope/Effort; Sleeping Resolve to maximum'],
    ])}<p>Downtime: everything to maximum.</p>`],
    ['Sleeping: Effort and Resolve', list([
      '<b>Effort</b>: starts at 2, maximum 6; +1 on a meaningful Hope-dominant roll.',
      '<b>Burnout</b>: at 0 Effort, a Feature costs 1 HP + 1 Stress (Burned Out); Stress maximum −1 until Recovery.',
      '<b>Resolve</b>: a pool of d4, from 2 to 6 (+1 at levels 3/5/7/9); it persists and only adds to the total. <b>Bear Down</b>: spend and roll after any roll.',
      'Common Efforts (1): Steady Hands +2 · Read the Room · Push Through. (2): The Opening (Advantage) · Try Again (reroll one die) · Brace (drop one severity band) · Cover the Angle (+2 to an ally).',
      'Honed Edge: +level−1 to damage. Experiences free once per roll.',
    ])],
  ],
};

const LABELS = {
  es: { source: 'Referencia rápida del Keeper · Corebook 12.7 (cap. 7, 9 y 10) y Keeper’s Companion 12.7. Los términos de reglas se mantienen en inglés.', conditions: 'Condiciones estándar', reapply: 'Reaplicar una condición la renueva con la duración mayor. Estados: Dying, Final, Overwhelmed, Burned Out, Long Bruise.' },
  en: { source: 'Keeper quick reference · Corebook 12.7 (ch. 7, 9 and 10) and Keeper’s Companion 12.7.', conditions: 'Standard conditions', reapply: 'Reapplying a condition refreshes it with the higher duration. States: Dying, Final, Overwhelmed, Burned Out, Long Bruise.' },
};

export function keeperScreenHTML(lang = 'es') {
  const cards = CARDS[lang] || CARDS.es, labels = LABELS[lang] || LABELS.es;
  const conditions = CONDITIONS.map(item => `<tr><th scope="row">${e(item.name)}${lang === 'es' && item.label ? `<small>${e(item.label)}</small>` : ''}</th><td>${e(item.rule)}</td></tr>`).join('');
  return `<p class="keeper-screen-source">${labels.source}</p>
    <div class="keeper-screen-grid">${cards.map(([title, html]) => `<article><h3>${title}</h3>${html}</article>`).join('')}
      <article class="keeper-screen-wide" data-screen-conditions><h3>${labels.conditions} (${CONDITIONS.length})</h3><table class="keeper-screen-conditions"><tbody>${conditions}</tbody></table><p>${labels.reapply}</p></article>
    </div>`;
}
