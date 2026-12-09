# Modelos 3D de naves (uno por tipo de casco)

La escena naval dibuja cada nave con el modelo de su **tipo** (`MODEL_TYPES` en
`src/naval/shipCatalog.js`). Mientras un tipo no tiene archivo propio, se usa un modelo
provisional (`fallback`: caza, carguero o corbeta) y la ventana «Añadir nave» lo marca como
«provisional».

## Cómo añadir el modelo de un tipo

1. Exporta el modelo como **glTF binario (`.glb`)** y cópialo en esta carpeta
   (`public/assets/space/models/`), por ejemplo `frigate.glb`.
2. En `src/naval/shipCatalog.js`, pon el nombre del archivo en el campo `file` de su tipo:
   `frigate: { label: 'Fragata', fallback: 'corvette', file: 'frigate.glb' },`
3. Listo: la escena lo carga al primer uso y cambia el modelo provisional por el nuevo en todas
   las naves de ese tipo (también la de la tripulación si la ficha lo usa).

## Convenciones del archivo

- **Orientación:** la proa mira a **+X**, estribor a **+Z** y arriba es **+Y** (como los modelos
  que ya existen). La escena no rota el archivo.
- **Escala:** da igual; al cargar se centra en su caja y se escala para que su largo en X sea el
  del modelo provisional al que sustituye. El tamaño en la mesa (×0,5 … ×2,5) lo elige el Keeper.
- **Estela del motor (opcional):** una malla llamada `plume` detrás de la popa (X negativa) se
  muestra mientras la nave se mueve.
- **Peso:** procura que cada `.glb` pese menos de 2 MB (texturas a 1024 px como máximo, mejor
  WebP/KTX2 dentro del glTF). Todas las mesas lo descargan.
- **Materiales:** PBR estándar (`MeshStandardMaterial`): color base, metalness/roughness, normal.
  Las luces de la nave pueden ir como material emisivo.

## Tipos previstos

`shuttle`, `fighter`, `gunship`, `courier`, `mining`, `freighter`, `yacht`, `science`, `hauler`,
`corvette`, `frigate`, `destroyer`, `carrier`, `cruiser`, `dreadnought`, `platform`.
Cada nave del catálogo de los libros ya tiene asignado uno de estos tipos (campo `model`).
