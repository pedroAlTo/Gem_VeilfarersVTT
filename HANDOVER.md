# HANDOVER & REGISTRO DE DECISIONES DE DISEÑO — VEILFARERS VTT

> **IMPORTANTE PARA TODOS LOS AGENTES Y DESARROLLADORES:**  
> Este documento contiene las decisiones de diseño arquitectónicas y de experiencia de usuario (UX) tomadas y consolidadas para el proyecto Veilfarers VTT.  
> **REGLA ABSOLUTA:** Antes de realizar cualquier modificación, consulta este documento. **ESTÁ ESTRICTAMENTE PROHIBIDO revertir, contradecir o ignorar cualquiera de estas decisiones.**

---

## 1. Entrada Libre de Jugadores (Sin selección obligatoria de personaje)
- **Decisión:** Un jugador **PUEDE entrar a cualquier sala o partida táctica sin tener que elegir, reclamar o crear un personaje previamente**.
- **Comportamiento en la mesa:**
  - El jugador entra directamente a la mesa táctica. Si no tiene un personaje vinculado, entra en modo espectador/jugador sin token asignado.
  - **El Keeper puede asignarle cualquier token** de la escena o la tripulación directamente desde el Roster, el Keeper HUD o el menú de Salas.
  - **Roster (petición del usuario):** cada tarjeta muestra el jugador que la controla; el Keeper lo cambia ahí mismo con un desplegable (un jugador por personaje; un dron con Neural Network Control abre la ventana de control compartido). El botón 📄 abre la ventana del token (ficha, controles y ajustes) sin buscarlo en el mapa. Los jugadores solo ven quién lo controla.
  - **Combate naval:** al «Asignar puestos», bajo cada puesto ocupado hay un desplegable 🎮 con el jugador de ese personaje (lo mismo que en el Roster), porque en la escena naval los personajes no están en el mapa.
  - En cuanto el Keeper le asigna un token, el cliente del jugador recibe la asignación en tiempo real, se centra la cámara en su token y se despliega su HUD de jugador.
- **Prohibiciones estrictas:**
  - **CERO bloqueos:** NUNCA bloquear el botón de entrada a la mesa con `alert()` o validaciones que exijan tener un personaje seleccionado (`lobbyGateway.js`, `roomUI.js`, `sessionLobby.js`).
  - **CERO popups intrusivos:** NUNCA desplegar de forma automática modales de selección o reclamación de personaje (`openClaimCharacterModal()`) al conectarse a una sesión (`networkManager.js`). Reclamar o importar es una acción voluntaria accesible desde los botones del menú, nunca una interrupción forzada.

---

## 2. Herramienta Unificada de Dibujar y Borrar
- **Decisión:** Las herramientas de **Dibujo Libre** y **Borrador de Trazos** van **UNIFICADAS en un único botón** en la barra de herramientas lateral izquierda (`#btn_tool_draw`).
- **Comportamiento:**
  - Al pulsar el botón de Dibujo, se despliega el flyout de opciones donde el usuario puede alternar entre los modos:  
    `[ ✏️ Dibujar ]  [ 🧹 Borrar ]`
  - Incluye selector de color (`vf-color-picker`), grosores (Fino, Medio, Grueso) y el interruptor de modo.
- **Prohibiciones estrictas:**
  - **NUNCA separar Dibujar y Borrar en dos botones distintos** en la barra lateral.

---

## 3. Callout Dorado Estructurado de Tiradas de Dados 3D
- **Decisión:** El callout flotante dorado que aparece tras lanzar dados 3D debe mostrar única y exclusivamente datos verídicos y estructurados de la tirada, manteniendo estrictamente el formato visual elegante original (marco dorado translúcido con desenfoque).
- **Jerarquía y diseño visual consolidado (Cero encabezados redundantes):**
  1. **Línea superior (Kicker dorado `11.5px` uppercase):** Quién ha hecho la tirada (Nombre del jugador, ej. `KEEPER`, `PEDRO`).
  2. **Identidad del actuante (`13.5px` bold):** Nombre del personaje o adversario (+ habilidad si aplica, ej. `Capt. Jonathan Harker · Finesse` u `Operativo`). Si la habilidad es una notación de dado (ej. `1d10`), se mueve al pie técnico.
  3. **Tipo de resultado bien visible (`17px` bold uppercase destacado con resplandor):** Estado de la tirada (*FAILURE WITH FEAR*, *SUCCESS WITH HOPE*, *CRITICAL SUCCESS*, *WITH FEAR*, *WITH HOPE*, etc.) coloreado según Hope (`#fde68a`), Fear (`#d8b4fe`) o Crítico (`#ffffff` con halo dorado).
  4. **Número enorme que ha salido (`38px` tabular monospace):** Total numérico destacado junto al desglose de Dualidad (`HOPE 3 < FEAR 8` con números grandes).
  5. **Pie técnico (`9px` monospace `#64748b`):** Más pequeño, el tipo de dado y modificadores reales aplicados (ej. `1d10 · Mod: Ninguno` o `2d12 + 2 · Hope [3] + Fear [8]`).
- **Prohibiciones estrictas:**
  - **CERO encabezados de formulario repetitivos:** NUNCA mostrar etiquetas como `"NOMBRE DEL JUGADOR:"`, `"NOMBRE DEL TOKEN:"`, `"HABILIDAD:"`, `"RESULTADO:"`, `"MODIFICADORES APLICADOS:"`. La información debe fluir de forma directa y elegante.
  - **NUNCA mostrar el rótulo ficticio `"TACTICAL SOLUTION"`** ni telemetría inventada (`"VECTOR TELEMETRY LOCKED"`, `Q-FLUX`, etc.).
  - **NUNCA mostrar badges residuales flotantes de fear** (`#vf-shared-fear-badge`).

---

## 4. Ficha de Personaje Ultra-Condensada (Dossier)
- **Decisión:** El modal de expediente táctico (Dossier) debe ser extremadamente compacto para **evitar que el usuario tenga que hacer scroll vertical para guardar cambios**.
- **Ajustes ergonómicos consolidados:**
  - Reducción de márgenes y espaciados internos (padding de 6px a 10px).
  - Encabezado compacto (avatar de 44px, tipografía ajustada).
  - Campos e inputs optimizados con altura de 28px.
  - Textarea de notas limitado a 2 filas iniciales.
  - **Pie de ficha sticky:** El pie del modal (`.dossier-actions`) está fijado permanentemente en la parte inferior (`position: sticky; bottom: 0; background: var(--bg-surface); z-index: 10;`) con el botón **`Guardar ficha`** siempre a la vista.
  - **Acceso rápido:** Botón directo `💾 Guardar ficha` integrado en la barra superior de pestañas del dossier.

---

## 5. Formato Breve de Códigos de Invitación de Salas
- **Decisión:** Los códigos de sala deben ser cortos, memorables y fáciles de compartir por chat o voz.
- **Formato obligatorio:**
  - Las primeras 3 letras del nombre de la sala (en mayúsculas, alfanumérico) + guion + 5 caracteres aleatorios.  
    *Ejemplo:* Sala `"Nave 1"` → `NAV-33F44`.
- **Compatibilidad y seguridad:**
  - Los códigos heredados largos (`VF-[A-F0-9]{32}`) deben ser aceptados sin provocar errores.
  - **NUNCA ejecutar auto-rotaciones forzadas en segundo plano** contra Firestore si las reglas remotas no han sido desplegadas por el usuario en Firebase Console.

---

## 6. Borrado Permanente de Salas por el Keeper
- **Decisión:** El Keeper propietario de una sala tiene potestad total para eliminarla definitivamente.
- **Comportamiento:**
  - Botón **`Eliminar`** (estilo peligro) en cada tarjeta de sala en "Salas que dirijo" y botón **`Eliminar sala`** dentro de la sala activa.
  - Confirmación previa mediante modal (`confirmAction`).
  - **Purgado integral en Firestore:** borra el documento `rooms/{id}`, subcolecciones (`members`, `wires`, `saves`, `chunks`), invitación (`roomInvites/{code}`) y vínculo de usuario (`users/{uid}/rooms/{id}`).
  - **Expulsión reactiva:** Los jugadores conectados son desconectados inmediatamente mediante listener de Firestore (`!snapshot.exists()`), limpiando su sesión local y mostrando la notificación *"La sala ha sido eliminada por el Keeper."*.

---

## 7. Flujo de Cierre de Sesión (Logout) al Portal Táctico
- **Decisión:** Al cerrar sesión (logout) o desconectar la cuenta, el usuario debe ser redirigido inmediatamente a la pantalla del Portal Táctico / Login.
- **Comportamiento:**
  - Se descarga la sesión remota activa.
  - Se ocultan los elementos del VTT y se muestra el portal táctico limpio (`vf-auth-screen`).

---

## 8. Precalentamiento de Dados 3D en Login
- **Decisión:** El motor 3D de dados (`VeilfarersDiceEngine`), física WASM (Cannon/Ammo), geometrías, texturas y efectos de audio deben precargarse en segundo plano mientras el usuario interactúa con la pantalla de login.
- **Propósito:** Garantizar que al entrar a la mesa el primer lanzamiento de dados sea 100% fluido y sin micro-tirones ni retrasos de carga de assets.

---

## 9. Múltiples Tokens por Jugador y Control Compartido de Drones
- **Decisión:** Un jugador **PUEDE tener varios tokens asignados simultáneamente** (por ejemplo, controlar su personaje principal y el dron de exploración, o controlar dos personajes/aliados).
- **Control compartido de drones:**
  - **EL DRON PUEDE SER CONTROLADO POR MÁS DE UN JUGADOR A LA VEZ**: los drones son recursos tácticos compartidos.
  - Al asignar un dron a un jugador, **se añade dicho jugador a la lista de controladores del dron (`controllerIds`) sin desasignar ni expulsar a los otros jugadores** que ya lo controlan.
- **Preservación de tokens asignados:**
  - **NUNCA desasignar los tokens previos de un jugador cuando el Keeper le asigne otro token adicional**.
  - Si el Keeper asigna un segundo o tercer token a un jugador, el jugador mantiene el control de todos ellos.
  - La interfaz de selección y controles de token permite al jugador conmutar libremente entre sus tokens asignados.

---

## 10. Resolución de Daño en Ataques a Tokens Objetivos
- **Decisión:** Cuando un jugador ejecuta un ataque contra otro token (un enemigo, adversario o cualquier objetivo en la escena) y resuelve el daño, **el daño debe aplicarse limpiamente al objetivo sin bloqueos de permisos**.
- **Regla de red y permisos:**
  - Para aplicar daño a un objetivo, la red **NO exige que el jugador posea el token objetivo** (los enemigos y PNJs pertenecen al Keeper).
  - La validación de permisos en red verifica que el jugador **controle el token ATACANTE** (`owns(attackerId)`).
  - El mensaje de daño táctico `APPLY_DAMAGE` se transmite al Keeper (autoridad de la sesión), quien aplica la reducción de HP y escudos al objetivo y sincroniza la escena con todos los clientes.
- **Prohibiciones estrictas:**
  - **NUNCA emitir el error `"Este token no está asignado a ti"`** al resolver daño contra un objetivo atacado desde un token propio.

---

## 11. Catálogo Canónico Integral y Umbrales Activos de Armadura
- **Decisión:** Todo el equipamiento táctico (armaduras, armas, aumentos y módulos de dron) se rige con estricta fidelidad canónica por el *Corebook* y *Rust & Steel* (ubicados en `System/`).
- **Umbrales de Daño Dinámicos (`Damage Thresholds`):**
  - Las armaduras definen obligatoriamente `majorThreshold`, `severeThreshold` y `armorSlots`.
  - Al equipar una armadura desde el inventario del token, el sistema actualiza automáticamente los umbrales del token en combate:
    $$\text{Major Threshold} = \text{Armor Major} + \text{Nivel}$$
    $$\text{Severe Threshold} = \text{Armor Severe} + \text{Nivel}$$
  - Al desequipar o sin armadura, los umbrales base son Major 2 / Severe 4 (+ Nivel), excepto especies acorazadas naturales (Kryllian, Lithian, Sintético) que tienen base Major 4 / Severe 6 (+ Nivel).
  - La resolución de daño en combate (`rulesEngine.js` y `diceRoller.js`) calcula con precisión matemática:
    - $\text{Daño} < \text{Major}$: Daño Menor (1 HP).
    - $\text{Major} \le \text{Daño} < \text{Severe}$: Daño Mayor (2 HP).
    - $\text{Daño} \ge \text{Severe}$: Daño Severo (3 HP + 1 HP por cada 10 puntos de Overkill por encima de Severe).
    - El gasto de 1 ranura de armadura reduce la severidad en 1 escalón exacto (Severe → Major → Minor → 0 HP).
- **Arsenal, Aumentos, Drones y Estados:**
  - Armas con Trait de atributo, tipo de daño (Físico, Energía, Vacío), notación de dados oficial, rangos y Burden.
  - Aumentos con slots, costes de estrés y bonos directos automáticos (+1 Armor slot, +2 HP, +1 Evasión).
  - Módulos de Dron con ranuras y soporte para `Neural Network Control` (0 slots) para mando compartido.
  - Incorporación de los 6 Estados de Personaje y Campaña canónicos (*Overwhelmed*, *Dying*, *Final*, *Long Bruise*, *Blurred*, *Burned Out*) junto a las 18 condiciones de combate.

---

## 12. Consumo de Fear en Activación de Foco en Adversarios
- **Decisión:** Cuando el Keeper activa el Foco de Combate (`hasSpotlight`) sobre un token de Adversario o PNJ hostil (`actorType === 'adversary'` o `!isPlayer`, excluyendo drones), **se consume obligatoriamente 1 punto de Miedo (Fear) del pool global del Keeper**.
- **Reglas del flujo:**
  - El Keeper debe contar con al menos 1 Fear ($\text{Fear} \ge 1$) para otorgar el foco al adversario. Si $\text{Fear} = 0$, el sistema bloquea la acción y emite una advertencia táctica.
  - Al otorgarse, se descuenta 1 Fear y se sincroniza en tiempo real con todos los clientes mediante el mensaje `FEAR_UPDATE`.
  - Los drones aliados y tokens de personajes jugadores están exentos del consumo de Miedo al recibir el foco.
- **Ampliación por el canon 12.7 (petición del usuario de ajustar la VTT al nuevo canon, 6 dic 2026):** el coste por defecto sigue siendo 1 Fear y con 0 Fear se bloquea, pero el Corebook 12.7 añade tres casos sin coste que la mesa aplica sola (`keeperSpotlightPrice` en `src/combatState.js`):
  - **Tras un fallo o una tirada con Fear** de la tirada de acción de un jugador (`map.keeperFree`), hasta que otro personaje toma el foco.
  - **Dentro del mismo bloque del Keeper** (`map.keeperBlock`): un Spotlight del Keeper es un bloque de acciones; dar el foco a otro adversario del mismo bloque no cuesta otra vez. El bloque se cierra cuando un personaje jugador toma el foco.
  - **Para cerrar la ronda**: si todos los personajes elegibles ya han tenido el foco y el Keeper ninguno, lo toma gratis.
  - Ya no hay límite de «un foco por adversario y ronda»: los personajes pueden tener el foco varias veces por ronda y la ronda es un barrido que se completa cuando todos los personajes lo han tenido y el Keeper ha tomado al menos uno (el botón «Nueva ronda ✓» lo señala).
- **Ampliación v2.68.0 (control de rondas, petición del usuario, 7 dic 2026):** la ronda termina cuando **todos los participantes** del control de rondas de la cabecera (personajes vivos + enemigos/PNJ activados por visión, por el Keeper o por el área de agro) han tenido el foco al menos una vez; el siguiente foco abre la nueva ronda solo (el Keeper también puede abrirla con «Nueva ronda ▸»). El precio del Spotlight del Keeper descrito arriba no cambia.

---

