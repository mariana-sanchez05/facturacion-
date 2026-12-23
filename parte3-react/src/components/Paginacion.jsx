/**
 * Botones Anterior / Siguiente y la página actual.
 *   pagina       → página que se está viendo
 *   totalPaginas → cuántas hay (viene de info.pages de la API)
 *   irA          → función que cambia la página (la define App)
 */
export default function Paginacion({ pagina, totalPaginas, irA }) {
  if (totalPaginas <= 1) return null // con una sola página no hace falta mostrar nada

  return (
    <nav className="paginacion" aria-label="Paginación">
      <button type="button" className="secundario" onClick={() => irA(pagina - 1)} disabled={pagina <= 1}>
        Anterior
      </button>
      <span>
        Página <strong>{pagina}</strong> de {totalPaginas}
      </span>
      <button type="button" className="secundario" onClick={() => irA(pagina + 1)} disabled={pagina >= totalPaginas}>
        Siguiente
      </button>
    </nav>
  )
}
