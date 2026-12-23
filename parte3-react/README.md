# Parte 3 – Personajes de Rick and Morty (React)

Muestra los personajes de https://rickandmortyapi.com/api/character en tarjetas con imagen, nombre, estado y especie.

- Estados de carga (tarjetas grises mientras llega la respuesta), error (con botón para reintentar) y sin resultados.
- Paginación con Anterior / Siguiente usando `info.pages` que manda la API.
- Búsqueda por nombre (`?name=`) y diseño adaptable a celular.

## Cómo correrlo

Necesita Node.js 20 o superior.

```bash
cd parte3-react
npm install
npm run dev
```

Y abrir la dirección que muestra la terminal (normalmente http://localhost:5173).

## Cómo está organizado

- `src/App.jsx`: guarda el estado (página, búsqueda, personajes, si está cargando o hubo error) y pide los datos a la API con `useEffect` cada vez que cambia la página o la búsqueda.
- `src/components/TarjetaPersonaje.jsx`: dibuja una tarjeta. Traduce el estado y la especie al español.
- `src/components/Paginacion.jsx`: los botones de página.
- `src/index.css`: estilos.

Un detalle: cuando una búsqueda no encuentra nada, la API no responde una lista vacía sino un **404**. Por eso el 404 se trata como "sin resultados" y no como error.
