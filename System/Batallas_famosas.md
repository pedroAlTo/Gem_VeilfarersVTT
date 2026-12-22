# VeilFarers 12.8 · Cinco batallas famosas

**100.000 combates simulados · 10 variantes · 10.000 partidas por variante · 14 de diciembre de 2026**

Este estudio no busca realismo. Comprueba que las reglas producen escenas cinematográficas y proporcionadas. Una nave pequeña no puede con una capital a cañonazos. Dos naves de la misma escala quedan igualadas. Una táctica (emboscada, camuflaje o atacar desde dentro) decide el combate. En las cinco batallas el resultado se parece al de la obra cuando el modelo recoge la táctica que la decidió. **Conclusión del usuario: la lógica de la simulación sirve para crear escenas cinematográficas, que es el objetivo real.**

## Cómo se simula

- Reglas actuales: tamaño por Mount Rating (12.8), blindaje de capitales, escudos por arco, Heat, reparaciones y crítico de monturas, con los procedimientos de `scripts/naval-duels.mjs`.
- Los dos bandos tiran como PNJ (+0), como en el estudio de cine anterior. La distancia es Standard y las naves se encaran de proa. Cada nave dispara al primer rival operativo de su clase (cazas a cazas, capitales a capitales) y, si no queda ninguno, al primero que siga en pie.
- Sin indicación, la iniciativa se alterna entre partidas.
- **Sorpresa (hipótesis del estudio, no es una regla de los libros):** el bando sorprendido no actúa en la primera ronda y queda Exposed (el atacante tiene Advantage). Con «sin escudos» también empieza esa ronda sin Armor Slots, como en un ataque desde dentro del casco. Es una manera de representar una decisión del Keeper.
- Perfiles: Corvette, Frigate, Heavy Cruiser, Dreadnought y Fleet Carrier comunes, cazas de superioridad e interceptores. No existe una escala por encima de MR ×3. El acorazado zentradi, mayor que el SDF-1, usa el mismo Dreadnought.
- Reproducir con `node scripts/naval-famous.mjs` (JSON) o `node scripts/naval-famous.mjs --csv` ([datos](Batallas_famosas.csv)). Semilla 1281214.

## Resultados

| Batalla | Perfiles | Variante | Gana el protagonista | Rondas (mediana) | En la obra |
| --- | --- | --- | ---: | ---: | --- |
| Star Wars · Tantive IV (*Una nueva esperanza*) | Corvette contra Dreadnought | El destructor dispara primero | 0,04 % | 2 | La corbeta queda inutilizada enseguida y es abordada |
| | | Iniciativa alterna | 0,10 % | 2 | |
| BSG · Resurrection Ship | 2 Dreadnought y 6 cazas contra 2 Fleet Carrier y 6 interceptores | De frente | 85,32 % | 13 | Victoria colonial sin perder ningún battlestar |
| | | Salto encima por sorpresa | 99,98 % | 7 | |
| Farscape · Talyn contra el Command Carrier | Frigate contra Dreadnought | Combate convencional | 6,27 % | 3 | No se puede ganar a cañonazos: Talyn se autodestruye dentro |
| | | Dentro del hangar, sin escudos | 26,16 % | 4 | |
| Star Trek · Balance of Terror | Heavy Cruiser contra Frigate | Sin camuflaje | 80,57 % | 3 | Duelo largo e igualado; la Enterprise gana muy dañada |
| | | El Bird of Prey ataca camuflado | 47,26 % | 4 | |
| Macross · Daedalus Attack | Dreadnought contra Dreadnought | De frente | 49,76 % | 3 | El SDF-1 destruye al acorazado de un golpe |
| | | Embestida y fuego desde dentro | 96,97 % | 3 | |

## Lectura

- **El tamaño pesa como en pantalla.** La Corvette contra el Dreadnought cae en dos rondas casi siempre. Talyn contra el portanaves gana un 6 %. Incluso dentro del hangar pierde tres de cada cuatro veces, así que la escena sigue pidiendo un sacrificio o un objetivo narrativo.
- **Entre iguales decide la táctica.** El SDF-1 contra el acorazado de frente es una moneda al aire. El ataque Daedalus lo convierte en un 97 % y deja al SDF-1 con el 77,5 % de su Hull. La emboscada de Resurrection Ship pasa del 85,32 al 99,98 % y Galactica acaba con el 97,4 % de su Hull.
- **La calidad cuenta, pero no lo es todo.** Sin camuflaje, el Heavy Cruiser gana al Frigate el 80,57 % por su Tier. Con el ataque camuflado, la Enterprise gana el 47,26 % y le queda de media el 30,7 % de su Hull: un duelo tenso y desgastante, como en el episodio.

## Límites

- No se simulan maniobras libres, retiradas, saltos FTL, abordajes ni sacrificios. Quedan como decisiones narrativas.
- La sorpresa y el ataque sin escudos son hipótesis del estudio. Si el Keeper usa otra forma de sorpresa, los porcentajes cambian.

## Estudio de cine anterior con las reglas actuales

El estudio de [Batallas espaciales](Batallas_espaciales.md) es de 12.7, anterior al blindaje y a la regla de Mount Rating. Al repetirlo con las reglas actuales, los cazas pierden mucha fuerza frente a las capitales:

- Tres cazas contra un Heavy Cruiser pasan del 80,72 al 29,07 %.
- Seis cazas contra el crucero con dos interceptores pasan del 99,71 al 75,50 %.
- Con cuatro interceptores, del 93,93 al 14,87 %.
- Dos corbetas contra la Donnager pasan del 77,64 al 13,10 %.

- En Scarif, con un crucero de guardia, la Corvette alinea el destructor en el 3,67 % (antes 14,87 %).

Mutara, Yavin y Endor no cambian. Las variantes de Nueva Cáprica que existían en 12.7 apenas se mueven (por ejemplo, de 25,19 a 25,70 % con dos bases). Si los escuadrones de cazas deben ser decisivos contra capitales, habrá que probarlo en mesa.