## 13. Físicas 3D de Dados, Pantalla de Entrada Simplificada, Subtítulos y Personalización de Tokens
- **Físicas Canónicas de Dados 3D y Muros Invisibles Delimitados al Mapa (@3d-dice/dice-box):**
  - Se utilizan los parámetros calibrados y estables de simulación física en `@3d-dice/dice-box` (`scale: 5.2`, `gravity: 3.6`, `mass: 1.4`, `friction: 0.95`, `restitution: 0.12`, `spinForce: 4.0`, `throwForce: 4.8`, `startingHeight: 8.0`, `settleTimeout: 9500`).
  - **Animación Completa sin Cortes:** `settleTimeout` se amplía a `9500ms`, permitiendo que los dados desaceleren y paren de forma 100% natural según la fricción y gravedad antes de que el motor resuelva la tirada, evitando cualquier corte prematuro o congelación de la animación mientras los dados continúan en movimiento.
  - **Muros Invisibles Delimitados al Mapa:** El escenario 3D (`#vf-dice3d-box`) y las paredes físicas de colisión de Ammo.js están estrictamente restringidas a las coordenadas y dimensiones de la zona táctica del mapa (`#canvas_viewport_root`). Un `ResizeObserver` reactivo recalcula las barreras invisibles ante cualquier redimensión o apertura/cierre de paneles. Los dados rebotan exclusivamente dentro del área del mapa, impidiendo que caigan o reboten sobre la barra de herramientas izquierda, la cabecera superior (Header HUD) o la barra lateral derecha.
- **Pantalla de Entrada Simplificada (Lobby Táctico):**
  - Dos botones grandes principales: `[ ◈ ENTRAR COMO JUGADOR ]` y `[ ⚡ ENTRAR COMO KEEPER ]`.
  - **Modo Jugador:** Muestra el listado de salas a las que está conectado el usuario con botón de acceso directo con 1 clic, opción para introducir código de invitación y unirse a una nueva sala, y Character Vault.
  - **Modo Keeper:** Muestra el listado de salas creadas por el Keeper con botón para abrirlas y gestionarlas, y formulario para crear una nueva sala/campaña con nombre.
  - **Proceso de Login Seguro:** No transiciona a la mesa ni al hub hasta que Firebase Auth confirme el fin del proceso de inicio de sesión, mostrando un spinner indicador y deshabilitando inputs.
  - **Identidad en Pantalla de Entrada:** El encabezado del hub indica explícitamente el nombre de usuario (`user.displayName`) y el correo de autenticación (`user.email`).
- **Subtítulos de Mensajes en Overlay:**
  - Al enviarse un mensaje o tirada, se proyecta un subtítulo cinematográfico flotante en `#vf-subtitle-overlay` en la parte inferior del mapa (anclado a `bottom: 74px`), evitando solapar la barra inferior ni el HUD.
- **Color de Token y Estilo Coordinado:**
  - Selector de color de token integrado en la configuración de token (`token.color`).
  - El color seleccionado define:
    1. El color del borde y nombre del token en el mapa.
    2. El color del texto del usuario en el chat.
    3. El color del subtítulo en overlay.
    4. El color del borde y resplandor de la caja de resultado de dados (`.vf-callout-result-box` y `.vf-results`).
- **Cálculo de Daño y Marcadores Tácticos:**
  - Armas equipadas vinculadas automáticamente a la fórmula de daño táctico y botón de acceso rápido `💥 Daño`.
  - Mouse-over (hover) en marcadores de estado muestra el tooltip canónico con nombre y regla oficial de *Corebook* / *Rust & Steel*.
  - Marcadores de lock de objetivo estilizados con líneas discretas ultra-finas (1.2px) y corchetes esquineros de 1px.

---

## 15. Combate Naval: Ficha de Nave Real, Vuelo Libre y Combate como con Tokens 2D (rama `feat/naval-cards`)
- **ARES 3D desactivado:** la pestaña ARES no se monta. `spaceCombatUI.js` y `spaceScene3d.js` siguen en el repositorio pero no se cargan.
- **Panel Nave = Starship Sheet:** la pestaña Nave reproduce la ficha oficial (`VeilFarers_Starship_Sheet.pdf`) en dos páginas, Combate y Registro. Los valores salen de la ficha (`src/starshipSheetData.js`). Sin textos inventados.
- **Tamaño de las naves como tokens 2D:** el Keeper define el tamaño de cada miniatura: Caza ×0.5, Nave estándar ×1, Carguero grande ×1.5, Crucero estelar ×2, Gigante espacial ×2.5. Se cambia desde la ficha de la nave seleccionada («Editar»). El tamaño escala el modelo 3D, la burbuja de escudos y las etiquetas.
- **Manejo 3D intacto:** mover, rotar y elevar naves con los asideros es decisión cerrada del usuario («ahora mismo es perfecto»). No cambiarlo.
- **Combate tan simple como con tokens 2D (petición del usuario, decisión cerrada):**
  - **Ficha y roster en Reparto.** En Principal se ven Estado (Evasion, Hull, Heat, Mount Rating), escudos por arco y armas. Flota y Tokens son desplegables independientes, cerrados al inicio. «Ver» permite elegir incluso una nave fuera de cámara.
  - **El Keeper edita cualquier nave.** Principal reúne valores y escudos. Avanzado reúne identidad, modelo, tamaño, sistemas y controles de escena. En la nave propia también permite asignar tripulación, ajustar el motor y la DC de maniobra y abrir la ficha completa. Se añaden naves y elementos desde Avanzado.
  - **Secuencia de ataque compartida.** Pulsar un arma, elegir Desventaja, Normal o Ventaja, tocar el objetivo y volver a tocarlo para confirmar. Normal viene seleccionado de inicio. Un toque en otro objetivo cambia la marca y mantiene el arma y el modificador.
  - **El arco no se elige:** el disparo golpea el arco que mira hacia el atacante, según la posición de las naves en la mesa. Flanqueo lo manda al arco declarado con Ventaja.
  - **El daño pasa por la ventana del Keeper** (como en 2D): muestra lo que absorben los escudos y el Casco perdido; el Keeper ajusta daño o arco, aplica o cancela. Los números de las naves enemigas nunca llegan a los jugadores.
  - **Ataque básico.** Tanto la ficha como el mazo Armas preparan el disparo en la ficha lateral. Sin arma preparada, seleccionar una miniatura solo abre su ficha. La selección de un arma muestra las tres opciones de tirada.
  - **Armas y objetivo.** Cada arma indica daño y alcance. Solo el segundo toque sobre el mismo objetivo válido solicita la tirada. El servidor comprueba alcance, permisos y estado.
    - La retícula aparece después de marcar. El mapa y «Ver» en la flota comparten la selección.
    - En la escena 3D aparece una retícula bajo la nave (anillo doble y cuatro marcas) y una línea de fuego discontinua desde la nave que dispara. En la vista 2D de respaldo, un anillo y una línea.
    - El color y el texto de la retícula indican si el arma llega.
    - Fuera de alcance se mantiene la marca para volver a elegir.
    - Durante la preparación del Keeper se resalta el objetivo elegido para esa nave.
    - Cancelar o cambiar de pestaña borra la preparación y la retícula.
    - El cálculo está en `aiming()` de `screen.js` y se pasa a la vista como `aimed: { from, id, weapon, inRange }`. El dibujo está en `map3d.js` (retícula y línea, que siguen a la nave en cada fotograma) y en `map2d.js`. El servidor recibe `edge` ('normal'|'advantage'|'disadvantage', validado en `shotEdge` de `actions.js`). Se suma a las ventajas de reglas (Sensor Lock, Flanqueo, arco expuesto) y a la Desventaja por Casco ≤ 2, y Ventaja y Desventaja se anulan. El d6 se tira en 3D con su papel (Advantage/Disadvantage).
  - **Quién dispara:** el Artillero. **Si no hay Artillero sentado, dispara cualquier tripulante** (decisión tomada para que la mesa nunca se quede sin ataque; el usuario puede cambiarla). El DC (Evasión enemiga) no se muestra; el banner dice IMPACTO o FALLO.
  - **Naves del Keeper.** La misma secuencia permite disparar sobre la tripulación, otras naves y criaturas. El d20 y el d6 cuando corresponde siguen en el mapa y el impacto va a la ventana de daño.
  - **Overlay de la mesa 2D.** Se anuncia el ataque y, si impacta, el daño en otra tarjeta. El Keeper decide después si lo aplica, ajusta o cancela.
  - **A Casco 0 la nave enemiga explota** (bola de fuego, onda y chispas) y **deja «Chatarra de …»**: un marcador fijo que los jugadores no mueven (el Keeper sí), no se pilota y no es objetivo. Se descartan sus daños pendientes. Pasa igual si el Keeper baja su Casco a 0 desde la ficha. El Keeper puede ocultarla o retirarla. La nave de la tripulación a 0 no explota: queda Dying, como hasta ahora.
  - **Mazos pequeños en lugar del panel de cartas:** una pila por puesto (las cartas que no apuntan a nadie: motor, maniobras, Ingeniería, Dados de mando, clase). Al pasar el ratón se abre el abanico; un clic juega la carta. Solo las cartas con opciones (arco a reforzar, sistema, costado…) abren una ventanita.
- **Actuar cuando se quiera (decisión del usuario):** no hay bloqueo de «Spotlight usado» ni de «Anuncia el motor». El Keeper reparte el Spotlight como en la mesa 2D y puede actuar en medio. Cada acción paga su propio coste al usarse (Calor, Stress, Hope); no hay Calor extra por repetir.
- **El motor se mantiene:** el modo elegido sigue de una ronda a otra y cobra su Calor al empezar cada ronda. Cambiarlo es libre y marca al momento el Calor del modo nuevo.
- **Cualquiera mueve la nave (decisión del usuario):** cualquier tripulante de la escena arrastra la nave de la tripulación. El movimiento es siempre libre; las maniobras del Piloto solo dan su efecto táctico (Aproximación agresiva, Patrón evasivo, Flanqueo, Andanada, Desenganche). Los cazas siguen respondiendo solo a su piloto.
- **Una mano por tripulante:** cada jugador ve solo las cartas de su personaje: las de su puesto más la acción de **su clase** (un Pilot sentado de Capitán juega Dados de mando y Thread the Needle). El Keeper ve las de todos los puestos y las de la nave enemiga seleccionada.
- **Sin control de ronda propio:** la ronda naval se cierra con el control de ronda de la cabecera («Nueva ronda ▸» o el fin automático): se regeneran escudos y Calor, se cobra el motor y se pierden los Dados de mando sobrantes. La DC de maniobra que pide el Keeper se mantiene hasta que la cambia.
- **Datos de los libros en todos los selectores (petición del usuario, v2.72):** `src/naval/shipCatalog.js` reúne los cascos del Corebook (cap. 17) y del catálogo de Rust & Steel (cap. 12, Tier 1–4, especialidades y House Ship Catalog), las armas de nave (Corebook + R&S cap. 13), los módulos, los Quirks (tablas d10) y los tipos de modelo 3D. Los Tier 5 (set-pieces) quedan fuera.
  - **Ficha de la nave:** «Class / Frame» es un selector de naves del libro que rellena Tier, Casco, Major, Severe, Armor por arco, Heat Cap, Evasión base, MR, hardpoints, slots de módulos, su rasgo y su modelo 3D; «Personalizada» deja escribir el nombre. Capitán = selector de la tripulación (ocupa también el puesto de Capitán). Selector de modelo 3D. Armas: selector por familia (las que no caben en el Tier salen bloqueadas), arco de montura y daño/alcance/tags del libro; contador de hardpoints. Módulos: selector por tipo con slots y efecto; estado Online/Damaged/Offline; contador de slots. Quirks: selector de las tablas o personalizado.
  - **Mount Rating claro:** recuadro propio en los vitales («×N · escala · Tier»). Sale de la escala del casco (Small ×1 · Standard ×2 · Capital ×3) y se actualiza al cambiar el Tier o la nave del libro. Ya no hay un número suelto en Armas.
  - **«Crear escena de combate espacial» ya no está en la ficha:** se crea desde Escenas.
- **«+ NAVE» en el Roster (petición del usuario):** abre la ventana «Añadir a la escena» (también «+ Nave» en la ficha lateral): nave del libro, nombre, banda inicial, modelo 3D, tamaño en la mesa y armas montadas (hasta sus hardpoints, de las familias de su Tier). Las armas enemigas salen del catálogo (con alcance mínimo y máximo). Requiere una escena de combate espacial activa.
- **Cada nave aparece en el control de ronda (petición del usuario):** la nave de la tripulación abre la barra (resume a su tripulación, que es quien actúa) y cada otra nave entra como un adversario: cuenta para cerrar la ronda, queda marcada al actuar el Keeper con ella (maniobra, disparo, sistemas) y el menú del Keeper permite marcarla, dejarla pendiente o quitarla de la ronda. Reiniciar la ronda o el combate también la limpia. Las criaturas vivas también participan. La chatarra y el decorado quedan fuera.
- **Elementos de escena del Keeper:** pestaña «Elemento de escena» de la misma ventana: chatarra espacial, nave destruida, pecio precursor, asteroide, campo de asteroides y baliza. Son fijos para los jugadores y nunca son objetivo; **solo el Keeper los arrastra** y los edita.
- **Asteroides con textura:** rocas con relieve (ruido 3D con cráteres) y textura procedural de regolito, en el cinturón y en los elementos de escena. Sin imágenes que descargar.
- **Escenario completo y editable (petición del usuario, v2.73):**
  - **El cinturón de asteroides es un elemento de escena** (ya no un fondo fijo): se selecciona tocando sus rocas, se arrastra, se escala o se retira. Las escenas anteriores lo muestran igual y lo guardan en su primer cambio (`withScenery` / `materializeScenery`); retirado, no vuelve.
  - **Nuevos elementos:** nebulosa (violeta, azul, carmesí, esmeralda), estrella (amarilla, enana roja, gigante azul, enana blanca; ilumina lo cercano), planeta (rocoso, gigante gaseoso con anillos, cibernético, helado, oceánico, volcánico, desértico) y luna. Todo dibujado en código (`src/naval/ships/celestial.js`). Planetas, estrellas y nebulosas entran a distancia Long, por el lado lejano de la mesa. Los brillos y el gas no roban clics a las naves (`userData.noPick`).
  - **Todo editable desde Avanzado en la ficha del elemento:** nombre, tipo, aspecto, **escala libre ×0,2–×12** (deslizador y −/+; las naves siguen con los tamaños de la ficha), ocultar y retirar. Mover y girar: en el mapa.
  - **Bloquear (petición del usuario):** botón «Bloquear» en la ficha del elemento (campo `pinned`; `locked` ya es el Sensor Lock). Bloqueado no se arrastra y el mapa lo ignora: ni el modelo ni su nombre se seleccionan, y el clic pasa a lo que haya detrás. Se abre con «Ver» en «Criaturas y elementos» del roster (marcado como «Fijo») para editarlo o desbloquearlo.
