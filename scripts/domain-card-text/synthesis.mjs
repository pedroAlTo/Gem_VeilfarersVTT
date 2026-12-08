// Synthesis: card text in plain instructions, English and Spanish (rule terms stay in English).
export default {
  'Biological Scan': [
    `Touch a living creature: learn its current/max HP and active physical conditions.
**Success:** also detect diseases, toxins and cybernetics.`,
    `Tocas a una criatura viva: sabes sus HP actuales/máximos y sus condiciones físicas activas.
**Éxito:** detectas además enfermedades, toxinas y cibernética.`,
  ],
  'Environmental Adaptation': [
    `For 1 hour, immune to the harmful physical effects of vacuum, extreme temperature, toxicity or ambient radiation.`,
    `Durante 1 hora, inmune a los efectos físicos dañinos del vacío, la temperatura extrema, la toxicidad o la radiación ambiental.`,
  ],
  'Rapid Regeneration': [
    `**Trigger:** you or an ally in Very Close range takes HP damage.
The target recovers 1 HP now. Roll 1d4: for that many more turns, it recovers 1 HP at the start of its turn.
On a natural 4, it also clears 1 Stress now.`,
    `**Disparador:** tú o un aliado en Very Close recibís daño de HP.
El objetivo recupera 1 HP ya. Tira 1d4: durante ese número de turnos más, recupera 1 HP al empezar su turno.
Con un 4 natural, además limpia 1 Stress ya.`,
  ],
  'Ecosystem Analysis': [
    `Spend 10 minutes attuning to a Very Far area. For 24 hours, Advantage on Instinct Rolls for survival, navigation and tracking there.`,
    `Dedicas 10 minutos a sintonizar con un área Very Far. Durante 24 horas, Advantage en Instinct para supervivencia, orientación y rastreo allí.`,
  ],
  'Symbiotic Bond': [
    `A willing ally in Close range: telepathic link for 1 hour.
Once during it, when one of you spends Hope (or Effort on a Domain Power), the other has Advantage on their next roll.`,
    `Un aliado dispuesto en Close: enlace telepático durante 1 hora.
Una vez en ese tiempo, cuando uno gasta Hope (o Effort en un Domain Power), el otro tiene Advantage en su siguiente tirada.`,
  ],
  'Hostile Environment Mastery': [
    `**Success:** a Close-range zone with a safe environment (breathable, mild, no radiation) for 8 hours, for up to 10 people.
**With Hope:** it also provides basic food, like a Wealth Tier 1 Asset.`,
    `**Éxito:** una zona de alcance Close con entorno seguro (respirable, templado, sin radiación) durante 8 horas, para hasta 10 personas.
**Con Hope:** además da alimento básico, como un Asset de Wealth Tier 1.`,
  ],
  'Symbiotic Bloom': [
    `**Success:** for one scene, take one adaptation of the local dominant lifeform. **With Hope:** two.
**Apex Predator:** unarmed strikes deal Proficiency×d6 Void; Resistance to Cold.
**Aquatic Symbiote:** breathe and move freely in any liquid; Resistance to Fire.
**Lithoderm:** 2 temporary Armor Slots and Resistance to Physical; moving one range band takes your Action.
**Sky-Adapted:** hovering flight and +2 Evasion; Resistance to Lightning.`,
    `**Éxito:** durante una escena adoptas una adaptación de la forma de vida dominante del lugar. **Con Hope:** dos.
**Apex Predator:** tus golpes sin armas hacen Proficiency×d6 Void; Resistance a Cold.
**Aquatic Symbiote:** respiras y te mueves sin trabas en cualquier líquido; Resistance a Fire.
**Lithoderm:** 2 Armor Slots temporales y Resistance a Physical; moverte una banda te cuesta la Action.
**Sky-Adapted:** vuelo flotante y +2 Evasion; Resistance a Lightning.`,
  ],
  'Adaptive Evolution': [
    `**Success:** for 1 hour, choose two: unarmed attacks deal Proficiency×d8 Void · +2 Instinct · +1 Evasion · remove 1 ongoing Condition.
**With Hope:** lasts 24 hours or until a Long Rest.`,
    `**Éxito:** durante 1 hora, elige dos: ataques sin armas de Proficiency×d8 Void · +2 Instinct · +1 Evasion · quitas 1 Condition en curso.
**Con Hope:** dura 24 horas o hasta un Long Rest.`,
  ],
  'Bio-Integration': [
    `**Success:** merge one Tier 1-3 item with you or a willing ally for 1 scene: interface with it by touch, and as an action heal it 1d6 HP.
**Failure:** the body rejects it: 1 HP of direct Physical damage and 1 Stress.`,
    `**Éxito:** fusionas un objeto Tier 1-3 contigo o con un aliado dispuesto durante 1 escena: lo manejas al tacto y, como acción, le curas 1d6 HP.
**Fallo:** el cuerpo lo rechaza: 1 HP de daño Physical directo y 1 Stress.`,
  ],
  'Cellular Reconstruction': [
    `Choose a mode.
**Focused (1 Hope):** a creature you touch recovers Proficiency×d10 HP and clears 1 Stress (if Dying, stabilise it first). With Hope: +Proficiency×d4 HP.
**Distributed (2 Hope):** up to three creatures in Close range recover Proficiency×d6 HP each. With Hope: each also clears 1 Stress.
**Failure:** no effect; the cost stays spent.`,
    `Elige un modo.
**Focused (1 Hope):** una criatura que tocas recupera Proficiency×d10 HP y limpia 1 Stress (si está Dying, primero se estabiliza). Con Hope: +Proficiency×d4 HP.
**Distributed (2 Hope):** hasta tres criaturas en Close recuperan Proficiency×d6 HP cada una. Con Hope: cada una limpia además 1 Stress.
**Fallo:** sin efecto; el coste queda gastado.`,
  ],
  'Terraforming Genesis': [
    `Make a 100 m radius area permanently habitable for Class IV humanoids. Define the environment with the Keeper first.
Each session devoted to it, Knowledge DC 15: Critical or Success with Hope 2 segments · Success with Fear 1 (+Fear) · Failure with Hope 0 · Failure with Fear 0 (+Fear) and pay 1 Stress of maintenance again before the next attempt.
**Done:** the area is transformed. Maintenance: 1 Stress per day; after three unpaid days in a row it starts to revert over several weeks.`,
    `Haces habitable para siempre un área de 100 m de radio para humanoides Class IV. Define antes el entorno con el Keeper.
Cada sesión dedicada, Knowledge DC 15: Critical o Success with Hope 2 segmentos · Success with Fear 1 (+Fear) · Failure with Hope 0 · Failure with Fear 0 (+Fear) y vuelves a pagar 1 Stress de mantenimiento antes del siguiente intento.
**Terminado:** el área queda transformada. Mantenimiento: 1 Stress al día; tras tres días seguidos sin pagar empieza a revertir, en varias semanas.`,
  ],
  'Ecosystem Creation': [
    `Create a Biosphere Zone of 1 km radius: agricultural, medicinal or bio-industrial (define it with the Keeper).
Each active session, Instinct DC 15: Success 1 segment · Success with Hope 2.
**Done:** each week it produces Wealth Tier 3 Assets (rare resources, medicine). Maintenance: 1 Stress per week.
With Hope on the final roll: self-sustaining, no maintenance while free of major outside disruption.`,
    `Creas una Biosphere Zone de 1 km de radio: agrícola, medicinal o bioindustrial (defínela con el Keeper).
Cada sesión activa, Instinct DC 15: Success 1 segmento · Success with Hope 2.
**Terminado:** cada semana produce Assets de Wealth Tier 3 (recursos raros, medicinas). Mantenimiento: 1 Stress por semana.
Con Hope en la última tirada: se mantiene sola, sin mantenimiento mientras no sufra una perturbación externa grave.`,
  ],
  'Metamorphic Mastery': [
    `**Success:** for 1 hour, become any non-unique creature of similar size (Tier 2 or lower) and gain one of its key Ancestry Gifts or creature features.
**Failure:** an awkward hybrid (the player describes it) for 1d6 hours: Disadvantage on all Rolls, no creature feature.`,
    `**Éxito:** durante 1 hora te conviertes en cualquier criatura no única de tamaño parecido (Tier 2 o menos) y ganas uno de sus Ancestry Gifts o rasgos clave.
**Fallo:** un híbrido torpe (lo describe el jugador) durante 1d6 horas: Disadvantage en todas las tiradas y sin rasgo de criatura.`,
  ],
  'Biomorphic Arsenal': [
    `Once per session.
**Success:** for one scene, choose two:
**Bone Shards:** ranged attack (Far), Proficiency×d12 Physical.
**Carapace Plating:** 2 temporary Armor Slots and Resistance to Physical.
**Toxin Glands:** unarmed hits leave the target Weakened (Strength Reaction Roll DC 15 ends it).
**Failure:** stuck in a painful hybrid form for 1d4 rounds: Disadvantage on all rolls.`,
    `Una vez por sesión.
**Éxito:** durante una escena, elige dos:
**Bone Shards:** ataque a distancia (Far), Proficiency×d12 Physical.
**Carapace Plating:** 2 Armor Slots temporales y Resistance a Physical.
**Toxin Glands:** tus golpes sin armas dejan Weakened (lo termina una Strength Reaction Roll DC 15).
**Fallo:** atrapado en un híbrido doloroso durante 1d4 rounds: Disadvantage en todas las tiradas.`,
  ],
  'Hivemind Convergence': [
    `Once per session.
**Success:** merge up to 6 willing creatures for one scene: each has Advantage on Rolls to Help, and the group shares a pool of 1d6 temporary HP (marked before their own HP).
**Failure:** no merge; each target marks 1 Stress and is Dazed. Nobody loses identity, memory or control.`,
    `Una vez por sesión.
**Éxito:** unes hasta 6 criaturas dispuestas durante una escena: cada una tiene Advantage al hacer Help, y el grupo comparte una reserva de 1d6 HP temporales (se marcan antes que sus HP).
**Fallo:** no hay fusión; cada objetivo marca 1 Stress y queda Dazed. Nadie pierde identidad, memoria ni control.`,
  ],
  'Bio-Weapon Architect': [
    `Design a plague or bio-weapon as a Tier 5 Artifact. Agree with the Keeper its vectors, targets, effects and cure first. Materials: 25 Credits (WT5).
Each Downtime phase, Knowledge DC 20: Success 1 segment.
**Done:** it exists and works as agreed.
**Failure on the final roll:** permanent vulnerability: Disadvantage against disease and toxins until a medical specialist (e.g. Engineer with Medical Technician Mastery) treats you over a full story arc.`,
    `Diseñas una plaga o arma biológica como Artifact Tier 5. Pacta antes con el Keeper vectores, objetivos, efectos y cura. Materiales: 25 Credits (WT5).
Cada fase de Downtime, Knowledge DC 20: Success 1 segmento.
**Terminado:** existe y funciona según lo pactado.
**Fallo en la última tirada:** vulnerabilidad permanente: Disadvantage contra enfermedades y toxinas hasta que un especialista médico (p. ej. Engineer con Medical Technician Mastery) te trate durante un arco entero.`,
  ],
  'Local Life Web': [
    `Once per long rest.
**Success:** link up to 20 willing organic creatures in Very Far range for one month. Each marks 1 HP at the end of each week.
When a participant would mark HP, halve it (round down, min 1) and another participant of the group's choice marks 1 HP.
Anyone can leave as a free effect on their Spotlight.
**Failure:** no network; each target marks 1 HP.`,
    `Una vez por Long Rest.
**Éxito:** enlazas hasta 20 criaturas orgánicas dispuestas en Very Far durante un mes. Cada una marca 1 HP al final de cada semana.
Cuando un participante fuera a marcar HP, se reduce a la mitad (hacia abajo, mín. 1) y otro participante que elija el grupo marca 1 HP.
Cualquiera puede salir como efecto gratuito en su Spotlight.
**Fallo:** no hay red; cada objetivo marca 1 HP.`,
  ],
  'Genesis Protocol': [
    `Once per long rest.
A Long-Term Project (8-clock) creating one sapient creature (Tier 4) or 1d4 non-sentient creatures (Tier 2).
A sapient creation is independent: it starts friendly to you, but its loyalty is its own choice; nothing compels its obedience.
**Failure on the final roll:** the creature is unstable and hostile, and attacks at once.`,
    `Una vez por Long Rest.
Un Long-Term Project (reloj de 8) que crea una criatura sapiente (Tier 4) o 1d4 criaturas no sintientes (Tier 2).
La criatura sapiente es independiente: empieza bien dispuesta hacia ti, pero su lealtad es decisión suya; nada la obliga a obedecer.
**Fallo en la última tirada:** la criatura es inestable y hostil, y ataca de inmediato.`,
  ],
  'Global Stimulus Field': [
    `Once per long rest.
**Success:** for one round, all allies have Advantage on all rolls and recover 1 Stress and 1 HP; all adversaries have Disadvantage on all rolls.
**Failure:** your max Stress drops by 1 for 1d4 days.`,
    `Una vez por Long Rest.
**Éxito:** durante un round, todos los aliados tienen Advantage en todas las tiradas y recuperan 1 Stress y 1 HP; todos los adversarios tienen Disadvantage en todas las tiradas.
**Fallo:** tu Stress máximo baja 1 durante 1d4 días.`,
  ],
  'Cosmic Synthesis': [
    `Mythic · once per campaign.
**Success:** for 1 year, all willing life (biological, tech, cosmic) in a star system gains +1 Instinct and +1 Knowledge.
**Failure:** Disadvantage on all rolls for 1d6 days and you lose 1 max HP permanently.`,
    `Mythic · una vez por campaña.
**Éxito:** durante 1 año, toda la vida dispuesta (biológica, tecnológica, cósmica) de un sistema estelar gana +1 Instinct y +1 Knowledge.
**Fallo:** Disadvantage en todas las tiradas durante 1d6 días y pierdes 1 HP máximo para siempre.`,
  ],
  'Universal Life Force': [
    `Mythic · once per session. Choose a target in Very Far range and a mode before rolling.
**Restore:** success clears all its marked HP. Failure: you take 4d12 Void (normal Thresholds).
**Unmake:** success deals 4d12 Void to it; it can't spend Armor Slots on that hit (Thresholds, Dying and Death Move stay normal). Failure: you take that 4d12 Void instead.
On any failure the Keeper gains 4 Fear. Matching dice are a Critical Success in the chosen mode.`,
    `Mythic · una vez por sesión. Elige un objetivo en Very Far y un modo antes de tirar.
**Restore:** con éxito limpia todos sus HP marcados. Con fallo: recibes 4d12 Void (Thresholds normales).
**Unmake:** con éxito le haces 4d12 Void; no puede gastar Armor Slots contra ese golpe (Thresholds, Dying y Death Move siguen normales). Con fallo: esos 4d12 Void los recibes tú.
En cualquier fallo el Keeper gana 4 Fear. Los dobles son Critical Success en el modo elegido.`,
  ],
};
