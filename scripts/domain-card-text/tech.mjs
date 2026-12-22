// Tech: card text in plain instructions, English and Spanish (rule terms stay in English).
// Each line is a paragraph. The card's own header already shows cost, DC (Trait) and RC.
export default {
  'Drone Whisper': [
    `The unit's Tier DC: Tier 1 DC 10 · Tier 2 DC 15.
**Success:** control one Tier 1-2 mechanical unit in Close range for 1 hour; it obeys within its normal capabilities.
**With Hope:** 4 hours, and it takes one extra ordinary Action from its stat block now. No new capabilities; it never overrides a conscious Synthetic or a player-controlled unit.
**Failure:** detected: the owner is alerted and the Keeper gains 1 Fear.
Never on a conscious Synthetic without their consent.`,
    `La Tier DC de la unidad: Tier 1 DC 10 · Tier 2 DC 15.
**Éxito:** controlas una unidad mecánica Tier 1-2 en Close durante 1 hora; obedece dentro de sus capacidades normales.
**Con Hope:** 4 horas, y hace ya una Action ordinaria extra de su ficha. Sin capacidades nuevas; nunca anula a un Synthetic consciente ni a una unidad de un jugador.
**Fallo:** te detectan: el dueño recibe una alerta y el Keeper gana 1 Fear.
Nunca sobre un Synthetic consciente sin su consentimiento.`,
  ],
  'Quantum Firewall': [
    `**Success:** touch a device or network: hacking it must beat your Knowledge roll instead of its normal DC. Lasts the scene or 1 hour, whichever is shorter.
**With Hope:** you are silently alerted to each access attempt and its origin.
**Failure:** it leaves a trace; a technical Inspector spots it with Knowledge DC 10.`,
    `**Éxito:** tocas un dispositivo o red: para hackearlo hay que superar tu tirada de Knowledge en lugar de su DC normal. Dura la escena o 1 hora, lo que sea menos.
**Con Hope:** te avisa en silencio de cada intento de acceso y de su origen.
**Fallo:** deja rastro; un Inspector técnico lo detecta con Knowledge DC 10.`,
  ],
  'System Jackknife': [
    `One electronic system in Close range. Its Tier DC: Tier 1 DC 10 · 2 DC 15 · 3 DC 20 · 4 DC 25 · 5 DC 30.
**Success:** control it for 10 minutes (its standard functions).
**With Hope:** also give it one simple permanent command it keeps after the duration (lock a door, send a message, trigger an alarm).`,
    `Un sistema electrónico en Close. Su Tier DC: Tier 1 DC 10 · 2 DC 15 · 3 DC 20 · 4 DC 25 · 5 DC 30.
**Éxito:** lo controlas 10 minutos (sus funciones estándar).
**Con Hope:** además, una orden simple permanente que mantiene al terminar (cerrar una puerta, enviar un mensaje, activar una alarma).`,
  ],
  'Data Ghost': [
    `A security system you interacted with in the last hour.
**Success:** erase every record of your interaction from the last scene.
**With Hope:** also plant convincing false evidence pointing at a rival person or faction.`,
    `Un sistema de seguridad con el que interactuaste en la última hora.
**Éxito:** borras todo registro de tu interacción en la última escena.
**Con Hope:** además, siembras pruebas falsas convincentes contra un rival o una facción.`,
  ],
  'Emergency Repair': [
    `Touch a Drone, Vehicle or Synthetic: it recovers 1d8 + Knowledge HP.
On a natural 8, the Stress is refunded.`,
    `Tocas un Drone, Vehicle o Synthetic: recupera 1d8 + Knowledge HP.
Con un 8 natural, recuperas el Stress.`,
  ],
  'Digital Cascade': [
    `A virus spreads through one connected local network (Very Far area) for 1 hour. Choose one: disable its security; its Tier 1-2 gear goes offline after its next use until an Action clears it; or copy one data set (sorting it takes a separate Knowledge Roll).
**Failure:** the virus is traced: Advantage on Rolls to track or identify you for 24 hours.`,
    `Un virus recorre una red local conectada (área Very Far) durante 1 hora. Elige uno: desactivar su seguridad; su equipo Tier 1-2 se apaga tras su siguiente uso hasta que una Action lo arregle; o copiar un conjunto de datos (ordenarlo exige otra tirada de Knowledge).
**Fallo:** rastrean el virus: Advantage en las tiradas para seguirte o identificarte durante 24 horas.`,
  ],
  'Rapid Fabrication': [
    `**Success:** in 10 minutes, build simple working Tier 1 tech (tools, comms, or a weapon dealing Proficiency×d6). It lasts one scene.
**With Hope:** permanent, and up to Tier 2.`,
    `**Éxito:** en 10 minutos fabricas tecnología Tier 1 sencilla y funcional (herramientas, comunicaciones o un arma de Proficiency×d6). Dura una escena.
**Con Hope:** permanente y hasta Tier 2.`,
  ],
  'AI Symbiosis': [
    `**Success:** link your mind to a Tier 3-4 AI or ship computer for one scene: remote access to its functions and data, and Advantage on Knowledge Rolls about its domain.
**Failure:** it locks you out and treats you as hostile for 1d6 rounds.`,
    `**Éxito:** enlazas tu mente con una IA u ordenador de nave Tier 3-4 durante una escena: acceso remoto a sus funciones y datos, y Advantage en las tiradas de Knowledge sobre su ámbito.
**Fallo:** te bloquea y te trata como hostil durante 1d6 rounds.`,
  ],
  'System Repair': [
    `**Success:** in 1 hour, a ship system at 0 Integrity works normally for 24 hours.
**With Hope:** the repair is permanent.
During Downtime it is a Long-Term Project.`,
    `**Éxito:** en 1 hora, un sistema de nave a 0 Integrity funciona con normalidad durante 24 horas.
**Con Hope:** la reparación es permanente.
En Downtime es un Long-Term Project.`,
  ],
  'Adaptive Protocol': [
    `**Success:** permanently give one allied Tier 1-3 item one Armor or Weapon Feature (e.g. Resilient, Flexible, Armor Piercing). An item can gain this only once.
**Failure:** the item malfunctions until your next rest and its owner marks 1 Stress.`,
    `**Éxito:** das para siempre a un objeto aliado Tier 1-3 una Feature de Armor o Weapon (p. ej. Resilient, Flexible, Armor Piercing). Un objeto solo puede recibirlo una vez.
**Fallo:** el objeto falla hasta tu próximo descanso y su dueño marca 1 Stress.`,
  ],
  'Network Dominion': [
    `**Success:** for one scene, control a star system's whole network: monitor comms, run utilities, access public databases.
**Failure:** a huge footprint: −1 RP with the system's dominant faction.`,
    `**Éxito:** durante una escena dominas toda la red de un sistema estelar: vigilas comunicaciones, controlas servicios y accedes a bases de datos públicas.
**Fallo:** dejas un rastro enorme: −1 RP con la facción dominante del sistema.`,
  ],
  'Consciousness Transfer': [
    `**Success:** move your mind into a willing or inactive mind in Close range (powered-down android, unowned AI, unconscious body) for up to one scene. You use its senses and voice within its body's limits; no access to its memories or skills.
You may use Powers that don't need your own body, gear or movement (Social and Neural act from the host). Not Powers that move, change or protect your body, or need you to touch or wield something.
Your body lies unconscious and defenseless: mark 1 Stress each time it takes damage. At 0 HP the transfer ends and you are Dying (normal procedure).
If the host dies or is incapacitated, you return and mark 2 Stress.
**Failure:** mark 2 Stress; Disadvantage on Knowledge and Presence until your next Long Rest.
Never on another PC without that player's consent.`,
    `**Éxito:** pasas tu mente a una mente dispuesta o inactiva en Close (androide apagado, IA sin dueño, cuerpo inconsciente) durante una escena como máximo. Usas sus sentidos y su voz con los límites de su cuerpo; sin acceso a sus recuerdos ni habilidades.
Puedes usar Powers que no necesiten tu cuerpo, tu equipo ni tu movimiento (Social y Neural actúan desde el anfitrión). No los que muevan, cambien o protejan tu cuerpo, ni los que exijan tocar o empuñar algo.
Tu cuerpo queda inconsciente e indefenso: marca 1 Stress cada vez que reciba daño. A 0 HP la transferencia acaba y quedas Dying (procedimiento normal).
Si el anfitrión muere o queda incapacitado, vuelves y marcas 2 Stress.
**Fallo:** marca 2 Stress; Disadvantage en Knowledge y Presence hasta tu próximo Long Rest.
Nunca sobre otro PC sin el consentimiento de su jugador.`,
  ],
  'Invention Protocol': [
    `Downtime: build a unique Tier 4 device (prototype weapon, augmentation, tool). Agree its function, limits and side effects with the Keeper first.
Each Downtime phase, Knowledge DC 15: Critical 3 segments · Success with Hope 2 · Success with Fear 1 (+Fear) · Failure with Hope 0 · Failure with Fear 0, and one acquired component is consumed (if none, mark 1 Stress).
**Done:** schematic and prototype, with the Experimental tag and Degradation 1.
Spend 1 Hope at the start of a phase: it keeps Experimental for good and its first Degradation takes twice as long.`,
    `Downtime: construyes un dispositivo Tier 4 único (arma prototipo, aumento, herramienta). Pacta antes con el Keeper su función, límites y efectos secundarios.
Cada fase de Downtime, Knowledge DC 15: Critical 3 segmentos · Success with Hope 2 · Success with Fear 1 (+Fear) · Failure with Hope 0 · Failure with Fear 0 y se consume un componente conseguido (si no hay, marca 1 Stress).
**Terminado:** esquema y prototipo, con el tag Experimental y Degradation 1.
Gasta 1 Hope al empezar una fase: conserva Experimental para siempre y su primera Degradation tarda el doble.`,
  ],
  'Megascale Fabrication': [
    `Once per story arc.
You and your crew build one Tier 5 Starship Component (e.g. Reactor Core, Shield Emitter) as a Long-Term Project (6-clock). Materials: 9 Credits (WT3).
**With Hope:** +1 to the ship's Core Power allocation.`,
    `Una vez por arco.
Tú y tu tripulación construís un Starship Component Tier 5 (p. ej. Reactor Core, Shield Emitter) como Long-Term Project (reloj de 6). Materiales: 9 Credits (WT3).
**Con Hope:** +1 a la asignación de Core Power de la nave.`,
  ],
  'Systemic Shutdown': [
    `Once per session.
One ship or settlement in the system, for one scene: shut down its non-essential systems, OR disable one primary ship system (Weapons, Shields, Engines) for 1d4 rounds.
**Failure:** power surge: your ship loses 2 Hull directly (ignoring Armor Slots and severity), OR your personal tech fails for 1 hour.`,
    `Una vez por sesión.
Una nave o asentamiento del sistema, durante una escena: apagas sus sistemas no esenciales, O inutilizas un sistema principal de nave (Weapons, Shields, Engines) durante 1d4 rounds.
**Fallo:** sobrecarga: tu nave pierde 2 Hull directo (sin Armor Slots ni gravedad), O tu tecnología personal falla 1 hora.`,
  ],
  'Cascading Upgrade': [
    `Once per long rest.
For one scene, all allied gear up to Tier 3 within Very Far range gains Experimental Proficiency.
**Failure:** the Keeper gains 3 Fear. Everyone using affected tech makes a Knowledge (Tech) Reaction Roll, DC 15; on failure one device in use goes offline for the scene (or until an Action and Knowledge (Tech) DC 15 restore it). Unattended devices go offline for the scene.`,
    `Una vez por Long Rest.
Durante una escena, todo el equipo aliado hasta Tier 3 en Very Far gana Experimental Proficiency.
**Fallo:** el Keeper gana 3 Fear. Quien use tecnología afectada hace una Knowledge (Tech) Reaction Roll DC 15; si falla, un dispositivo en uso se apaga la escena (o hasta que una Action y Knowledge (Tech) DC 15 lo restauren). Los dispositivos desatendidos se apagan la escena.`,
  ],
  'Digital Apotheosis': [
    `Once per campaign · culmination of a Personal Arc. Takes 10 uninterrupted minutes. Needs the whole table's consent; the Keeper discusses it first.
**Success:** your mind moves for good into a Tier 5 AI form agreed with the Keeper: interface with any system in the star system as a movement action, Experimental Proficiency with all Tech, immune to Physical damage in digital form. Your body stays dormant: it can't act and remains vulnerable.
**Failure:** choose one unlocked Domain: its Powers are unavailable until you complete a declared personal mission lasting a story arc. Costs stay paid.`,
    `Una vez por campaña · culminación de un Personal Arc. Requiere 10 minutos sin interrupción y el consentimiento de toda la mesa; el Keeper lo discute antes.
**Éxito:** tu mente pasa para siempre a una forma de IA Tier 5 pactada con el Keeper: conectas con cualquier sistema del sistema estelar como movimiento, Experimental Proficiency con toda la Tech e inmunidad al daño Physical en forma digital. Tu cuerpo queda latente: no actúa y sigue siendo vulnerable.
**Fallo:** elige un Domain desbloqueado: sus Powers no están disponibles hasta cumplir una misión personal declarada que dure un arco. Los costes quedan pagados.`,
  ],
  'Precursor Protocol': [
    `Once per story arc.
One Precursor (TT4) device or installation in Very Far range permanently regains its printed primary function (if unknown, the Keeper names it before the Roll). Nothing new: no extra function or independent action unless its entry grants it.
**Failure:** backfire: a ship there loses 3 Hull directly; otherwise the place takes severe structural damage, established before the Roll.`,
    `Una vez por arco.
Un dispositivo o instalación Precursor (TT4) en Very Far recupera para siempre su función principal impresa (si no se conoce, el Keeper la dice antes de tirar). Nada nuevo: ni funciones extra ni actuar por sí mismo salvo que su entrada lo permita.
**Fallo:** rebota: una nave allí pierde 3 Hull directo; si no, el lugar sufre graves daños estructurales, fijados antes de tirar.`,
  ],
  'Quantum Command Hub': [
    `Once per long rest.
For one scene, a secure instant network spans three star systems: allies on it have Advantage on Knowledge rolls.
**Failure:** the opening ping reveals your location to every hostile in those systems.`,
    `Una vez por Long Rest.
Durante una escena, una red segura e instantánea abarca tres sistemas estelares: los aliados conectados tienen Advantage en Knowledge.
**Fallo:** el primer ping revela tu posición a todos los hostiles de esos sistemas.`,
  ],
  'Architect of Matter': [
    `Mythic · once per campaign.
A Long-Term Project (12-clock) to build one permanent Tier 5 Asset (orbital station, city dome…). Starting it costs 5 Hope and 5 Stress.
**Failure:** the project collapses: you take 3d12 damage and lose 1 Knowledge permanently.`,
    `Mythic · una vez por campaña.
Un Long-Term Project (reloj de 12) para construir un Asset Tier 5 permanente (estación orbital, cúpula urbana…). Empezarlo cuesta 5 Hope y 5 Stress.
**Fallo:** el proyecto se derrumba: recibes 3d12 de daño y pierdes 1 de Knowledge para siempre.`,
  ],
  'Cosmic Engineer': [
    `Mythic · once per campaign.
**Success:** merge one organic and one digital being, both willing, into a composite. A PC needs their player's consent; if a PC is involved it is a campaign event with the Keeper and the affected players, and the result is rebuilt under normal creation and advancement rules (sheets are never added). Its Domain access never exceeds its Class limit. Its player raises one Trait by +2 (max +5).
**Failure:** unstable: you have Disadvantage on all rolls for 1d6 days and the composite dissolves.`,
    `Mythic · una vez por campaña.
**Éxito:** fusionas un ser orgánico y uno digital, ambos dispuestos, en un compuesto. Un PC necesita el consentimiento de su jugador; si interviene un PC es un evento de campaña con el Keeper y los jugadores afectados, y el resultado se rehace con las reglas normales de creación y avance (nunca se suman fichas). Su acceso a Domains no supera el límite de su Class. Su jugador sube un Trait +2 (máx. +5).
**Fallo:** inestable: Disadvantage en todas las tiradas durante 1d6 días y el compuesto se disuelve.`,
  ],
};