- **Paneles movibles en la escena naval (petición del usuario):** los mazos de la tripulación y la ventana de daño del Keeper se mueven pulsando y arrastrando (mismo `makeMovable` que la barra de personaje y el mazo del 2D). El sitio se recuerda en ese navegador; Alt + doble clic lo devuelve a su lugar. Pulsar sin arrastrar sigue siendo un clic normal.
- **Tecla V en la escena naval:** muestra u oculta los textos sobre la escena (nombres, arcos, distancias), también con el botón «Textos». Se recuerda en ese navegador. En la escena naval V no cambia la herramienta del 2D.
- **Dorado en el control de ronda al moverse:** mover una nave (el Keeper o su piloto) cuenta como su Spotlight de la ronda, igual que maniobrar, disparar o enfriar. El chip de nave «ya ha actuado» se pinta en dorado.
- **Sigilo:** botón «Sigilo» del Keeper en la ficha de cualquier nave (también la de la tripulación). La nave sigue en la mesa, camuflada como un reflejo ondulante con el contorno de su silueta (`src/naval/cloak.js`); en la vista 2D, atenuada. «Ocultar» sigue quitándola de la vista de los jugadores en cualquier caso; una enemiga en sigilo solo la ven si está detectada (siguiente punto). Solo efecto visual y etiqueta «Sigilo»: no cambia tiradas.
- **Sigilo detectado o no (petición del usuario):** una nave enemiga en sigilo tiene dos interruptores en su ficha: «Sigilo / Salir de sigilo» (camuflaje on/off) y «Visible: no / 👁 Visible: sí» (detectada). Sin detectar, los jugadores **no la ven** (ni en el mapa ni en la lista ni en el control de ronda) y la tripulación no puede apuntarle; el Keeper la ve camuflada con la etiqueta «SIGILO · NO DETECTADA». Detectada (un barrido de sensores supera su ocultación, un poder de Lux revela lo oculto) **conserva el camuflaje** pero los jugadores la ven. Volver a «Visible: no» la pierde de nuevo (y suelta el Sensor Lock); salir del sigilo borra la detección. La nave de la tripulación siempre la ven sus jugadores.
- **Efectos de disparo (petición del usuario, `src/naval/weaponFx.js`):** cada arma se ve como lo que es (`weaponFx` en `encounter.js`, por nombre y tags del catálogo): **láser** = rayo continuo que llega, se mantiene un momento con un leve parpadeo y se desvanece; **misiles** = un cluster de 10 que sale de la nave curvándose hacia atrás en todas direcciones y luego se lanza al objetivo; **plasma** = un proyectil corto y luminoso que recorre la distancia; **cinéticas** (railguns, autocañones, slugs) = una ráfaga de trazadoras. Se ven también los **fallos** (pasan junto al objetivo; los misiles estallan a su alrededor): el impacto guarda `fx` y `hit:false`.
- **Impactos (petición del usuario «mejora los impactos»):** el disparo acaba sobre la **burbuja de escudo real** de la nave (el elipsoide que gira con ella), con la malla del escudo iluminada en su color, ondas que recorren la superficie, chispas que rebotan, destello con luz que ilumina el casco y, en explosivos, bola de fuego y humo. El láser sigue quemando el mismo punto mientras dura (chispas y ondas continuas). Solo en la vista 3D; la vista 2D de respaldo no los dibuja.
- **Aurum-Striker (Casa Solari), primer casco a partir de una imagen del usuario (`src/naval/ships/aurumStriker.js`):** interceptor de élite construido en código con `HullBuilder`: casco marfil sobre flancos azul marino, proa en lanza con cañón de pulsos, cabina dorada con marco de oro, escudos solares en proa y alas (arriba y abajo), filigrana dorada en las alas delta, derivas dobles inclinadas, dos núcleos de impulso con toberas vectoriales doradas y brillo naranja, tomas laterales, dos cañones cinéticos ventrales, rejillas térmicas, compuertas del tren y misiles bajo las alas. Es el tipo de casco `aurum` («Aurum-Striker (Casa Solari)» en «Modelo 3D» de la ficha y en «Añadir nave»). En `MODEL_TYPES`, `build` nombra el modelo propio y `fallback: 'fighter'` sigue rigiendo la silueta 2D y el escudo de nave pequeña. Para más naves a partir de imágenes, seguir este patrón: un archivo por nave en `src/naval/ships/` más una entrada con `build`.
- **Krill-Acantis (Kryllian), a partir del plano del usuario (`src/naval/ships/krillAcantis.js`):** nave de reconocimiento y asalto de arquitectura sintética insectoide: cabeza facetada con visor ámbar, matriz óptica de cúpulas ámbar, mandíbulas de corte dentadas, antenas sensoriales, blindaje segmentado que se solapa con faldones laterales y rendijas ámbar, cintura de anillos con galones dorados, cuatro pares de patas hidráulicas (el delantero con pinzas), aletas estabilizadoras de membrana con articulaciones hidráulicas, conductos de energía dorados, bahía de análisis ventral, torretas dobles y módulo de propulsión vectorial de cinco toberas en brazos articulados. Tipo de casco `krill` («Krill-Acantis (Kryllian)»), `fallback: 'corvette'` para la silueta 2D y el escudo. Las piezas planas con grosor (garras, dientes) usan `slab` (ExtrudeGeometry) dentro del mismo archivo.
- **Predador-V (Ailurean), a partir del plano del usuario (`src/naval/ships/predatorV.js`):** nave de asalto y reconocimiento rápido de arquitectura ailureana (felina): casco bajo en bronce y gris metal con costuras de cobre, proa sensorial con rendijas ámbar flanqueada por dos garras dentadas y una cuchilla ventral, cabina tintada, cresta dorsal con la matriz de sigilo óptico (lágrima ahumada) y el núcleo de perla cuántica (cúpula nacarada con anillo ámbar), alas en flecha con caída, bahías de lanzamiento de misiles, rejillas de admisión ventrales, góndolas en las puntas, estabilizadores vectoriales inclinados sobre dos motores principales (más uno central y dos propulsores de maniobra bajo las alas), aletas de disipación de calor, sensores ventrales y tren de aterrizaje plegado. Tipo de casco `predator` («Predador-V (Ailurean)»), `fallback: 'corvette'` para la silueta 2D y el escudo. `slab` y `panel` (piezas planas con grosor y placas de dos caras) viven ahora en `geometry.js` y los usan la Krill-Acantis y el Predador-V.
- **Destructor Solaris-Gloria (Casa Noble Solari), a partir del plano del usuario (`src/naval/ships/solarisGloria.js`):** destructor pesado de arquitectura naval aristocrática en marfil, azul marino y oro, con la misma paleta que el Aurum-Striker. Lleva:
  - Proa acorazada con espolón y lanza, y el blasón de la casa (escudo azul con tres estrellas de oro) sobre blindaje marfil.
  - Franja azul con dos hileras de ventanas iluminadas y galerías de observación enmarcadas en oro.
  - Baterías de andanada de dos cañones en las tracas superior e inferior, apuntando hacia fuera, y torretas pesadas de tres cañones en el eje.
  - Silos de misiles orbitales y la catedral de mando con su puente noble (anillo de cristal azul), flechas y pináculos.
  - Blindaje aristocrático con filigrana de oro y el núcleo de perla cuántica imperial (perla luminosa en una cuna de oro).
  - Grand drive doors, hangar de cazas ventral, aleta de radiadores, rejillas receptoras de energía, baterías de bombardeo ventrales y quilla de combate dorada.
  - Clúster de cuatro grandes góndolas más un motor central.
  - Tipo de casco `gloria` («Solaris-Gloria (Casa Solari)»), `fallback: 'corvette'`. Es la miniatura más larga (≈4,8).
- **Crucero pesado Kryx-Titán (Flota Acorazada Kryx)**, a partir del plano del usuario (`src/naval/ships/kryxTitan.js`). Arquitectura industrial militar pesada: gris cañón con óxido y remates rojos.
  - Proa de asalto acorazada en dos cuñas (la superior y la quilla de asalto, más larga) con la batería espinal de tres cañones en la ranura entre ellas.
  - Baterías de cañones cinéticos pesados en el eje (dos en la proa, dos en el talle) y torretas menores en los hombros de la ciudadela.
  - Blindaje compuesto escalonado en collares, placas hexagonales en los flancos, paneles en X a media eslora y franjas de peligro en la cubierta.
  - Ciudadela de mando reforzada (ventanas rojas, mástiles), silos de misiles pesados 2 × 2 y el núcleo de perla cuántica blindado en cada costado.
  - Tren de anclaje pesado, torretas de defensa ventral y rejillas de disipación térmica en el vientre.
  - Seis propulsores industriales en tándem (tres de ancho, dos de alto) con carenado y panel rojo.
  - Tipo de casco `kryx` («Kryx-Titán (Flota Acorazada)»), `fallback: 'corvette'`.
- **Estación espacial Aguja-Celeste (humana)**, metrópoli orbital vertical, a partir del plano del usuario (`src/naval/ships/agujaCeleste.js`).
  - **Cúpula transparente (decisión del usuario):** cúpula alta de cristal reforzado en forma de bala, transparente, con nervios finos y tres anillos. Deja ver la ciudad.
    - Usa la capa nueva `clear` (`clear()` en `materials.js`): transparente, opacidad .2, sin escribir profundidad, de doble cara y `renderOrder` 2, para dibujarse después de lo sólido.
  - Ciudad multinivel: la aguja central de telemetría, anillos de torres que bajan hacia el cristal (siempre por debajo de él), terrazas verdes, pasarelas y el monorraíl.
  - Plataforma con anillo de luces y la base estrecha y compacta: soportes de filtración y gravedad, rejillas térmicas, depósitos de recursos, el núcleo de propulsión ventral y los muelles de atraque.
  - Cuatro alas solares con mástil.
  - Tipo de casco `celeste` («Estación Aguja-Celeste (humana)»), `fallback: 'freighter'`.
    - Lleva `shell: [1.2, 1.7, 1.2]` en `MODEL_TYPES`: radios de su burbuja de escudo, alta en vez de plana. `map3d.js` la usa para la burbuja, los arcos y la altura de su etiqueta. Cualquier tipo puede declararla.
- **Nada de controles nativos del navegador en la UI (decisión del usuario):** ni barras de scroll, ni desplegables, ni botones, radios o deslizadores con el aspecto del navegador.
  - **Barras de scroll:** la app oculta las nativas (`* { scrollbar-width: none }` en `orbital.css`) y dibuja su propio carril (`initScrollRails` en `orbitalUI.js`). Un `scrollbar-width: thin` en un panel vuelve a mostrar la barra del navegador: no usarlo. La ficha naval y el roster comparten el desplazamiento del panel lateral. La ventana de reglas (`.nv-rule`) conserva su propio carril.
  - **Desplegables:** `vf-select`.
  - **Radios de «Añadir elemento»:** quedan invisibles; la tarjeta entera es la opción y conserva el foco de teclado.
  - **Deslizadores:** con estilo propio también en Firefox (`::-moz-range-thumb`).
- **Anillo de acciones sin parpadeo:** el HUD naval no se redibuja si nada cambió (las sincronizaciones de la sala llegan a menudo) y las opciones del anillo solo animan su entrada al abrirse.
- **Modelos 3D del selector.** `SHIP_MODELS` muestra cada modelo implementado una vez. `MODEL_TYPES` conserva los identificadores antiguos. `visibleModel()` resuelve los alias al casco que ya se dibujaba. Al añadir un modelo, registrar su constructor o archivo en `shipCatalog.js`, enlazarlo en `models.js` y asignarle una ficha en `MODEL_SHEETS`.
- **Reglas: manda el Corebook** (decisión del usuario):
  - Clases de casco con Evasión base y Mount Rating por escala.
  - Sensor Lock: Adjacent 5, Engagement 10, Standard 15, Long 20, Extreme 25.
  - Daño × Mount Rating, nunca × Proficiency.

---

- **Todas las naves atacan a todas, con bando (v2.74):** a veces los enemigos están en conflicto entre ellos y otras naves PNJ están del lado de la tripulación.
  - **Bando de cada nave:** campo `side` del contacto: `hostile` | `ally` | `neutral`, solo en naves.
    - Sin marcar, una nave con piloto es aliada y las demás, hostiles (`sideOf` en `encounter.js`).
    - El Keeper lo cambia en «Editar» de la ficha (fila «Bando»). La orden es `edit` con `{side}` y va sola.
    - Los jugadores lo ven: `publicEncounter` lo publica.
    - La cabecera dice «NAVE HOSTIL / ALIADA / NEUTRAL». El color sigue al bando en la ficha, en las etiquetas 3D y en el mapa 2D (rojo, cian, arena).
    - Al quedar en chatarra, la nave pierde el bando.
  - **Naves del Keeper:** `enemyFire` acepta `targetId`. Sin él dispara a la nave de la tripulación, como antes. Con él, a cualquier otra nave activa y no oculta, nunca a sí misma.
    - El alcance se mide entre tirador y objetivo con `bandBetween` (`formation.js`), incluida la altura. Solo se usa la banda guardada para miniaturas que aún no tienen posición en la mesa.
    - Contra otro contacto se tira contra su Evasión, en el arco que mira hacia el tirador. No se aplica el +2 de «Visible» ni el arco expuesto de la tripulación.
    - El daño pasa por la ventana del Keeper como siempre (`queueDamage` con `target` = id del contacto).
  - **Objetivo de la nave del Keeper.** Se marca en el mapa o en la flota y se mide desde el atacante.
    - El objetivo se elige expresamente para cada ataque.
    - El segundo toque en esa miniatura confirma. La selección de otra miniatura cambia la marca.
  - **Tripulación.** Puede elegir cualquier nave, incluidas las aliadas y neutrales, y las criaturas activas.
    - Por defecto apunta solo a hostiles. Seleccionar una aliada no la marca como objetivo.
- **Pantalla completa (decisión del usuario):** icono junto al ⌂ de la cabecera (`#fullscreen_btn`, `languageUI.js`) que entra y sale de pantalla completa de toda la página.
  - El icono, el título y `aria-pressed` siguen el estado real, también si el navegador sale solo (Esc, F11).
  - Si el navegador no tiene la API de pantalla completa (iPhone), el botón no aparece.
  - En la vista de jugador va en el menú «⋯», justo después de «Inicio».
- **Cancelar un ataque (decisión del usuario):** mientras se apunta, tocar cualquier sitio que no sea un objetivo cancela el ataque, igual que Esc.
  - **Mapa 2D** (`playerActionBar.js`): un clic en el mapa vacío cancela al soltarlo en el sitio. Arrastrar sigue moviendo la vista sin cancelar.
  - **Escena naval** (`screen.js`): tocar el espacio vacío, escenario o la propia nave cancela. Una nave fuera de alcance mantiene la puntería, para poder tocar otra.
  - Los avisos lo dicen: «tocar fuera o Esc cancela».
  - `flightView.js` solo atiende al `blur` de la ventana. Antes, en fase de captura, cualquier botón que perdía el foco descartaba el toque.
- **Idioma estabilizado (petición del usuario, dic. 2026):** `npm run test:i18n` (`scripts/i18n-sweep.mjs`) recorre las pantallas en un navegador real, en ES y en EN. Lista los textos de interfaz que siguen en el otro idioma y falla si hay alguno.
  - Primera pasada: 85 textos en español en la mesa en inglés. Ahora quedan 0 en cada idioma. La mayoría eran de la escena naval, la barra de rondas, el reparto y la ventana de Estados.
  - **Términos de la ficha oficial de nave** (Hull, Heat, Pilot, Port…): tienen un par idéntico antes de su par en español. Así el español se traduce al inglés, pero el inglés de la Starship Sheet nunca se convierte al español.
  - **Estados:** en inglés, la ventana muestra el nombre del Corebook (Bleeding). En español sigue mostrando «Sangrado» con «Bleeding» debajo.
  - El script trata como contenido, y no como interfaz, la campaña (arcos), el bestiario, las ancestries y el texto de regla de las condiciones.
  - El modelo «Correo» pasa a llamarse «Nave correo», porque «Correo» ya era «Email» en el diccionario.
  - **Al añadir texto de interfaz nuevo:** añadir su par y ejecutar `npm run test:i18n`.
- **Mount Rating a elegir y fichas del libro por defecto (petición del usuario):**
  - **Elegir el MR:** se elige ×1, ×2 o ×3 en tres sitios: la ventana «Añadir nave», la Starship Sheet (botones del Keeper bajo «Mount Rating») y la ficha naval en modo edición (fila «Mount Rating ×1 ×2 ×3», con el valor del libro subrayado y una nota «libro ×N» si se elige otro). El usuario no encontraba el antiguo paso «MR − N +» entre Casco y Calor: no volver a meterlo ahí.
  - **Valor por defecto:** el del libro o el de la escala del casco. La Starship Sheet indica «(según el libro)» o «(elegido a mano)».
  - **Ficha del libro por modelo:** cada modelo 3D tiene una ficha del libro por defecto (`MODEL_SHEETS` / `defaultSheetFor` en `shipCatalog.js`). Kryx-Titán → Heavy Cruiser; Aguja-Celeste → Mining Platform; Predador-V → Blockade Runner; Krill-Acantis → Raider; Aurum-Striker → Solari Sunlance; Solaris-Gloria → Solari Daybreak.
  - **En «Añadir nave»:** elegir un modelo carga su ficha, salvo que el Keeper haya elegido a mano otra nave del libro. El nombre escrito a mano se conserva.
  - **Al crear la nave:** una nave creada sin nave del libro toma la ficha de su modelo. Solo `catalogId: ''` («Nave personalizada») entra sin datos del libro.
  - **Idioma:** las formas inglesas de la ficha (Mount Rating, Heat Cap, Drive Modes, nombres de casco) tienen una identidad antes de su par en español. Corrige «Montura Rating» y «Calor Cap» en español, que había introducido el barrido anterior.
