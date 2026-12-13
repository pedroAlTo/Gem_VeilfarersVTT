# Qué puede cambiar la tripulación de una Corvette

## Una segunda oportunidad en la quinta ronda

En el duelo 4506 la Corvette llega a su turno con 2 de Hull y 7 de Heat. Al Heavy Cruiser le quedan 6 de Hull y ningún escudo en proa. El artillero falla con [8, 3]. Si acepta el resultado, el crucero responde con 108 de daño bruto y acaba con la Corvette. En la otra rama, el Rift Spinner usa Chrono-Gift y obtiene [3, 3]. Es crítico. Los 70 de daño bruto se convierten en 8 de Hull por umbrales y Overkill. El blindaje resta 1 y los 7 restantes bastan para ganar.

La gracia de la decisión es que el jugador ve la tirada que quiere repetir y sabe qué recurso sacrifica. Chrono-Gift permite quedarse con cualquiera de los dos resultados, cuesta 2 Hope o Effort y solo se usa una vez por sesión. La simulación lo reserva para el propio artillero. En el VTT se resuelve manualmente.

## Comparación de las mismas crisis

De 50.000 duelos, la Corvette gana 27.944 con acciones ordinarias (55,89 %). En 24.910 partidas llega a actuar con 1–7 de Hull. En otras 8.657 pierde antes de poder actuar en esa franja. El resto son victorias sin entrar en ella durante un turno propio.

| Decisión al llegar por primera vez a 1–7 de Hull | Victorias sobre 24.910 | % | Derrotas que pasan a victoria | Victorias que pasan a derrota |
| --- | ---: | ---: | ---: | ---: |
| Acciones ordinarias | 11.511 | 46,21 | — | — |
| Chrono-Gift en el primer fallo del segundo artillero en ese turno | 11.682 | 46,90 | 171 | 0 |
| Thread the Needle | 13.142 | 52,76 | 1.972 | 341 |
| Veil-Sight | 13.847 | 55,59 | 2.449 | 113 |
| Los tres anteriores | 15.901 | 63,83 | 4.583 | 193 |
| Los tres y Overclock | 14.026 | 56,31 | 4.175 | 1.660 |

**Cuándo arriesgar la montura.** Con los tres poderes, añadir Overclock hace que las victorias en la propia ronda de crisis pasen de 2.679 a 4.160. En el resultado final salva otras 727 partidas y cuesta 2.602 que ya se ganaban. El disparo extra puede justificar el riesgo si hay que detener al crucero antes de su próximo turno. Si queda mucho casco enemigo, la tripulación se expone a más calor, desgaste y una oportunidad perdida para enfriar o reparar.

**Cuándo gastar recursos.** Con los tres poderes y sobre los 50.000 duelos completos, la victoria pasa del 64,67 % al activarlos con 7 de Hull o menos al 67,81 % con 14 o menos y al 72,26 % en la primera oportunidad. En un duelo aislado sale rentable empezar fuerte. Para probar la decisión en mesa, encadenar escenas sin reponer todos los recursos y ofrecer un objetivo con plazo, como cubrir una evacuación. El Keeper puede revelar sistemas vulnerables o conceder una ventaja técnica por un plan concreto.

## Cómo se simuló

- Semilla 1271213, iniciativa alterna, mismas tiradas por posición y ronda hasta que cambia la decisión. Se comparó el estado de entrada en cada crisis. El límite de 7 es un criterio del estudio, no una regla.
- Corvette del Corebook de 20 de Hull con Plasma Cannon y Medium Slug Cannon frente al Heavy Cruiser común de 36 de Hull, MR ×3, sin escolta ni Ship of the Line. Se aplican arcos, diferencia de Tier, escudos, umbrales, Overkill y −1 de Hull por impacto a la capital. Se modelan maniobras, fijación, calor y reparaciones. Se presupone +2 de atributo en las pruebas de la tripulación y +2 a la evasión de los PJ.
- P representa Thread the Needle básico, que en este cruce niega proa fija pero permite torretas. M sustituye la fijación por Veil-Sight neural de 2d8 + 2 sin escudos ni multiplicador. R reserva Chrono-Gift para el segundo artillero. E sobrecarga la primera montura disponible, suma 2 Heat y sacrifica la acción de mantenimiento y 1 de integridad. S es una variante exploratoria de ventaja en los datos.
- Se asume que los PJ adecuados tienen recursos para una intervención en esa ronda. No se simulan sesiones enteras, la gestión entre encuentros ni puntos débiles improvisados. El modelo simplifica el movimiento y el gasto de acciones. Las frecuencias miden decisiones de esta tripulación y este cruce. La diversión y el ritmo aún requieren una partida de mesa.
- Reproducción con el paquete editorial de blindaje 12.7 y el repositorio de esta revisión. Copiar editorial/ensayo/ensayo_tripulacion.mjs a scripts/ y ejecutar `node scripts/ensayo_tripulacion.mjs`. Las dos líneas JSON corresponden a poderes.json y timing.json en esa carpeta del paquete. Los índices empiezan en cero.
