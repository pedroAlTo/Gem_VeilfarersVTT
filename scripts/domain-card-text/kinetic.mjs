// Kinetic: card text in plain instructions, English and Spanish (rule terms stay in English).
export default {
  'Force Shield': [
    `**Trigger:** you or an ally in Very Close range is hit by an attack.
+3 Evasion against that attack. If it misses thanks to this, the attacker takes Proficiency×d4 Physical (Kinetic).`,
    `**Disparador:** a ti o a un aliado en Very Close os alcanza un ataque.
+3 Evasion contra ese ataque. Si falla gracias a esto, el atacante recibe Proficiency×d4 Physical (Kinetic).`,
  ],
  'Kinetic Blast': [
    `Use it on a melee attack. **Hit:** Weapon Damage + Strength + 1d8 Physical (Kinetic).
**Empower:** up to 2 more Hope when striking; each adds Proficiency×d6 Physical (Kinetic).
**Ballistic Impact:** on Overkill, push the target one range band away; if it hits something solid, it falls Prone.`,
    `Úsalo en un ataque cuerpo a cuerpo. **Impacto:** Weapon Damage + Strength + 1d8 Physical (Kinetic).
**Empower:** hasta 2 Hope más al golpear; cada uno suma Proficiency×d6 Physical (Kinetic).
**Ballistic Impact:** si hay Overkill, empujas al objetivo una banda; si choca contra algo sólido, cae Prone.`,
  ],
  'Precision Strike': [
    `Ranged attack on one target in Close range. **Success:** Proficiency×d8 Physical (Kinetic).
**Tier 2+:** range Far; ignores ordinary cover (never Total Cover). With Hope, the target can't take Reactions until the end of its next Spotlight.`,
    `Ataque a distancia contra un objetivo en Close. **Éxito:** Proficiency×d8 Physical (Kinetic).
**Tier 2+:** alcance Far; ignora la cobertura normal (nunca Total Cover). Con Hope, el objetivo no puede hacer Reactions hasta el final de su siguiente Spotlight.`,
  ],
  'Impact Absorption': [
    `**Trigger:** you take Physical damage.
Reduce it by Proficiency×d6 + 2. On your next Spotlight, add the amount absorbed to one attack's damage, or move one extra range band.`,
    `**Disparador:** recibes daño Physical.
Lo reduces en Proficiency×d6 + 2. En tu siguiente Spotlight, sumas lo absorbido al daño de un ataque, o te mueves una banda más.`,
  ],
  'Kinetic Barrier': [
    `For the scene: +1 Evasion and a field with charges equal to your Proficiency. Field Die: d6 at Tier 1, d8 at Tier 2, d10 at Tier 3.
When a hit would damage you, roll Proficiency Field Dice and subtract the total from the damage before Thresholds (step 1 of damage). Each natural 1 spends a charge. The number of dice never drops.
Any excess damage resolves normally. With no charges left, the field fades after that hit.`,
    `Durante la escena: +1 Evasion y un campo con cargas iguales a tu Proficiency. Field Die: d6 en Tier 1, d8 en Tier 2, d10 en Tier 3.
Cuando un impacto vaya a dañarte, tira tantos Field Dice como tu Proficiency y resta el total al daño antes de los Thresholds (paso 1 del daño). Cada 1 natural gasta una carga. El número de dados nunca baja.
El daño sobrante se resuelve con normalidad. Sin cargas, el campo se disipa tras ese impacto.`,
  ],
  'Protective Dome': [
    `**Success:** a dome over a Very Close zone for 10 minutes (Major 6 / Severe 10, 10 HP). Those inside get +2 Evasion; area attacks from outside are blocked. An enemy trying to enter makes a Strength Reaction Roll DC 15; on failure it stays out.
**With Hope:** everyone inside clears 1 HP at the end of each round.`,
    `**Éxito:** una cúpula sobre una zona Very Close durante 10 minutos (Major 6 / Severe 10, 10 HP). Dentro, +2 Evasion; bloquea los ataques de área desde fuera. Un enemigo que intente entrar hace una Strength Reaction Roll DC 15; si falla, se queda fuera.
**Con Hope:** todos los de dentro limpian 1 HP al final de cada round.`,
  ],
  'Velocity Surge': [
    `**Success:** for one scene, +2 on Agility Rolls, one extra range band of movement in each Spotlight, and move through enemy spaces without provoking attacks.
**With Hope:** Advantage on your next Agility Reaction Roll this scene.`,
    `**Éxito:** durante una escena, +2 en Agility, una banda extra de movimiento en cada Spotlight y atraviesas a los enemigos sin provocar ataques.
**Con Hope:** Advantage en tu siguiente Agility Reaction Roll de la escena.`,
  ],
  "Guardian's Aegis": [
    `**Success:** for one scene, protect up to 3 allies in Close range: when one would take damage, use your Reaction to take half of it instead. +1 Evasion per protected ally.
**With Hope:** after marking HP from an intercepted hit, make a free Strength attack on a creature in Close range in that same Reaction; on a hit it takes Physical (Kinetic) equal to the raw damage you absorbed (before your Thresholds and Armor Slots).`,
    `**Éxito:** durante una escena proteges a hasta 3 aliados en Close: cuando uno vaya a recibir daño, con tu Reaction recibes tú la mitad. +1 Evasion por aliado protegido.
**Con Hope:** tras marcar HP por un golpe interceptado, haces un ataque de Strength gratis a una criatura en Close en esa misma Reaction; si impacta, recibe Physical (Kinetic) igual al daño bruto que absorbiste (antes de tus Thresholds y Armor Slots).`,
  ],
  'Tactical Overwatch': [
    `**Trigger:** an ally in Close range is targeted by an attack.
They gain +2 Evasion and 2 temporary Armor Slots until the start of your next Spotlight.`,
    `**Disparador:** un aliado en Close es objetivo de un ataque.
Gana +2 Evasion y 2 Armor Slots temporales hasta el inicio de tu siguiente Spotlight.`,
  ],
  'Kinetic Mastery': [
    `**Success:** for one scene, choose one: walk on walls and ceilings, OR immunity to forced movement and fall damage.
**With Hope:** all allies in Close range get it too.`,
    `**Éxito:** durante una escena, elige uno: caminar por paredes y techos, O inmunidad al movimiento forzado y al daño por caída.
**Con Hope:** también todos los aliados en Close.`,
  ],
  'Shockwave Pulse': [
    `**Success:** a pulse across Close range. Choose one:
**Protective:** all allies get +2 Evasion for 1 round and clear 1d4 HP.
**Offensive:** all enemies take Proficiency×d12 Physical (Kinetic) and fall Prone.
**With Hope:** both.`,
    `**Éxito:** un pulso en todo el alcance Close. Elige uno:
**Protective:** todos los aliados ganan +2 Evasion 1 round y limpian 1d4 HP.
**Offensive:** todos los enemigos reciben Proficiency×d12 Physical (Kinetic) y caen Prone.
**Con Hope:** ambos.`,
  ],
  'Energy Cascade': [
    `**Success:** for 1 minute, all enemies in Far range: at the start of each round, each makes an Agility Reaction Roll DC 15; on failure it takes Proficiency×d8 Physical (Kinetic) and is pushed one range band away. +1 damage each round (cumulative).
**Failure:** the cascade hits you and your allies instead.`,
    `**Éxito:** durante 1 minuto, todos los enemigos en Far: al empezar cada round, cada uno hace una Agility Reaction Roll DC 15; si falla, recibe Proficiency×d8 Physical (Kinetic) y es empujado una banda. +1 al daño cada round (acumulativo).
**Fallo:** la cascada os golpea a ti y a tus aliados.`,
  ],
  'Force Fortress': [
    `**Success:** a fortress that gives Total Cover for 1 hour (Major 6 / Severe 10, 50 HP, Evasion 18).
**Failure:** it collapses at once: 1d8 damage to those inside.`,
    `**Éxito:** una fortaleza que da Total Cover durante 1 hora (Major 6 / Severe 10, 50 HP, Evasion 18).
**Fallo:** se derrumba al instante: 1d8 de daño a los de dentro.`,
  ],
  'Orbital Lance': [
    `Once per session.
**Success:** an orbital strike on a point in Very Far range (never a moving ship): 4d10 Physical (Kinetic) across a Very Close zone, ignoring ordinary cover.
**Failure:** roll d8 for direction and 1d4 for range bands; it lands there (only hitting who was already in that zone). Your ship also loses 1 Hull directly (with no ship, the place takes equivalent structural damage).`,
    `Una vez por sesión.
**Éxito:** un ataque orbital sobre un punto en Very Far (nunca una nave en movimiento): 4d10 Physical (Kinetic) en una zona Very Close, ignorando la cobertura normal.
**Fallo:** tira d8 para la dirección y 1d4 para las bandas; cae allí (solo alcanza a quien ya estaba en esa zona). Además tu nave pierde 1 Hull directo (sin nave, el lugar sufre un daño estructural equivalente).`,
  ],
  'Temporal Freeze': [
    `Once per session. Control momentum in Close range for one round; choose a mode.
**Stop:** loose moving objects halt. Each creature you name makes a Strength Reaction Roll DC 20; on failure it can't move on its next Spotlight. A PC only with consent.
**Accelerate:** up to 3 willing creatures or loose objects: each creature moves one range band now (free); each object moves one band where you choose.
**Failure:** you are Stunned for 1 round and mark 2 Stress.`,
    `Una vez por sesión. Controlas la inercia en Close durante un round; elige un modo.
**Stop:** los objetos sueltos en movimiento se detienen. Cada criatura que nombres hace una Strength Reaction Roll DC 20; si falla, no puede moverse en su siguiente Spotlight. Un PC solo con consentimiento.
**Accelerate:** hasta 3 criaturas dispuestas u objetos sueltos: cada criatura se mueve ya una banda (gratis); cada objeto se mueve una banda hacia donde elijas.
**Fallo:** quedas Stunned 1 round y marcas 2 Stress.`,
  ],
  'Singularity Well': [
    `Once per session.
**Success:** for 1 hour, control gravity across Far range: high or low gravity zones (Disadvantage or Advantage on movement Rolls) or anti-gravity flight.
**Failure:** Disadvantage on Agility for 1d6 days or until a Long Rest spent recalibrating.`,
    `Una vez por sesión.
**Éxito:** durante 1 hora controlas la gravedad en todo Far: zonas de gravedad alta o baja (Disadvantage o Advantage al moverse) o vuelo antigravedad.
**Fallo:** Disadvantage en Agility durante 1d6 días o hasta un Long Rest dedicado a recalibrarte.`,
  ],
  'Tactical Aegis': [
    `Once per long rest.
**Success:** a barrier around a starship or settlement (Tier 5 Asset) for one scene: Major 6 / Severe 10, 100 HP. It takes every attack aimed at the target first (full damage, naval Mount Rating included); the target takes nothing while it stands. At 0 HP it collapses.
**Failure:** the target is Vulnerable for 1 round.`,
    `Una vez por Long Rest.
**Éxito:** una barrera alrededor de una nave o asentamiento (Asset Tier 5) durante una escena: Major 6 / Severe 10, 100 HP. Recibe primero todos los ataques dirigidos al objetivo (daño completo, Mount Rating naval incluido); el objetivo no recibe nada mientras aguante. A 0 HP se derrumba.
**Fallo:** el objetivo queda Vulnerable 1 round.`,
  ],
  'Asteroid Redirect': [
    `Once per long rest.
**Success:** hurl a small asteroid field at a Tier 3-4 ship: it loses 3 Hull directly.
**Failure:** your own ship loses 3 Hull directly.`,
    `Una vez por Long Rest.
**Éxito:** lanzas un pequeño campo de asteroides contra una nave Tier 3-4: pierde 3 Hull directo.
**Fallo:** es tu nave la que pierde 3 Hull directo.`,
  ],
  'Indomitable Bastion': [
    `Once per long rest.
**Success:** a fortress that gives Total Cover for 1 hour (Major 6 / Severe 10, 150 HP, Evasion 18).
**Failure:** it collapses: 3d12 Physical (Kinetic) to everyone inside.`,
    `Una vez por Long Rest.
**Éxito:** una fortaleza que da Total Cover durante 1 hora (Major 6 / Severe 10, 150 HP, Evasion 18).
**Fallo:** se derrumba: 3d12 Physical (Kinetic) a todos los de dentro.`,
  ],
  'Absolute Command': [
    `Mythic · once per campaign.
**Success:** for one week, apply the Massive or Stunning feature to any weapon damage roll.
**Failure:** Disadvantage on Agility and movement rolls until you complete a mythic quest (about a story arc).`,
    `Mythic · una vez por campaña.
**Éxito:** durante una semana, aplicas la feature Massive o Stunning a cualquier tirada de daño de arma.
**Fallo:** Disadvantage en Agility y movimiento hasta completar una búsqueda mítica (un arco, aprox.).`,
  ],
  'Force Incarnate': [
    `Mythic · once per campaign.
**Success:** until your next Long Rest you are pure kinetic energy: Immune to Physical damage, and once in each Spotlight Teleport up to Far range (free). You can't use gear that needs hands.
At the start of each later Long Rest you may pay 3 Hope + 1 Stress to extend it to the next. Once it ends, it can't be used again this campaign.
**Failure:** take 4d12 Physical (normal Thresholds), the Keeper gains 4 Fear, and the Power is lost for the campaign.`,
    `Mythic · una vez por campaña.
**Éxito:** hasta tu próximo Long Rest eres energía cinética pura: Immune al daño Physical y, una vez en cada Spotlight, Teleport hasta Far (gratis). No puedes usar equipo que requiera manos.
Al empezar cada Long Rest posterior puedes pagar 3 Hope + 1 Stress para prolongarlo hasta el siguiente. Cuando termina, no se puede volver a usar en la campaña.
**Fallo:** recibes 4d12 Physical (Thresholds normales), el Keeper gana 4 Fear y pierdes el Power para la campaña.`,
  ],
};