- **Combate naval 3D y selección (diciembre de 2026, PR #50).**
  - **Tocar una nave solo la selecciona.** No abre el anillo ni dibuja la línea de objetivo con su alcance.
  - **Preparar un ataque** (`aim` en `screen.js`). Elegir arma muestra Normal, Ventaja y Desventaja. Tocar el objetivo muestra la retícula y el alcance.
  - **Mientras se prepara** un ataque, otra nave o criatura cambia el objetivo. La confirmación es volver a tocar el mismo objetivo.
  - **Jugadores.** «Elegir arma» vuelve desde el contacto a la nave de la tripulación. Se aplica el mismo gesto de confirmación.
  - **Cancelar.** Esc, tocar el vacío, volver a pulsar el arma o «Cancelar» termina la preparación.
  - **Esc:** `flightView.js` ya no se queda con la tecla cuando hay una nave tocada en el mapa. Por eso Esc no cancelaba el ataque.

- **Naves 3D menos toscas (petición del usuario, dic. 2026):**
  - **Kit común (`src/naval/ships/geometry.js`):** cada chine de un casco lofteado lleva un chaflán estrecho (`CHAMFER`), `box()` usa `chamferedBox()` (aristas y esquinas achaflanadas), las piezas de torno de 16 lados o más salen más redondas y hay `curvedPanel()` para placas curvas con grosor. El contorno fantasma de la nave propia sigue trazando las chines sin chaflán.
  - **Materiales (`materials.js`):** el cielo de reflejos tiene tres luces de estudio suaves (una cenital y dos tiras laterales) y la pintura, la aleación y el cristal llevan una luz de borde (Fresnel) fría. Los chaflanes y los motores sacan brillos de metal mecanizado.
  - **Por modelo:** Aguja-Celeste con paneles solares finos enmarcados e inclinados (no bloques), torres achaflanadas y tanques con banda; Krill-Acantis con faldones de caparazón curvos (no planchas planas); Kryx-Titán con torretas achaflanadas, filas de portillas iluminadas en los collares y rejillas en cubierta.
  - Coste: entre 1,1 y 1,7 veces los triángulos de antes (máximo ~53 k por nave).
  - **Predador-V y Solaris-Gloria (segunda pasada, el usuario: «son los peores, al ser más grandes se notan los detalles pobres»):** `slab()` admite un bisel que redondea alas, aletas y proas sin cambiar su contorno ni su grosor. Predador-V: bronce arriba y gunmetal en la cresta dorsal, los paneles de ala y las aletas, vientre ahumado oscuro, alas biseladas en tres paneles con juntas, tomas de aire junto a la cabina, tracas blindadas segmentadas y cúpula con marco de cobre. Solaris-Gloria: raíles dorados e incrustaciones navy con claraboyas en la cubierta y en los niveles, galerías de ventanas al frente de cada nivel, torretas achaflanadas con mantelete y visor, contrafuertes con pináculos y ventanas lanceoladas en la catedral, espolón biselado y chevrones dorados en la traca. Triángulos: Predador ~23 k, Gloria ~61 k.

## 14. Regla Operativa de Trabajo (Obligatoria para IA y Desarrolladores)
1. **Revisar HANDOVER.md** al inicio de cada tarea o prompt antes de proponer cambios.
2. **Respetar estrictamente todos los puntos anteriores.** Si una petición del usuario entra en aparente conflicto, aclarar o conciliar sin destruir estas bases.
3. **Validación:** Ejecutar siempre `npm run build` y la suite de tests (`npm test`) antes de dar por cerrada cualquier tarea.
4. **Continuidad.** Actualizar `HANDOVER.md` con cada cambio en el mismo commit. Revisar las instrucciones anteriores que afecten a la tarea y corregir las que hayan quedado obsoletas. Dejar constancia del comportamiento vigente, los archivos clave, las comprobaciones realizadas y lo que quede pendiente.
5. **Git.** Comprobar que el commit incluye el handover actualizado y hacer push a la rama de trabajo al finalizar.

## Continuidad del PR #50 · Combate naval 3D

[PR #50](https://github.com/pedroAlTo/Gem_VeilfarersVTT/pull/50) · Rama `feat/fleet-surface-detail` · 13 de diciembre de 2026

### Nave de la tripulación

- El Keeper abre **Ficha y roster → Nuestra nave → Avanzado**. Puede cambiar el nombre, el modelo 3D, el tamaño, la matrícula, el puerto base y la clase de una nave personalizada. Los campos se guardan al salir o pulsar Intro. «Principal» vuelve a los valores de combate. Los jugadores ven el modelo y conservan sus acciones de tripulación.
- **Ficha completa** abre la pestaña Nave. Desde ahí se elige una clase del libro con sus valores, o se editan los demás detalles, armas y módulos. Cambiar solo el modelo conserva la ficha, el daño y los puestos. Los 14 modelos con geometría propia tienen su ficha por defecto y se ofrecen en los selectores de tripulación, contactos, altas y restos. Los alias de campañas antiguas siguen cargando.
- `src/naval/screen.js` envía los cambios mediante `NAVAL_KEEPER` con `order: 'edit'` y `contactId: 'own'`. `src/naval/actions.js` comprueba permisos, revisión y datos. `modelOptions.js` comparte las opciones con `starshipManager.js` y `addShipDialog.js`. El mapa incluye el modelo en la clave de actualización y `flightView.js` renueva la referencia a los propulsores al sustituir el casco de la tripulación, incluida la Corbeta.
- En `c4fb2e1` se trasladaron la ficha y la flota a Reparto y se introdujo la preparación del ataque. Ahora se confirma volviendo a tocar el objetivo. `src/main.js` separa los dos contenedores para que al actualizar el listado de `src/naval/roster.js` se conserve la ficha. Los mazos y la ventana de daño siguen en el mapa.

### Modelos y escenarios hasta `d7914b9`

- En `src/naval/ships/`, los cascos comparten materiales, relieve y desgaste por diseño. Se detallaron cabinas, pilotos, motores y cascos orgánicos. La vista orbital cercana usa sombras locales. La fauna mantiene su propia pose y ajusta la animación de los tentáculos a la distancia y a la preferencia de movimiento reducido.
- Al destruir una nave, `actions.js` conserva su modelo en el aspecto de los restos. `wreck.js` genera la fractura y los fragmentos. El pecio precursor se puede añadir como elemento de escena.
- Asteroides y lunas tienen relieve. Las estrellas usan fotosfera y corona, y el gigante gaseoso comparte el perfil de los anillos con su sombra. El Keeper puede añadir **Planeta → Cibernético** con distritos luminosos y estructuras orbitales. Ver `stellar.js`, `ringWorld.js`, `machineWorld.js` y `tests/naval-worlds.test.js`.

### Combate y roster

- En Principal, la ficha permite plegar el estado, los escudos y las armas. En Flota, cada nave del Keeper muestra los cuatro arcos alrededor de la silueta, Hull, Heat, Evasion y MR. El SVG de `src/naval/vitals.js` se comparte con la ficha completa. Las fichas privadas de los contactos y los HP de criaturas se excluyen al proyectar la escena para los jugadores.
- `fauna.js`, `faunaCombat.js`, `actions.js` y `stationCards.js` incorporan criaturas a los ataques, al daño pendiente y a las rondas. Star-Eater y Void Kraken usan Tentacle, Multi-Limb (tres ataques con confirmación individual), Gaze of the Void y Reality Warping. Star-Eater añade Phase Through e Ink Cloud. Referencias en Alien Species 12.7 y Keeper's Companion 12.7, encuentro 21.
- Void Leviathan sigue el encuentro 25. El exterior es inmune. El núcleo usa el Core Organism de Rust & Steel 12.7. El Keeper puede exponerlo o resolver Swallow Whole contra la tripulación. El reloj de escape se muestra en el mapa. El ácido y Psychic Song se procesan al cambiar de ronda. El Keeper puede resolver Veil Wake, Silence the Song y Navigate the Wake desde Poderes.
- Adaptaciones de mesa. Far se trata como alcance hasta Standard. El Keeper interpreta el terreno difícil, la oscuridad de Ink Cloud y los objetivos narrativos. Veil Wake se resuelve en la ficha y conserva el movimiento libre.

### Daño naval y registro

- `src/naval/screen.js` espera el resultado del ataque antes de tirar daño con `roll3D`. Un fallo termina ahí. Un impacto muestra dos tarjetas con `announceRoll`, separadas con la pausa de 2D. La tarjeta de daño identifica la nave, el objetivo, el arma, las caras, el modificador, el MR y el total bruto. Los críticos de tripulación duplican dados y los del Keeper los maximizan. El fijo se suma una vez antes de multiplicar.
- `src/naval/actions.js` y `damage.js` guardan la montura y el objetivo al impactar. `rollDamage` acepta una sola respuesta del atacante para el identificador de ese impacto aunque otra nave se mueva mientras caen los dados. La mesa valida las caras y genera los valores si el 3D está apagado o falla. Las partidas anteriores conservan sus pendientes. Tras 12 segundos sin respuesta del jugador, el Keeper puede usar **Resolver sin 3D**.
- `networkManager.js` deja el anuncio del ataque a la pantalla naval. `public/assets/3d-dice/vf-dice3d.js` distingue el impacto del daño incluso con dos totales iguales. El registro `DAMAGE` conserva la tirada en **Ver cálculo** y otra entrada al aplicar, ajustar o cancelar. Los escudos, Hull y HP de los contactos siguen siendo privados, y una tirada secreta queda con el Keeper.

### Alcance de las armas

- Se aplican el capítulo 17 del Corebook 12.7 y las propiedades navales del capítulo 13 de Rust & Steel 12.7. `encounter.js`, `formation.js` y `stationCards.js` comparten los límites con la validación en `actions.js`. Las fichas y los mapas 2D y 3D muestran la separación real cuando hay posiciones. Los límites superiores de cada banda son inclusivos, a 100 m, 5 km, 50 km, 500 km y 5.000 km.
- Boarding Torpedo permite Adjacent. Se respeta Engagement-Only. **Sustituido el 13 de diciembre de 2026 (decisión del usuario):** más cerca que el mínimo impreso se dispara con Desventaja; más lejos que el máximo no se dispara (ver «Distancias y escala del escenario naval»). En Extreme hace falta un arma que alcance esa banda, guía y Sensor Lock de la propia nave. Long-Range da desventaja en Extreme y se cancela con la ventaja de la fijación. Para armas con texto contradictorio se aplican las propiedades explícitas. Se mantiene la regla del Corebook sin penalización automática en Standard.
- El botón de Sensor Lock aparece al apuntar en Extreme si falta la fijación y se dispone de Sensores, Artillería o una nave del Keeper con sensores operativos. Las criaturas no admiten fijación. Se gasta con el disparo, incluso si falla. La maniobra evasiva y la avería del Sensor Array pueden romperla. Más allá de 5.000 km se bloquea el disparo.

### Estrellas

- `src/naval/ships/stellar.js` sustituye los rayos largos por un halo corto. La superficie gira, las células se desplazan y el brillo local varía. Los arcos del borde crecen, se curvan y se repliegan en ciclos independientes, con plasma recorriendo cada filamento. Se mantiene la luz puntual.
- **Corrección del 13 de diciembre.** Antes los arcos tardaban unos 16 segundos y con movimiento reducido la estrella se congelaba. Ahora `map3d.js` mantiene un reloj común para superficie y arcos mientras cualquiera de ellos se vea, incluso con la cámara quieta. Con movimiento reducido avanza al 25 %. El cambio de preferencia no reinicia la animación.
- **Regresión.** `npm run test:stars` usa Playwright y el mapa 3D real. Compara los píxeles de la superficie y de la zona de arcos por separado en las cuatro estrellas, con movimiento normal y reducido. Se comprobó también la reproducción de un vídeo capturado en Chrome desde el mapa.

### Energía residual de las naves destruidas

- Al llegar a Hull 0, los restos del modelo original tienen descargas y chispas. También se aplican a «Chatarra espacial», «Nave destruida» y «Pecio precursor» del diálogo de elementos. El Keeper puede desmarcar **Rayos y chispas** al colocarlos o cambiarlo después en **Principal → Energía residual**. Se apagan también los puntos luminosos del casco. Los fragmentos conservan su deriva.
- El ajuste es individual. `residualEnergy: false` se guarda en el contacto y su reserva, se transmite a los jugadores y se elimina al reactivar o cambiar a otro tipo de elemento sin energía. La ausencia del campo equivale a encendido, incluidas las campañas anteriores. Solo el Keeper puede modificarlo.
- El generador de rayos 2D de `fxEngine.js` se comparte en `src/lightning.js`. Las descargas de `ships/wreckEnergy.js` usan los puntos de rotura de `wreck.js` y `derelict.js`. Se dibujan con una malla compartida por modelo, se excluyen de la selección y se muestran quietas con movimiento reducido. «Enfocar» sigue la miniatura seleccionada, también si es decorado.
- Pruebas de regresión en `tests/naval-relic.test.js` y `tests/naval-catalog.test.js` para el trazado 2D, los 14 cascos destruidos, la reserva, los permisos y la independencia entre dos instancias del mismo modelo.

### Verificación

- `npm test` con 776 pruebas correctas. `npm run build` completado con el aviso de tamaño de los paquetes. Pasan `npm run test:visual`, `npm run test:i18n` y `npm run test:stars`.
- En Chrome local se probaron el cambio de modelo y los propulsores de la corbeta, el roster, el bloqueo de disparos fuera de alcance, el segundo toque para tripulación y Kraken, las cuatro estrellas y el cambio de energía en los tres tipos de pecio. La vista de jugador se comprobó cambiando de rol en local.
- `tests/naval-encounter.test.js` y `tests/naval-sidebar.test.js` cubren las distancias límite, objetivos de distintas naves, Sensor Lock, disparos fallidos, críticos, caras inválidas, recuperación, respuestas repetidas, datos privados y ajustes del Keeper. En Chrome se comprobó el daño físico con dos d8 y la lectura del mismo total en la ventana del Keeper, la tarjeta y el registro. Con 3D apagado, un Missile Pod quedó bloqueado a 5.258,46 km y a 5.000 km necesitó fijación. Se forzó el éxito de la fijación para comprobar su consumo.
- Dos contextos de Chrome con los roles reales y los mensajes de `NetworkManager` enlazados en memoria. El jugador lanzó 2d8 con 8 y 3. Ambos vieron una tarjeta de ataque y una de 22 de daño, y el mismo registro. Solo el Keeper recibió el pendiente y el desglose de escudos y Hull. Queda sin probar la conexión entre dispositivos a través del servicio de salas.

## Primera revisión naval del 13 de diciembre de 2026 · histórica

El procedimiento de daño sigue vigente. La sección final «Hull, arcos y diferencia de Tier» sustituye el ajuste de Hull, las cifras del ejemplo y la simulación de esta primera revisión.

El Corebook, capítulo 17, y Rust & Steel, capítulos 12 y 13, usan la escala de daño del capítulo 10. Los 7 cascos comunes y las 47 fichas del catálogo tienen Hull y umbrales propios. Los encuentros especiales de Tier 5 siguen sus reglas narrativas.

1. Sumar los dados y el modificador fijo una vez. Multiplicar por el Mount Rating del atacante una vez. Un crítico de jugador duplica los dados y uno de adversario maximiza los dados impresos.
2. Resolver las propiedades del impacto y gastar los Slots del arco alcanzado. Si no queda daño, el casco no pierde puntos. Los escudos ya gastados no reducen la gravedad por segunda vez.
3. Aplicar los umbrales de la nave objetivo. Physical conserva los impresos, Energy resta 2 a ambos y Void o Neural resta 4, con mínimo 1. Por debajo de Major se pierde 1 de Hull, desde Major se pierden 2 y desde Severe se pierden 3. Overkill suma 1 por cada 10 completos por encima de Severe efectivo. Restar del Hull actual hasta un mínimo de 0. La pérdida directa de Hull indicada por una regla se aplica sin nueva conversión.

Un Light Missile con 2, 2 y 6 más 1, a MR ×2, hace 22. Contra una Corvette de 17 Hull y 6/12, por un arco vacío se pierden 4 de Hull y quedan 13. Con 6 Slots se pierden 3 y quedan 14. El mismo impacto contra 2 de Hull solo descuenta los 2 restantes.

### Calibración y límites de la prueba

Se eligió como objetivo de diseño acortar un 20 % el tiempo medio hasta Hull 0 respecto a la tabla anterior. Es una hipótesis de ritmo para probar en mesa. Se minimizó el error cuadrático medio respecto a esa proporción con el mismo peso para cada combinación de nave y MR. Se mantuvieron dados, MR, Evasión y capacidad de escudos. No hay bonificación, umbral ni tope específico para ×3.

- Ejecutar `npm run simulate:naval` en la rama `feat/fleet-surface-detail` del [PR 50](https://github.com/pedroAlTo/Gem_VeilfarersVTT/pull/50). `node scripts/simulate-naval.mjs --json` añade los resultados por nave en la última línea. El script comprueba la coincidencia del catálogo con el ajuste.
- 147 combinaciones de dos parámetros, con Hull del 60 al 80 % en pasos de 1 y coeficiente de Major del 12 al 24 % en pasos de 2. Cada combinación reutiliza 58.320 series, 360 por perfil y MR. Semillas 12701, 12702 y 12703. Un ataque por ronda al mismo arco con regeneración de 2, alternando tiradas de jugador y adversario, con Light Slug Cannon, Light Missile y Pulse Cannon a distancia válida. Se incluyen fallos y críticos.
- El ajuste seleccionado conserva el 75 % del Hull anterior. Major es 2 + 0,12 × Hull anterior + Slots máximos por arco / 4. Redondear Hull y Major al entero más cercano, con los medios hacia arriba. Severe es el doble del Major redondeado. La media de los cocientes de duración fue 79,65 % del valor previo, con una raíz del error cuadrático medio de 11,23 puntos porcentuales respecto al objetivo. Las fichas ya incluyen el ajuste.
- La Corvette bajo fuego continuado tardó de media 18,01, 10,65 y 8,03 rondas en llegar a 0 frente a ×1, ×2 y ×3 respectivamente. Es una prueba de resistencia a un ataque por ronda.
- En la segunda prueba se enfrentaron las 49 naves con monturas, 100 duelos por pareja ordenada, incluidos los espejos, con la semilla 12132026. Se simularon 240.100 duelos en Standard. Dispara primero el jugador y responde el adversario si sigue operativo. Cada uno usa una montura cinética por ronda y el MR de su ficha. Tiers 1 y 2 usan Light Slug Cannon, Tier 3 usa Medium Slug Cannon y Tier 4 usa Mass Driver.

| Tier de ambos rivales | Duelos | Rondas P10 | Mediana | P90 |
| --- | ---: | ---: | ---: | ---: |
| 1 | 10.000 | 5 | 9 | 15 |
| 2 | 28.900 | 4 | 6 | 10 |
| 3 | 14.400 | 5 | 7 | 11 |
| 4 | 10.000 | 3 | 4 | 5 |

La tabla solo muestra enfrentamientos del mismo Tier. La simulación se detiene al primer Hull 0. Aísla la resistencia y el daño sin modelar movimientos, maniobras, tripulaciones especializadas, Heat, sistemas averiados, capacidades particulares, técnicas de reparación ni varias monturas disparando simultáneamente. La diferencia entre tiers incluye tanto el perfil del arma como la defensa y el MR. Para aislar el MR, consultar las tres columnas de la primera prueba.

### VTT, migración y entrega editorial

- [Resultados para cada nave](System/Balance_naval_12.7.csv). Los dos originales de `System/` están actualizados. Se han cotejado los 54 perfiles con los originales y las fuentes de maquetación del ZIP editorial. Se conservan las diferencias ajenas a las reglas navales entre los manuscritos del repositorio y los del ZIP.
- `src/rulesEngine.js` comparte `thresholdLoss` entre personajes y naves. `src/naval/hull.js` calcula la absorción, la penetración, el Overkill y la pérdida real. Los efectos Penetrating, Shield-Bypass, Shield-Piercing, Shield-Vulnerable y Disruptor afectan al arco según el capítulo 13. Plasma impide una sola regeneración del arco alcanzado si gastó Slots o provocó pérdida de Hull.
- `src/naval/damage.js`, `actions.js` y `encounter.js` conservan las propiedades al tirar y al confirmar. El tipo depende de la ficha y es independiente del efecto gráfico. La ventana y el registro privado muestran daño restante, umbrales efectivos y resultado. Los jugadores no reciben los datos privados del contacto. Los poderes que quitan Hull directamente y el daño a criaturas siguen sus procedimientos propios.
- `src/naval/shipCatalog.js`, `starshipSheetData.js`, `starshipManager.js`, `src/naval/screen.js` y `vitals.js` alimentan las fichas, el selector y el roster. El Keeper puede ajustar Major y Severe, que deben ser enteros positivos en orden creciente. Una nave intacta al cambiar de clase recibe las reservas completas del nuevo perfil. Las averías no se reparan seleccionando otra clase. ARES también utiliza umbrales en `spaceCombatRules.js`.
- `src/state.js` llama a `src/naval/migrateHull.js` una sola vez por ficha antigua sin umbrales. Incluye la nave de jugadores, los contactos, las reservas y ARES. Un máximo original reconocido conserva la proporción de Hull al redondear, con mínimo 1 si la nave seguía operativa y 0 si ya estaba destruida. Las fichas desconocidas o con máximos personalizados conservan sus reservas. No se recalculan tiradas ya resueltas.
- Entrega `VeilFarers_12.7_Handover_Naval.zip`, con su propio HANDOVER, balance, originales, fuentes maquetadas, controles y sumas SHA-256. Corebook pp. 161–163 y ejemplo del capítulo 17, 208 páginas, 136 tablas y 23 enlaces internos. Rust & Steel desde p. 176, 304 páginas, 624 tablas y 25 enlaces. Cobertura de texto completa y controles de maquetación sin errores. Los tres libros restantes conservan sus archivos. La publicación del portal no forma parte de este cambio.

### Verificación de la revisión naval

- `npm test` con 783 pruebas superadas, `npm run build` con el aviso de tamaño de paquetes, `npm run test:i18n` sin textos cruzados y `npm run simulate:naval` con los 54 perfiles comprobados. Cobertura específica en `tests/naval-hull.test.js`, `tests/naval-encounter.test.js` y `tests/space-combat.test.js`.
- Chrome local con dados 3D, tarjeta, overlay y ajuste del Keeper de 30 a 31. Proa absorbió 6, quedaron 25 contra 6/12, Overkill +1 y Hull 17 → 13 en la vista previa y el registro.
- Pendiente de prueba en mesa con tripulaciones y varias monturas. Se mantiene la transición previa de contactos enemigos a pecio al llegar a 0 y la gestión por el Keeper de las consecuencias narrativas y los sistemas. La simulación no compara estos desenlaces.

## Zoom, vista cenital y duelos entre tiers · 13 de diciembre de 2026

### Cámara naval

- En `src/naval/map3d.js` la distancia orbital máxima pasa de 40 a 480 (6 veces el límite de posición). El plano lejano abarca el espacio de vuelo. Cenital tiene controles propios de Three.js con rotación bloqueada. Para mover el mapa, arrastrar el fondo con el botón izquierdo o derecho. La rueda acerca o aleja hacia el puntero. En pantallas táctiles se configura un dedo para mover y dos para desplazar y ampliar. El arrastre de una nave o sus controles sigue teniendo prioridad. Cada cámara conserva su propio encuadre durante la sesión de la escena.
- La rueda también funciona sobre los nombres. `src/naval/map2d.js` permite acercar, alejar y desplazar la vista de respaldo, sin interpretar el final de un arrastre como selección o cancelación de ataque.
- Prueba en Chrome local, con un mapa de 1066 × 870 píxeles. La separación proyectada de las etiquetas pasó de 514 a 43 px en Orbital y de 434 a 68 px en Cenital. El desplazamiento de 98 × 61 px movió ambas etiquetas por igual. Se recuperó el zoom al volver a cada cámara. También pasaron la rueda sobre etiqueta y el desplazamiento y zoom en Canvas 2D. Falta comprobar los gestos en un dispositivo táctil físico.

### Simulación ampliada · histórico del commit 11a56db

Las cifras de esta sección describen esa versión. Los enlaces siguientes llevan a los archivos actualizados al final de este documento.

[Informe interactivo para descargar y abrir en el navegador](System/Duelos_navales.html) · [Datos completos](System/Duelos_navales.csv) · [Simulador](scripts/naval-duels.mjs)

- Reproducción con `node scripts/naval-duels.mjs` o `node scripts/naval-duels.mjs --json`. Semilla 1271213. Se comparan la tabla anterior con Hull anterior y los umbrales con Hull actual. Las ramas usan las mismas tiradas por combate, ronda, bando, montura e intento. Los controles reutilizan referencias, por lo que las ejecuciones no son muestras independientes. Se conservan las fichas y los dos manuales sin cambios.
- 105 escenarios y dos reglas por escenario. Hay 59 parejas de simulaciones de 10.000 duelos por regla y 46 de 1.500 por regla, en total 1.318.000 ejecuciones. Incluye los doce cruces de Tier entre cuatro cascos comunes, los diez cascos MR ×3 contra la Corvette, cambios de iniciativa, tácticas y equipo. El barrido prueba individualmente las 46 monturas con dados que pueden disparar fuera de abordaje, en una batería completada con Mass Drivers. Quedan fuera Boarding Torpedo, EMP Burst, Tow Cable y Salvage Beam. Se aplican las familias por Tier y alcances del VTT. Las nueve medianas de Rust & Steel consumen los 2W que imprimen sus fichas. El VTT aún indica 1 para esas entradas. Las armas sin coste explícito usan el del catálogo.
- Se alterna quién empieza entre duelos. Cada bando actúa en bloque, en el mismo orden durante ese duelo. Tripulación con Duality, +2 de atributo por puesto, piloto, sensores, ingeniería y hasta dos artilleros. Adversario con d20, +0 a los ataques y +1 para pilotar y reparar. La referencia supone Standard, batería orientada a proa, motor Combat, evasión bajo fuego, Sensor Lock de la tripulación y todos los puestos disponibles. El adversario puede usar todas sus monturas listas y una acción de sistema. Es un supuesto de concentración de fuego. No todas las configuraciones de arcos permiten esta salva.
- Se modelan críticos, ventaja, alcance, Guided, Rapid Fire, Slow, estados de sistemas, penalización a 1–2 Hull, escudos, Plasma y propiedades de daño. Heat de 1 por disparo, 2 si es Energy, +1 por Overheat y coste de motor. Al sobrepasar el límite se aplica la pérdida de Integrity, la prueba del motor y la visibilidad. El ingeniero prioriza reparar a DC 15 un sistema a 0, después ventilar, enfriar o redirigir 2 Slots de popa. Las reparaciones no recuperan Hull. Los sistemas empiezan a 3. Se incluyen las bonificaciones de los Dreadnoughts y la absorción del Heavy Cruiser de Rust & Steel.
- El simulador comparte `resolveHullHit`, `recoverArcs`, el catálogo y los alcances con la aplicación. Modela también reglas que la escena no automatiza por completo, como el Heat por disparo. No reproduce una partida de red. Omite capitán, especializaciones, rotación libre, escoltas, cazas embarcados, módulos, Stress acumulado y salida del combate. Se detiene en Hull 0 antes de los desenlaces narrativos o al completar 60 rondas. No hubo empates. Las tasas usan todos los duelos y los percentiles de derrota solo las derrotas.

### Lectura de resultados

La Corvette del Corebook equipa Plasma Cannon y Medium Slug Cannon. El Heavy Cruiser del Corebook lleva Mass Driver, Heavy Plasma Lance, Capital Missile y Singularity Cannon. Los demás cascos MR ×3 se equipan en ese orden, añadiendo un Mass Driver y otra Heavy Plasma Lance para completar cinco y seis monturas.

| Rival del Corebook | Corvette a 0 en ronda 1 antes / ahora | Victoria de Corvette antes / ahora | Mediana de derrota antes / ahora |
| --- | ---: | ---: | ---: |
| Frigate | 0,30 / 3,17 % | 56,42 / 52,49 % | 3 / 3 |
| Heavy Cruiser | 26,92 / 40,52 % | 8,67 / 7,87 % | 2 / 2 |
| Dreadnought | 37,57 / 52,17 % | 1,18 / 1,00 % | 2 / 1 |

- Frente al crucero, el 21,94 % de todas las Corvette cae sin llegar a disparar y el 87,37 % cae antes de terminar la tercera ronda. Solo el 0,06 % de los duelos registra desbordamiento de Heat y el 0,04 % un intento de reparación. En el control de desgaste con Light Autocannon esas tasas suben al 74,18 % y 55,02 %. La simulación anterior de una montura por bando infravaloraba el riesgo inicial.
- La misma tirada con los umbrales actuales y ambos Hull antiguos produce un 27 % de caídas en la primera ronda. La reducción a 17 de Hull explica casi todo el incremento inicial. Con solo las dos primeras monturas del crucero en arco, el riesgo actual baja al 12,24 %. Si la Corvette usa Overdrive cuando tiene margen, baja al 28,49 % con las cuatro en arco.
- El ensayo con 20 Hull solo en la Corvette deja el riesgo en 32,25 % contra el crucero, pero sube su victoria frente a la Frigate al 62,19 %. Sigue pendiente probar en mesa la distribución de arcos y el tiempo para responder antes de revisar Hull. Ninguna de estas variantes cambia los valores publicados.

Verificación final de esta revisión. Se reprodujeron las 210 filas con la misma semilla. Pasaron los 783 casos de `npm test`, la compilación con el aviso de tamaño de los paquetes y la revisión de español e inglés. En Chrome se comprobaron todos los selectores del informe y el ancho móvil de 375 px.

## Hull, arcos y diferencia de Tier · 13 de diciembre de 2026

Esta revisión sustituye los valores de Hull al 75 %, el supuesto de todas las monturas a proa y la penalización de [Capital] contra Tier 1. Se conservan Major, Severe, Overkill, MR, dados y escudos. Las reglas figuran en Corebook capítulo 17 (pp. 162–163) y Rust & Steel capítulos 12 y 13 (p. 210).

- **Sustituido el 14 de diciembre de 2026 (decisión del usuario): el tamaño se compara por Mount Rating (Small ×1 · Standard ×2 · Capital ×3), no por Tier; ver «La Desventaja dice de dónde viene».** Antes: comparar el Tier del casco atacante con el del casco objetivo en cada ataque entre naves. Un Tier hacia abajo aplica −2 a la tirada. Dos o más aplican −2 y Desventaja. Ventaja cancela la Desventaja y deja el −2. A igual Tier o hacia arriba no hay ajuste. Se aplica una sola vez, también en [Capital]. Las criaturas y la escala personal conservan sus procedimientos. Un impacto de MR ×3 mantiene todo su multiplicador.
- El arco de tiro se mide desde el atacante en el plano horizontal. Cada sector ocupa 90° y en la frontera se usa el siguiente en sentido horario desde proa. La altura sí cuenta para la distancia. El arco de escudos se calcula desde el defensor. La secuencia de instalación por defecto es torreta, proa, proa, babor, estribor, popa y se repite por montura, independientemente de los puntos que cueste. Spinal y Fixed-Forward solo disparan a proa. Las demás admiten asignación explícita. Ni Sensor Lock ni flanquear permiten disparar fuera de arco.
- El Hull de los 54 perfiles es el 90 % del original redondeado al entero más cercano con medios hacia arriba. La Corvette pasa de 17 a 20 y el Heavy Cruiser común de 30 a 36. Un Light Missile de 22 tras MR contra la Corvette a 20 Hull con umbrales 6/12 deja 16 si el arco está vacío o 17 si absorbe 6. El ajuste es común a toda la flota.

### Pruebas y resultados

- [Balance de 54 perfiles](System/Balance_naval_12.7.csv). Se simularon 648.000 partidas con seis niveles de Hull del 75 al 100 % en pasos de 5, contra Courier, Corvette, Frigate y Heavy Cruiser, 500 por combinación. Las filas publicadas corresponden al 90 %. Con los arcos y la regla de Tier nuevos, al pasar del 75 al 90 % la proporción media de caídas en la primera ronda baja del 5,12 al 3,56 % y la media de las medianas de duración sube de 4,23 a 4,83 rondas. Se eligió el 90 % para dar tiempo de respuesta sin superar cinco rondas en esa medida. Es una decisión de diseño para probar en mesa.
- [Comparador sin conexión](System/Duelos_navales.html) y [datos completos](System/Duelos_navales.csv). Se simularon 1.978.000 duelos, con 92 escenarios de 10.000 y 46 de 1.500 por versión. Se reutilizan las tiradas entre variantes con semilla 1271213. Se evalúan 46 monturas con daño. Boarding Torpedo requiere abordaje y EMP Burst, Tow Cable y Salvage Beam carecen de dados de daño.
- Contra el Heavy Cruiser común, la Corvette gana el 7,87 % con la revisión previa y el 67,10 % con la nueva. Con los nuevos Hull y arcos sin la diferencia de Tier gana el 12,94 %. El crucero acierta el 8,79 % con la regla nueva. La Corvette cae sin disparar en el 1,12 % de los duelos, en la primera ronda en el 2,86 % y hasta la tercera en el 18,15 %. Mediana de duración de cinco rondas y de tres entre derrotas.
- Si el crucero lleva uno, dos o cuatro interceptores, la Corvette gana el 44,28 %, 31,36 % y 11,19 % respectivamente. Contra el Volkov Devastator aislado gana el 38,59 %. La diferencia de Tier favorece mucho a los pequeños. Un MR ×3 aislado puede perder la mayoría de sus duelos. Falta contrastar este efecto en mesa.
- El modelo usa iniciativa alterna entre partidas, hasta dos artilleros de jugador con +2, adversario con d20 y +0, maniobras, Sensor Lock, disparos en arco, Heat, refrigeración y reparación de sistemas. Las escoltas empiezan desplegadas y actúan tras el crucero. La Corvette concentra su fuego en el crucero. No hay coste de lanzamiento, retirada, módulos opcionales ni rotaciones libres. Termina a 0 Hull o 60 rondas. El informe detalla los supuestos y las propiedades de los libros simuladas que aún requieren intervención del Keeper.

### Implementación y verificación

- `src/naval/mountRules.js` y `formation.js` comparten las reglas de arco y Tier. `actions.js` valida el índice de montura incluso con armas duplicadas. `screen.js` muestra el ajuste al apuntar y solo añade el d6 y el rótulo de ventaja o desventaja cuando corresponden. El contacto público expone Tier y mantiene privados los datos de su ficha. El Keeper asigna arcos desde Avanzado y en la ficha de la nave de jugadores. La creación de contactos y el simulador cuentan los 2W de las nueve monturas medianas de Rust & Steel. Una lista de armas vacía se respeta.
- `src/naval/migrateHull.js` reconoce los máximos originales de fichas sin umbrales y los de la revisión intermedia con umbrales. Conserva la proporción de Hull, los ceros y los umbrales personalizados. Mantiene máximos desconocidos y marca la revisión 2 para evitar reaplicarla. Copia de seguridad antes de migrar una campaña real.
- Reproducir con `node scripts/naval-duels.mjs --scan` y `node scripts/naval-duels.mjs --json`. El comando `npm run simulate:naval` documenta el ajuste histórico de umbrales. Se reprodujeron las 276 filas del informe. Se comprobaron los 138 selectores de escenario y 375 px de ancho en Chrome. En el VTT se verificaron los dos clics, la cancelación del d6 conservando −2, el lanzamiento 3D de daño, la tarjeta y el ajuste del Keeper de 26 a 27 con escudos 6 y Hull 20 → 17.
- Pasaron 786 pruebas de `npm test`, `npm run build` con aviso de tamaño de paquetes y `npm run test:i18n` en español e inglés. El paquete `VeilFarers_12.7_Handover_Arcos.zip` incluye originales, controles, informe y PDF de 208 y 304 páginas. Se verificaron los 54 perfiles en los originales, fuentes de maquetación y VTT y las 124 sumas SHA-256. Pendiente la prueba en mesa. No se ha desplegado el portal.

## Batallas espaciales de cine y televisión · 13 de diciembre de 2026

- [Estudio, reglas de misión y fuentes](System/Batallas_espaciales.md) y [32 variantes en CSV](System/Batallas_espaciales.csv). Se modelan Yavin, Endor, Scarif, Mutara, Donnager y Nueva Cáprica. La prueba adicional compara escuadrones y escoltas contra un Heavy Cruiser. Los perfiles de las obras, las dificultades de escena y las órdenes son aproximaciones para el estudio. Las reglas del VTT y los libros siguen sin cambios.
- Ejecutar `node scripts/naval-cinema.mjs` desde la raíz para obtener el JSON. Importa los procedimientos de `scripts/naval-duels.mjs` sin ejecutar los duelos anteriores al importar. Semilla 1271214. Se repitieron 320.000 combates y se comprobó la igualdad de los resultados y los 96 porcentajes de iniciativa. Ambos bandos tiran como PNJ. No confundir las probabilidades con las del informe previo de tripulación jugadora contra Keeper.
- Contra el crucero, un caza gana el 5,53 %, tres ganan el 80,72 % y esos tres contra dos escoltas y el crucero ganan el 37,95 %. Seis contra el crucero y cuatro escoltas aún ganan el 93,93 %. En Endor, tres cazas consiguen vaciar el arco al menos una vez en el 99,95 % sin reducir el Dreadnought a 0 Hull en tres rondas. Separar siempre victoria por misión y por daño.
- Pendiente de contraste en mesa con activaciones intercaladas, cambios de rumbo, fuego repartido y acciones de lanzamiento. Los efectos de puntos débiles, colisiones y desvío de perseguidores no son reglas nuevas. La reproducción de las 276 filas del estudio previo no mostró diferencias. Pasaron 786 pruebas y la compilación, con el aviso de tamaño de paquetes.

## Sensación de escala de las capitales · ensayo del 13 de diciembre de 2026

El objetivo del usuario es que la diferencia de tamaño se perciba en la mesa. Las naves pequeñas deben poder cumplir una misión decisiva contra una capital antes de consumir su Hull. El tamaño teórico se asignaría al diseñar cada clase, sin calcular esloras, usar la escala de la miniatura ni añadir operaciones durante el ataque. **Es un ensayo de balance. El catálogo, los libros y las campañas conservan sus valores.** Rust & Steel §12.6 ya trata las estructuras de Tier 5 como escenarios con zonas, objetivos vitales y reloj de amenaza.

- [Datos de las 44 variantes](System/Escala_capital.csv). Ejecutar `node scripts/naval-hull-scale.mjs` para regenerar el JSON. Se reutiliza `fight` de `scripts/naval-cinema.mjs` con semilla 1271214. Los factores de Heavy Cruiser y Dreadnought comunes ensayados son 1/1, 3/4, 4/6 y 6/8. Se escalan ambos bandos. Permanecen MR, Tier, umbrales, escudos, armamento y acciones. En el JSON, x es caza, i interceptor, c Corvette, h Heavy Cruiser y d Dreadnought. La primera letra de la defensa designa el objetivo.
- 440.000 partidas, 10.000 por combinación, ambos bandos como PNJ, mitad con cada iniciativa. Se mantiene la proa enfrentada a Standard. Los atacantes concentran salvas en el objetivo principal y los defensores disparan al primer atacante operativo. Los críticos con pérdida de Hull se asignan a la primera montura accesible operativa. La apertura del arco hasta R3 y la pérdida de una montura hasta R6 se miden al final de cada salva con el defensor aún vivo, aunque después se recupere. Si se termina antes de R6, se conserva el último estado para las medias. Los porcentajes de Hull 0 son acumulados sobre todas las partidas. La mediana es de duración hasta cualquier desenlace o el límite de 60 rondas.
- Hipótesis para mesa. Heavy Cruiser de 36 a 144 por factor 4 y Dreadnought de 47 a 282 por factor 6. En sexta ronda frente a seis cazas quedan de media el 54,59 % y el 78,62 % de Hull respectivamente. En ambos casos el 69,70 % registra al menos una montura inactiva antes del cierre de R6. La mediana del duelo entre cruceros idénticos pasa de 2 a 8 rondas y entre acorazados de 3 a 15.
- Límite del ajuste. Contra seis cazas, el acorazado de 282 no cae en diez rondas, pero cae en el 64,36 % hasta R60. Contra doce, en el 100 % hasta R60, con mediana de 14 rondas. El crucero de 144 contra seis pasa de un 93,70 % de caídas hasta R60 sin escolta a un 0,46 % con cuatro interceptores. Importan la escolta, la retirada, el plazo y las vulnerabilidades que declare el Keeper. Queda probar el ritmo con jugadores. No hay un límite oficial de diez rondas.
- Verificación. Las 32 variantes del estudio cinematográfico se reprodujeron sin cambios. Pasaron 786 pruebas y la compilación con el aviso de tamaño de paquetes.


## Batallas famosas y objetivo cinematográfico · 14 de diciembre de 2026

- **Criterio del usuario:** las simulaciones no tienen que ser realistas. Tienen que dar resultados proporcionados y situaciones cinematográficas, y ese es el objetivo real del combate naval. Con las reglas 12.8 (tamaño por MR y blindaje) lo consiguen. Para valorar futuros cambios de reglas hay que preguntarse si siguen creando escenas así.
- [Estudio](System/Batallas_famosas.md) y [datos](System/Batallas_famosas.csv). Ejecutar `node scripts/naval-famous.mjs` (JSON) o `--csv`, semilla 1281214, 10.000 partidas por variante. Los dos bandos tiran como PNJ.
  - Tantive IV contra un Star Destroyer (Corvette contra Dreadnought): 0,04 %, cae en 2 rondas.
  - Resurrection Ship: 85,32 % de frente, 99,98 % con emboscada.
  - Talyn contra el Command Carrier (Frigate contra Dreadnought): 6,27 % convencional, 26,16 % desde el hangar.
  - Balance of Terror: la Enterprise gana el 80,57 % sin camuflaje y el 47,26 % contra el ataque camuflado.
  - Daedalus Attack (Dreadnought contra Dreadnought): 49,76 % de frente, 96,97 % con embestida.
  - La sorpresa (sin acción en la primera ronda, Exposed y, opcionalmente, sin escudos) es una hipótesis del estudio, no una regla de los libros.
- Al repetir `scripts/naval-cinema.mjs` con las reglas actuales, los cazas pierden mucha fuerza contra las capitales: tres cazas contra un Heavy Cruiser pasan del 80,72 al 29,07 %. Las cifras de `System/Batallas_espaciales.*` son de 12.7. Pendiente de probar en mesa si se quiere que los escuadrones sean decisivos.
- **Copias de los libros en `System/`:** `System/VeilFarers_Corebook_12_7_FULL_SOURCE.md` y `System/VeilFarers_Rust_and_Steel_12_7_FULL_SOURCE.md` ya llevan la regla de tamaño por MR, el ejemplo nuevo y [Capital]. Se mantienen el nombre y la versión 12_7 porque los scripts y las pruebas los usan. La edición 12.8 completa está en el paquete editorial `VeilFarers_12.8_Handover_MR.zip`.

## Tier DC · fichas del VTT al día · 22 de diciembre de 2026

Revisión pedida por el usuario. La regla estaba en los libros y en la biblioteca de entornos, pero faltaba en datos generados que no se habían regenerado.

- **Regenerado desde `System/`:** `src/creator/data/powers.json` (Drone Whisper y System Jackknife), `src/weaponGlossary.json` (Biometric) y `public/campaigns/hearts-in-the-void.json` (texto de Sensor Lock y ficha de nave por defecto actual; la anterior ya se migraba al cargar). `src/equipmentBooks.json` no cambia.
- **A mano, porque no tienen generador:** `src/cardSummaries.js`, `scripts/domain-card-text/tech.mjs` (ES y EN; quien tenga cartas impresas debe reimprimir esas dos) y `src/creator/data/humanInheritance.json` (Neural Inhibitor y Sensor Ghost, que pasa de 15 a 20).
- **Pantalla del Keeper** (`src/keeperScreen.js`): la tarjeta de dificultades explica la Tier DC en ES y EN.
- **Daño de sistemas:** la etiqueta «Cargo» sale como «Carga» en español. La ventana de daño se probó en Chromium a 1280×800 y 390×844 con un store simulado: se elige sistema y «Datos previos», y la orden sale bien.
- **Libro:** Hearts in the Void reimprime los dos Powers y tenía el texto antiguo. Corregido en `System/` y en el paquete `VeilFarers_12.8_Handover_TierDC_v2.zip`, que sustituye a `…_TierDC.zip`. Mismas 138 páginas, sin errores.
- **Al cambiar un texto de `System/`:** ejecutar `python3 scripts/build-powers.py`, `build-weapon-glossary.py`, `build-equipment-books.py` y `npm run build:hearts`, y revisar los tres archivos a mano.
- `tests/tier-dc-content.test.js` vigila que no vuelva la escala antigua.
- **Comprobado:** `npm test` (806), `npm run build` y `npm run test:i18n`.
- **Pendiente:** el trabajo de esta rama desde el PR 52 no está en `main`; probar en mesa los lugares de Tier 3 y 4.

## Tier DC · regla general · 14 de diciembre de 2026

Decisión del usuario: la escala de Sensor Lock pasa a ser el estándar para todo lo que se haga contra algo con Tier («mucho más llevadero una regla general fácil de recordar»). También eligió:
- unificar los Tier de lugares de Keeper’s Companion y Alien Species;
- mantener la DC impresa de los Powers.

**Regla** (Corebook, capítulo 9, tras la tabla de Difficulty Classes): una tirada que supera algo con Tier que juega en contra usa Tier 1 DC 10, Tier 2 DC 15, Tier 3 DC 20, Tier 4 DC 25 y Tier 5 DC 30.
- Cuenta como «algo con Tier»: cerradura, seguridad, red, dron, IA, vehículo, nave o lugar con Tier impreso.
- Sin Tier impreso, lo fija el Keeper; un vehículo es Tier 1.
- Las circunstancias mueven un peldaño o dan Ventaja o Desventaja.
- Nunca contra criaturas o personajes.
- Nunca para el equipo propio.
- Nunca en lugar de la DC impresa de un Power, salvo Drone Whisper y System Jackknife, que ya escalaban con el objetivo.

**Libros** (paquete `VeilFarers_12.8_Handover_TierDC.zip`, que sustituye a `…_SensorLock.zip`):
- Corebook: regla, Sacred System Bible (fila «DC ladder»), consulta rápida, glosario, cerradura de drones comunes, los dos Powers y Sensor Lock.
- Rust & Steel: nueve objetos y acciones, más la tabla Security Level, que ahora indica el Tier. La caja biométrica (Tier 2) baja de 20 a 15 y el emisor de señuelos (Tier 3) sube de 15 a 20.
- Keeper’s Companion y Alien Species: 144 Tier de lugares, de los que cambian 76; Tier 3 pasa de 15 a 20 y Tier 4 de 20 a 25. Los rasgos Lockdown y Life Support Hack usan la Tier DC del lugar.
- Mismas páginas en los cinco libros, controles sin errores e historial en los cinco.
- Las copias de `System/` llevan el mismo texto, sin historial.

**Sin cambios a propósito:**
- Powers con DC propia.
- El objeto de reliquia que abre cerraduras.
- Municipal Interface.
- Reparación y mejoras propias.
- Peligros y reacciones de criaturas.
- Tiradas sociales (Checkpoint).
- Active Scan.
- DC de aventura en Hearts in the Void.

**VTT:**
- Sensor Lock usa `lockDC` (`src/naval/mountRules.js`).
- La biblioteca de entornos (`scripts/encounter-library.mjs`) lee los Tier de lugares de la copia `System/VeilFarers_Keepers_Companion_12_7_FULL_SOURCE.md` al compilar, así que ya ofrece la nueva DC: los 39 entornos usan 10/15/20/25.
- `tests/encounter-rules.test.js` comprueba la escala en The Bridge.
- Las demás tiradas las fija el Keeper.
- `npm test` (803) y `npm run build` correctos.

**Pendiente:** probar en mesa, sobre todo los lugares de Tier 3 y 4.

## Sensor Lock por Tier · 14 de diciembre de 2026

Decisión del usuario: «El sensor lock debería ser a dificultad según el tier de la nave». Sustituye la DC por banda de distancia (Adjacent 5 … Extreme 25).

- **Regla:** Knowledge sin modificar contra el Tier del objetivo, que son los peldaños Easy a Nearly Impossible de la tabla de Difficulty Classes del Corebook.

  | Tier del objetivo | DC |
  | --- | --- |
  | 1 | 10 |
  | 2 | 15 |
  | 3 | 20 |
  | 4 | 25 |
  | 5 | 30 |

  - La distancia solo decide si el blanco está en alcance de sensores.
  - Siguen igual la ruptura del Lock por bandas, el Lock obligatorio en Extreme y la DC por banda de Active Scan.
  - Un vehículo sin Tier impreso usa Tier 1.
- **VTT:**
  - `lockDC(tier)` y `crewTier(ship)` en `src/naval/mountRules.js`.
  - `sensorLock` (`actions.js`) usa el Tier del contacto (`contactTier`) o el de la nave de la tripulación cuando la fija una nave del Keeper.
  - La carta de Sensores (`stationCards.js`) y el botón «Sensor Lock · DC» del aviso de puntería (`screen.js`, antes fijo en 25) muestran esa DC.
  - Se retiró `sensorDC` de `encounter.js`.
  - ARES está retirado y no forma parte del VTT (aclaración del usuario). Quedan en el repositorio los restos `spaceCombatUI.js`, `spaceCombatState.js`, `spaceScene3d.js` y `spaceCombatRules.js`, con `tests/space-combat.test.js`; siguen con su DC por banda y no se han tocado. `formation.js` y `flight.js` importan aún ayudas de `spaceCombatRules.js`, así que borrarlos exige mover antes esas funciones.
- **Pruebas:** prueba nueva en `tests/naval-encounter.test.js` (Tier 2 da DC 15, Tier 4 da DC 25, la nave de la tripulación de Tier 1 da DC 10). Se ajustaron tres pruebas que fijaban la DC por banda. `npm test` (803) y `npm run build` correctos.
- **Simulador:** `scripts/naval-duels.mjs` usa la DC por Tier; `--band-lock` reproduce la anterior. La Corvette pasa del 21,47 al 20,65 % contra el Heavy Cruiser. El efecto es pequeño porque los duelos empiezan en Standard, con DC 15 en los dos casos. Los estudios de batallas (`naval-famous`, `naval-cinema`) cambian poco y no se han regenerado.
- **Libros 12.8:**
  - Cambiado en el Corebook (capítulo 17 y Sacred System Bible), Keeper’s Companion, Rust & Steel y Hearts in the Void. Historial en los cuatro. Mismas páginas.
  - Paquete `VeilFarers_12.8_Handover_SensorLock.zip`, que sustituye a `…_SystemDamage.zip`.
  - Las copias de `System/` llevan el mismo texto de regla.
- **Ampliada a regla general:** ver «Tier DC · regla general».

## Daño de sistemas · regla opcional · 14 de diciembre de 2026

Propuesta del usuario tras comparar con otros sistemas de combate naval (la comparativa no se guardó, a petición suya): «en daños de +3 hp en un solo golpe uno de los sistemas principales sale dañado». Decisiones del usuario:
- Tabla d8 con más sistemas. Si la tripulación (o el atacante) tiene datos de la nave, elige el sistema; si no, tirada.
- «Dañado no significa inutilizado»: pierde resistencia (1 de Integrity).
- Efecto escalonado, como **regla opcional**. «2 aplica un −1».

**Regla:**
- **Disparo.** Un solo impacto a escala de nave que quita 3 o más de Hull, contado después de escudos, umbrales, Overkill, blindaje de capital y Ship of the Line. Solo naves. No cuentan la pérdida directa ni el Calor. Cada disparo de Rapid Fire es un impacto aparte.
- **Elección o d8.** Con datos del blanco (Sensor Lock con éxito contra él en esta escena, o conocimiento previo que el Keeper acepte) el atacante elige. Si no, d8: 1 Primary Drive, 2 FTL Drive, 3 Sensor Array, 4 Comms Array, 5 Life Support, 6 Weapons, 7 Cargo, 8 a elección del atacante.
- **Integrity.** 3 intacto; 2 = −1 a las tiradas de ese sistema; 1 = −1 y Desventaja (se mantiene el −1 para que el efecto nunca baje, porque la Desventaja no se acumula); 0 = fuera de servicio. Con la regla activa el escalonado se aplica a cualquier pérdida de Integrity, también la de críticos.
- **Efectos por sistema.**
  - Drive: maniobras de piloto; con 1 o menos no admite Overdrive; a 0 solo Cruise y sin maniobras.
  - Sensors: Sensor Lock; a 0 no hay fijación.
  - Weapons: ataques; a 0 no dispara.
  - FTL, Comms, Life Support y Cargo: recordatorios en el registro, los resuelve el Keeper. Life Support a 1: cada tripulante sin traje sellado marca 1 Stress al final de la escena; a 0, por ronda (el VTT lo anota al cerrar la ronda).
- **Reparación.** Sin cambios.

**VTT:**
- `src/naval/systemDamage.js`: tabla, umbral, penalización escalonada, datos (`scanned`) y tirada.
- `src/naval/actions.js`:
  - orden del Keeper `systemDamage {on}`, desactivada por defecto en cada escena (`n.systemDamage`);
  - `settleDamage` daña el sistema al aplicar el daño (campos `system` e `informed`);
  - penalizaciones en piloto, Sensor Lock y disparos de tripulación y Keeper;
  - motor fuera de servicio, Overdrive y nota de Life Support al cerrar la ronda.
- El Sensor Lock con éxito marca `contact.scanned` (tripulación, visible en la vista pública) o `privateShip.scanned` (naves del Keeper, privado). `wreck` lo borra.
- `encounter.js` valida y filtra los campos nuevos.
- `screen.js`:
  - botón «Daño de sistemas» en la ficha propia del Keeper, junto a sigilo;
  - etiquetas de etapa en las fichas;
  - en la ventana de daño, si el golpe quita 3+ y el blanco sobrevive: quién elige, «Datos previos» y botones de sistema.
- La tripulación solo ve el sistema dañado de un contacto si lo eligió con datos.
- Cargo añadido a la ficha de la nave (`starshipSheetData.js`).

**Simulación:** `node scripts/naval-duels.mjs --system-damage` (añadir `--system-choose` para que ambos bandos elijan Weapons). Sin la opción, la salida es idéntica a la anterior. Con la regla, los sensores solo dan Desventaja al disparar a 0, como en el VTT. Victorias de la Corvette con la regla:

| Rival | Sin regla | d8 | Eligiendo Weapons |
| --- | --- | --- | --- |
| Frigate | 52,34 % | 55,81 % | 65,25 % |
| Heavy Cruiser | 21,47 % | 27,75 % | 43,05 % |
| Dreadnought (preserved) | 11,18 % | 16,12 % | 30,64 % |

La regla favorece al pequeño, porque la capital encaja más golpes de 3+. Elegir con datos pesa mucho: eso premia el Sensor Lock, que es lo buscado.

**Pruebas:** nuevas pruebas en `tests/naval-encounter.test.js` y `tests/naval-sidebar.test.js` (JSDOM: ventana de daño con d8, «Datos previos» y sistema elegido; interruptor en la pestaña Avanzado de la ficha propia). Cubren:
- desactivada no hace nada;
- d8, el 8 y golpe pequeño;
- elección tras Sensor Lock;
- −1 y −1 con Desventaja en el Keeper y la tripulación;
- armas a 0, Overdrive y motor a 0;
- Life Support.

`npm test` 802, `npm run build` y `npm run test:i18n` (1080 ES / 1019 EN, sin cruces) correctos.

**Libros:**
- Recuadro «GEAR 2, SYSTEM DAMAGE *(OPTIONAL MODULE)*» en el Corebook, capítulo 17, tras el párrafo «System damage» (p. 164). Define adopción, disparo, tabla d8, etapas, tiradas por sistema e interfaz con el Core, como exige la Sacred System Bible para módulos opcionales.
- Rust & Steel lleva un recuadro corto en Ship Damage Resolution (p. 176). Cuenta el Hull tras Ship of the Line y aplica las etapas a [EMP] e [Ion].
- También se actualizaron la línea de la Biblia «A noncritical hit causes no System Integrity loss…» y el glosario de Integrity.
- En los libros, Weapons es una montura: la elige la tripulación objetivo, alcanzable por el arco. En el VTT es un único sistema.
- Historial 12.8 en el Corebook (Appendix C) y en Rust & Steel.
- El Corebook pasa a 209 páginas y 138 tablas. Rust & Steel se queda en 304.
- Los controles no dan errores y el texto solo cambia donde se quería.
- Paquete `VeilFarers_12.8_Handover_SystemDamage.zip`, sucesor de `…_MR.zip`, con MANIFEST, VALIDATION, DEPLOY_SUMMARY, HANDOVER y SHA256SUMS actualizados.
- Las copias `System/VeilFarers_Corebook_12_7_FULL_SOURCE.md` y `System/VeilFarers_Rust_and_Steel_12_7_FULL_SOURCE.md` llevan el mismo texto de regla, sin historial.

**Pendiente:**
- Conflicto previo: el Corebook dice «Sensor damage imposes Disadvantage on Gunner attacks», mientras que el VTT solo la aplica a 0. No se ha tocado.
- FTL, Comms, Cargo y Life Support a 1 quedan como recordatorio, sin automatizar.
- No se ha revisado en un navegador real la ventana de daño con los siete botones de sistema; solo con JSDOM.

## Blindaje de capitales · ensayo conceptual del 13 de diciembre de 2026

[Comparación de las tres reglas](System/Blindaje_capital.csv). La alternativa más reciente del usuario es restar 1 a la pérdida de Hull por impacto de arma recibido por una capital. Este ensayo precede a la adopción de −1 de Hull por impacto, detallada en la sección siguiente.

- Se ensayó la regla publicada frente a dos variantes. Tras los escudos del arco y los umbrales efectivos con Overkill, solo en defensores de Tier 4, la primera variante cambia exclusivamente la pérdida de 1 a 0 y la segunda aplica `Math.max(0, loss - 1)` por impacto. Un ataque bloqueado sigue en 0. No se toca el daño bruto, el gasto de escudos ni el daño directo. En el modelo un crítico que deja 0 de pérdida no daña la integridad del sistema por crítico.
- 480.000 partidas en copias de los simuladores de 1551f45. Para reproducir, usar en `scripts/naval-hull-scale.mjs` solo los factores [1,1], añadiendo a las 11 parejas los cruces x/h, x/d, xxx/d, c/h y c/d. Cambiar localmente la variable `loss` en `impact` de `scripts/naval-duels.mjs` tras calcular el daño y antes del rasgo de placas si `t.h.tier===4`. 10.000 por pareja y variante con la misma semilla e iniciativa del ensayo de escala. Los 11 controles comunes coincidieron. Se usan el Heavy Cruiser y el Dreadnought comunes de 36 y 47 Hull. No se ensayó la acumulación con Ship of the Line del crucero de Rust & Steel, que ya resta 1 en los dos primeros impactos que llegan al casco.
- Seis cazas contra Dreadnought, porcentaje a 0 Hull hasta R10 en orden actual, solo Minor y −1 por impacto, 99,75 %, 89,11 % y 1,20 %. La última variante sigue permitiendo inutilizar una montura hasta R6 en el 67,95 % y el acorazado cae en el 90,71 % hasta R60. Contra el Heavy Cruiser sin escolta el riesgo a R10 con −1 es 69,56 % y con cuatro interceptores es 7,25 %. Las medianas de duelos entre iguales permanecen en dos rondas para cruceros y tres para acorazados. Queda decidir en mesa la interacción con rasgos y objetivos narrativos.

## Blindaje de capitales y poderes de tripulación · 13 de diciembre de 2026

Se adopta la variante −1 del ensayo anterior. Se mantienen los valores publicados de Hull, MR, umbrales y arcos. Los estudios Duelos_navales, Balance_naval, Batallas_espaciales y Escala_capital son históricos, previos al blindaje. Para reproducir los duelos anteriores con scripts/naval-duels.mjs usar `--pre-armor`. [Estudio de los poderes con blindaje](System/Tripulacion_naval.md).

- Corebook y Rust & Steel, fuentes 12.7 en System y paquete editorial de blindaje. Una nave Tier 4 resta 1 de la pérdida de Hull por impacto después de escudos, umbrales y Overkill, mínimo 0. Minor, Major y Severe quitan 0, 1 y 2. Se mantienen los Slots gastados y la pérdida directa no se reduce. En combate se acumula Ship of the Line del Heavy Cruiser de Rust & Steel en los dos primeros impactos que aún causarían pérdida de Hull. El crucero común no tiene ese rasgo.
- src/naval/hull.js centraliza el cálculo, incluido el Tier por catálogo para contactos antiguos. encounter, actions, screen, spaceCombatRules y starshipManager lo usan en resolución, ficha, vista previa y registro. El contador de Ship of the Line pertenece al encuentro. Fuera del encuentro se aplica solo el blindaje general.
- En las cartas de estación, el jugador decide cuándo activar. Veil-Sight cobra Stress y Hope/Effort, permite recuperar 1 de integridad en un sistema propio dañado o tirar 2d8 + atributo neural sin escudos ni MR adicional, con revisión del Keeper. Previsión queda narrativa. Find the Angle permite cobertura de +2 Evasion esta ronda. Thread the Needle niega el arco fijo encarado y la exposición frente al contacto. La versión mayor elige sector y permite al siguiente artillero ignorar la última regeneración. Es una abstracción de arco sin trasladar el modelo 3D.
- Overclock permite elegir una montura sin Heavy para dos disparos independientes al mismo blanco, una sola activación, +2 Heat y el desgaste al cierre de ronda. En sensores anula la desventaja por distancia extrema, conserva la de Tier. Se limpian los efectos de ronda. No se ha añadido un cobro universal de calor por disparo. Siguen manuales Chrono-Gift, efectos narrativos, parte de Overclock de motores y escudos y los demás poderes sin automatización específica.
- Verificación con 790 pruebas, compilación (aviso de tamaño de paquetes), test:i18n y pruebas en Chrome de Veil-Sight y disparo doble. Repetidos 50.000 duelos con el cálculo definitivo y coincidencia de ambos JSON del ensayo. En 24.910 crisis, 46,21 % de victorias ordinarias, 63,83 % con piloto, místico y Chrono-Gift, 56,31 % añadiendo sobrecarga sistemática. Falta validar en mesa el ritmo y el coste de gastar recursos al abrir el encuentro. Los dos PDF revisados, el ensayo reproducible y las huellas SHA256 se distribuyen en VeilFarers_12.7_Handover_Blindaje.zip.

## Progresión naval · 13 de diciembre de 2026

[Comparación de atributos](System/Tripulacion_naval.md#progresión-de-la-tripulación--13-de-diciembre-de-2026). El ensayo previo de poderes usaba +2 fijo. Se repitieron 50.000 duelos por configuración y se reprodujeron ambos controles. Sin poderes y con el Heavy Cruiser común, pasar de +2 a +5 solo en artilleros lleva las victorias del 55,89 % al 59,24 %, solo en piloto al 75,54 % y en toda la tripulación al 82,44 %. Atributos elegidos, sin sumar Proficiency personal. La elección de Knowledge y las Experiencias al atacar se implementaron en la entrega de Artillería y poderes de tripulación documentada más abajo. Estudio documental, sin cambios de reglas, código del juego ni libros.

## Frecuencia del combate espacial · 13 de diciembre de 2026

Se mantiene el equilibrio naval actual. En una campaña típica de VeilFarers se esperan de **3 a 5 combates espaciales**. Es una referencia de diseño y el Keeper puede adaptar la frecuencia a la historia. Al ser encuentros ocasionales, importa que la tripulación pueda retomar las reglas con facilidad y que las decisiones y poderes de los personajes cambien el desenlace. La ventaja de una tripulación veterana frente a una capital aislada se considera aceptable. Esta decisión cierra la revisión de equilibrio sin cambios en el VTT ni en los libros.

## Artillería y poderes de tripulación · 13 de diciembre de 2026

Segunda entrega de automatizaciones para el [PR #50](https://github.com/pedroAlTo/Gem_VeilfarersVTT/pull/50). Se mantienen las reglas de equilibrio, los libros y el flujo de dos toques sobre el objetivo. La mención de opciones pendientes en el estudio histórico de progresión queda resuelta para los ataques.

### Ataque desde la ficha lateral

- Al abrir un arma de la tripulación aparecen Finesse (predeterminada) y Knowledge con el modificador del PJ, la lista de Experiencias si tiene alguna válida y las tres opciones de ventaja. Elegir el blanco y volver a tocarlo confirma. Cancelar o cambiar de arma descarta la elección. La nave puede atacar también a criaturas válidas. Las tiradas de adversario del Keeper siguen con d20.
- La interfaz envía el rasgo y la clave de una sola Experiencia. En src/naval/crewPowers.js se valida el rasgo y se consulta experienceSlots de la senda activa en la ficha del actor autorizado. Se admiten bonos de +1 a +5. El cliente no fija el bono. El CHECK de src/gameActions.js aplica una vez el coste normal de 1 Hope para Awakened o gratis para Sleeping, además del resultado de Dualidad, incluso si falla. La aplicabilidad narrativa la deciden jugador y Keeper. Se identifica la elección en el anuncio y registro sin revelar Evasión. Sensor Lock sigue siendo Knowledge sin Experiencias.
- Overclock conserva el rasgo en ambos ataques independientes. La Experiencia elegida solo se invoca en el primero para no gastar otra Hope sin pedirlo. El disparo automático adicional no abre otro selector. La Proficiency personal no multiplica el daño de la nave.

### Cartas de clase y arbitraje

- **Soldier · Fire Discipline.** Seleccionar una nave rival y jugar la carta. Sus arcos cuentan con 2 Slots menos ante disparos de la tripulación. Solo se gastan los Slots que realmente absorben. El primer impacto que llega al casco en la ronda añade la Proficiency del Soldier antes de MR. El Keeper ve el ajuste en la previsualización y el registro privado. Para decidir si llega al casco se comprueba primero el impacto sin ese bono. La primera aplicación válida consume el bono entre daños pendientes de la misma ronda. Cancelar el daño o bloquearlo por completo no lo consume.
- **Scholar · Read the Enemy.** Marcar la nave y pedir al Keeper el dato verdadero. La información se da en mesa. En los disparos y maniobras de piloto que aprovechen esa lectura, activar Read the Enemy para obtener Ventaja. La fijación se gasta al disparar y la lectura sigue activa. Se aplica como máximo un d6 de Ventaja. El estado público omite objetivos ocultos y fichas privadas. Los efectos de Soldier y Scholar se conservan hasta la siguiente acción de puesto de su autor, aproximación al siguiente Spotlight en vuelo libre. Cambiar modo de motor o terminar el daño pendiente no los cancela. Hay una lectura y una disciplina activas a la vez por nave de jugadores.
- **Vanguard · Breach and Board.** Elegir potenciar impacto o abordaje. Potenciar reserva el siguiente acierto de una montura contra una nave, incluso si antes hubo fallos. Sube una banda si el daño atraviesa escudos y se calcula antes del blindaje de capital. El acierto consume la reserva aunque luego se bloquee. El abordaje se declara y se resuelve en mesa.
- **Diplomat · Take the Bridge.** Solo desde Capitán. Al animar a la tripulación paga 1 Stress y después todos los PJ asignados a puestos, incluido el Capitán, eliminan 1 Stress cada uno. El desplazamiento voluntario se hace en el mapa. La otra modalidad se declara para resolver la reacción del comandante en mesa.
- Las cuatro cartas marcan 1 Stress al jugarse. Continúan manuales Chrono-Gift, Cut the Cord, efectos narrativos y partes de Overclock de motores y escudos. La cobertura de Find the Angle y la automatización previa de Mystic y Pilot se mantienen. El Keeper sigue controlando el reparto de Spotlight.

### Código y comprobaciones

- Interfaz en src/naval/screen.js, stationCards.js, space.css e i18nDictionary.js. Resolución en src/naval/actions.js, crewPowers.js y src/gameActions.js. damage.js conserva los efectos con el impacto. hull.js comparte cálculo entre vista previa y aplicación. encounter.js valida y filtra la escena pública.
- 795 pruebas superadas, incluidas cinco nuevas en tests/naval-encounter.test.js. npm run build correcto con el aviso de tamaño de paquetes. npm run test:i18n sin cruces de idioma (1076 textos ES y 1014 EN). En Chrome se verificó Knowledge con Experiencia +4 en el primero de dos disparos de Overclock. En otro combate se combinaron las cartas de Scholar, Soldier y Vanguard, el d6, el daño 3D y la revisión del Keeper con +4 ×2, una banda extra y blindaje −1. Queda probar en una mesa multijugador real.

## Distancias y escala del escenario naval · 13 de diciembre de 2026

Petición del usuario: «las distancias no parecen funcionar» (el Missile Pod no se podía lanzar desde ninguna distancia) y «una opción en escenas para definir la escala del escenario».

- **Causa del Missile Pod:** las reglas de alcance eran correctas (Long–Extreme; en Extreme pide Sensor Lock). Lo que fallaba era la regla al arrastrar una nave. El texto medía la longitud del movimiento y no la distancia a la otra nave. Si la regla marcaba «Long» y se soltaba ahí, la nave podía quedar en Standard o más cerca, fuera del alcance del Pod.
- **Regla de arrastre (`dragRange` en `formation.js`):** mide desde el punto donde caería la miniatura:
  - un contacto, contra la nave de la tripulación;
  - la nave de la tripulación, contra el objetivo o la nave más cercana.
  - Formato: «→ Nombre · 1,49 km · Engagement», con el mismo texto que las fichas y que da la nave al soltarla. ARES sigue midiendo el desplazamiento.
- **Colocación:** antes, una nave añadida cuando no quedaba otra en escena (por ejemplo, tras pasar las demás a la reserva) aparecía en el centro de la mesa con una banda que no le correspondía. Ahora se coloca a su banda desde la nave de la tripulación. El centro solo se usa mientras la nave de la tripulación no se ha movido nunca (`layoutEncounter`).
- **Escala del escenario (pestaña Escenas, solo Keeper, escenas navales):** como los metros por casilla del 2D. Indica cuánta mesa ocupa cada banda.
  - Va de ×0,5 a ×4 en pasos de 0,25, con −/+ y botones rápidos ×0,5 ×1 ×1,5 ×2 ×3 ×4.
  - Se guarda en `n.scale`; ×1 no se guarda. La orden es `NAVAL_KEEPER · sceneScale` (`rescaleScene` en `formation.js`).
  - **Las naves no se mueven:** al cambiar la escala se vuelven a medir las bandas. Con ×2, una nave a 26 u (fuera de Extreme a ×1) queda en Long. Así una mesa muy abierta vuelve a tener alcances jugables. Una primera versión alejaba las naves y conservaba las bandas, pero no resolvía el caso del usuario y se descartó.
  - Bandas, regla, anillos 3D y 2D, alcances y maniobras usan la escala (`bandAt`, `rangeKm`, `sceneRadii`, `sceneBoundaries`, `sceneScale`).
- **Anillos de alcance con nombre:**
  - Cada anillo lleva el nombre de su banda (Adjacent… Extreme). Son términos del Corebook y no se traducen (`data-no-i18n`).
  - Al apuntar, los anillos rodean a la nave que dispara. La franja del arma va en verde y lo que está más cerca que su mínimo, en ámbar. Se ve en 3D y en 2D.
  - La carta del arma lleva `bands: [min, max]`, que `aiming()` pasa a la vista.
  - **Petición del usuario:** los anillos salen nada más elegir el arma, sin haber tocado objetivo, para ver qué queda en alcance. `aiming()` devuelve `{from, id:null, bands}` mientras se elige objetivo.
- **Sensor Lock sin Artillero (corrección):**
  - Sin nadie en Artillería, cualquier puesto dispara (`canFire`), pero el Sensor Lock solo se aceptaba desde Sensores o Artillería. El aviso pedía «Falta Sensor Lock» en Extreme y no salía el botón: el disparo quedaba bloqueado (captura del usuario, nave S4M50N).
  - Ahora `sensorLock` en `actions.js` acepta Sensores o `canFire(n, station)`. `lockStation` en `screen.js` ofrece el botón al puesto que hace de artillero.
  - Si falta el Sensor Array, el aviso añade «Sensor Array fuera de servicio».
- **Arco antes que alcance (corrección, capturas del usuario con S4M50N):**
  - El Missile Pod de S4M50N es de Proa. El Heavy Cruiser estaba a Estribor y la Corvette a Babor (y 6 u por encima). El aviso decía «Falta Sensor Lock (Long–Extreme)» o «Fuera del arco (Long–Extreme)», el mapa ponía «FUERA DE ALCANCE» y el verde cubría todo el anillo.
  - `shotRange` pone el arco primero: «Fuera del arco de disparo (Proa) · objetivo a Babor». Ni Sensor Lock ni alcance lo arreglan; solo girar la nave o cambiar la montura. Devuelve `outOfArc`, y entonces no pide fijación (`needsLock` falso).
  - En el mapa, el objetivo fuera de arco dice «✕ FUERA DE ARCO».
  - La zona verde (y la ámbar) solo cubre el sector de la montura del arma: `arcSector(mount, yaw)` en `formation.js`, con bordes discontinuos en 3D y 2D. Una Turret cubre todo el anillo. Las cartas llevan `mount`.
  - **Alcance siempre visible (petición del usuario, «marca el rango siempre con todas las armas»):** sin arma elegida, los anillos rodean a la nave seleccionada y marcan, más tenues, las zonas de todas sus armas, cada una en el sector de su montura. Para el Keeper, la nave enemiga o criatura seleccionada; si no, la nave de la tripulación. Al elegir un arma se resalta solo la suya, con el ámbar de demasiado cerca. `reachOf()` en `screen.js` pasa `reach {from, armed, zones:[{bands, mount}]}` a `map3d.js` y `map2d.js`. Los ataques de criaturas llevan `bands` (Tentacle y Multi-Limb hasta Standard, Swallow Whole en Engagement).
  - La altura sigue contando para la distancia (decisión vigente), pero los anillos están en el plano. Si la banda en plano (`flatBand`) es otra, el aviso añade «Cuenta la altura (en plano: …)».
- **La Desventaja dice de dónde viene y el tamaño va por Mount Rating (14 dic. 2026, capturas del usuario):**
  - Un Heavy Cruiser (Tier 4, MR ×3) disparaba a S4M50N (Tier 2, MR ×2) con −2 y Desventaja por los 2 Tiers de diferencia. **Decisión del usuario:** el tamaño se compara por Mount Rating, es decir, por escala: un escalón (×3 contra ×2) da −2; dos (×3 contra ×1) dan −2 y Desventaja. Igual o hacia arriba, nada. La Ventaja anula la Desventaja y deja el −2.
  - `contactScale` y `crewScale` en `mountRules.js` (la MR de la ficha; sin ella, la de la escala de su Tier) alimentan `tierPenalty` desde `shotRange`. `publicEncounter` publica `mr` de cada nave junto a `tier`, para que el aviso de los jugadores cuadre.
  - `shotRange` devuelve `sizes`. El aviso dice «MR 3 contra MR 2 · −2» y el registro añade «Desventaja: …» con su causa (`disadvantageWhy` en `formation.js`: MR contra MR, más cerca que su alcance, Long-Range en Extreme o elegida).
  - Un MR elegido a mano (×1/×2/×3 en la ficha) cambia también el tamaño.
  - `scripts/naval-duels.mjs` también compara MR (`--tier-gap` reproduce los estudios con la regla de Tier). Con blindaje, 10.000 duelos: la Corvette gana al Heavy Cruiser común el 21,47 % (55,78 % con Tier); en el escenario con Hull conservado, 23,27 % (50,98 %). Corvette y Heavy Cruiser difieren dos Tiers pero un solo paso de MR, así que el crucero ya no tira con Desventaja. **Criterio del usuario:** el MR es el tamaño de la nave y el Tier su calidad. La calidad ya se refleja en las armas, la armadura y la capacidad de Slots, así que no debe volver a penalizar la puntería. Que el crucero gane más es lo buscado. Los informes Duelos_navales, Balance_naval y Tripulacion_naval son históricos (regla de Tier). Falta probarlo en mesa.
  - **Libros 12.8 (petición del usuario, «corrige los libros… muévelos a 12.8»):** en el paquete editorial (fuera del repositorio), el Corebook (cap. 17, pp. 162–163) y Rust & Steel (cap. 13, p. 210) dicen ahora «Compare the firing hull's Mount Rating to the target hull's Mount Rating…», con el ejemplo del crucero ×3 contra fragata o corbeta ×2 (-2) e interceptor ×1 (-2 y Disadvantage). [Capital] remite a esa comparación. Los cinco libros pasan a 12.8 con entrada de historial; Hearts sigue siendo la aventura 1.0. Se recompusieron con `tools/rebuild.py`, con las mismas páginas (208, 148, 304, 163, 138), tablas y enlaces, y los controles no dan errores. Al cotejar el texto con 12.7, solo cambian la regla, las versiones, el historial y el reflujo del texto. Se entregó `VeilFarers_12.8_Handover_MR.zip`, con su HANDOVER, MANIFEST, DEPLOY_SUMMARY y SHA256SUMS. Falta publicarlo en el portal.
- **Alcance mínimo (decisión del usuario, sustituye «se respetan los mínimos impresos»):**
  - Más cerca que el mínimo del arma, se dispara con Desventaja: `tooClose` en `encounter.js` y `close` en `shotRange`, que suma a `disadvantage`. El aviso dice «Más cerca que su alcance · Desventaja».
  - Más lejos que el máximo, no se dispara.
  - Ejemplo: Missile Pod en Standard, con −d6 de Desventaja.
- **Pruebas:** cuatro nuevas en `tests/naval-encounter.test.js`: la tercera, sin Artillero el Piloto fija el Sensor Lock (con Artillero sentado, no); la cuarta, el sector dibujado coincide con `arcFacing` en 16 rumbos, el aviso de arco va antes que el Sensor Lock y `flatBand` frente a la banda con altura. Se adaptaron las de alcances y catálogo al nuevo mínimo. En Chrome:
  - Al arrastrar la Skarrh, la regla marca «→ USC Vagrant Star · 1,49 km · Engagement» y la nave queda a 1,49 km · Engagement al soltarla.
  - Con la Skarrh a 26 u, a ×1 sale «Fuera de alcance (Long–Extreme)». A ×2 pasa a «260 km · Long» y el Missile Pod impacta.
  - A 8 u (Standard) el Missile Pod dispara con Desventaja: el registro muestra «− d6 (Desventaja)».
  - El Missile Pod impacta a Long.
  - Sin arma elegida: la USC Vagrant Star muestra la Turret alrededor y las de Proa en su sector; al seleccionar la Skarrh como Keeper, los anillos pasan a rodearla con sus armas.
  - Missile Pod de Proa con la Skarrh a Babor: zona verde solo hacia proa, la Skarrh marca «✕ FUERA DE ARCO» y el aviso «Fuera del arco de disparo (Proa) · objetivo a Babor».
  - Sin Artillero sentado: al elegir el Missile Pod salen los anillos (ámbar hasta Standard, verde Long–Extreme). Con la Skarrh en Extreme, aparece «Sensor Lock · DC 25» y la tirada se resuelve.
- **Reverso de las cartas en los mazos navales (petición del usuario):** los mazos del combate espacial (Armas, puestos y el del Keeper) muestran el reverso de Veilfarers (`/assets/cards/card-back.webp`), el mismo de los mazos de la mano y del Vault. Cada mazo conserva su borde de color (`.nv-stack i` en `space.css`).
