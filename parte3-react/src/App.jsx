import { useEffect, useState } from 'react'
import TarjetaPersonaje from './components/TarjetaPersonaje.jsx'
import Paginacion from './components/Paginacion.jsx'

const URL_API = 'https://rickandmortyapi.com/api/character'

export default function App() {
  // ---------- Estado (los datos que, al cambiar, hacen que la pantalla se vuelva a dibujar) ----------
  const [personajes, setPersonajes] = useState([])
  const [info, setInfo] = useState(null)           // { count, pages, next, prev } que manda la API
  const [pagina, setPagina] = useState(1)
  const [busqueda, setBusqueda] = useState('')     // el nombre que se está buscando
  const [texto, setTexto] = useState('')           // lo que hay escrito en la caja (aún sin buscar)
  const [estado, setEstado] = useState('cargando') // 'cargando' | 'listo' | 'vacio' | 'error'
  const [error, setError] = useState('')
  const [reintento, setReintento] = useState(0)    // cambiarlo vuelve a pedir los datos

  // ---------- Pedir los personajes cada vez que cambia la página o la búsqueda ----------
  useEffect(() => {
    // AbortController: si el usuario cambia de página antes de que llegue la respuesta,
    // se cancela la petición vieja para que no "pise" a la nueva.
    const controlador = new AbortController()

    async function cargar() {
      setEstado('cargando')

      // URLSearchParams arma la parte "?page=2&name=rick" y codifica los espacios y tildes.
      const parametros = new URLSearchParams({ page: pagina })
      if (busqueda) parametros.set('name', busqueda)

      try {
        const respuesta = await fetch(`${URL_API}?${parametros}`, { signal: controlador.signal })

        // La API responde 404 cuando ningún personaje coincide con la búsqueda.
        if (respuesta.status === 404) {
          setPersonajes([])
          setInfo(null)
          setEstado('vacio')
          return
        }
        if (!respuesta.ok) {
          throw new Error(`La API respondió con el código ${respuesta.status}.`)
        }

        const datos = await respuesta.json()
        setPersonajes(datos.results)
        setInfo(datos.info)
        setEstado('listo')
      } catch (e) {
        if (e.name === 'AbortError') return // fue cancelada a propósito: no es un error
        setError(e.message === 'Failed to fetch' ? 'No hay conexión con la API. Revisa tu internet.' : e.message)
        setEstado('error')
      }
    }

    cargar()

    // Esta función se ejecuta antes del siguiente efecto (o al cerrar la página).
    return () => controlador.abort()
  }, [pagina, busqueda, reintento])

  // ---------- Acciones ----------
  function buscar(evento) {
    evento.preventDefault() // que el formulario no recargue la página
    setPagina(1)            // cada búsqueda nueva empieza en la página 1
    setBusqueda(texto.trim())
  }

  function limpiar() {
    setTexto('')
    setBusqueda('')
    setPagina(1)
  }

  function irAPagina(numero) {
    setPagina(numero)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // ---------- Lo que se dibuja ----------
  return (
    <div className="pagina">
      <header className="cabecera">
        <div className="cabecera-texto">
          <h1>Registro de personajes</h1>
          <p>
            Todos los habitantes del multiverso de Rick and Morty, con su estado y especie.
            {info && estado === 'listo' && <> Hay <strong>{info.count}</strong> {busqueda ? 'que coinciden' : 'en total'}.</>}
          </p>
        </div>

        <form className="buscador" onSubmit={buscar} role="search">
          <label htmlFor="buscar" className="solo-lector">Buscar por nombre</label>
          <input
            id="buscar"
            type="search"
            placeholder="Busca por nombre: Rick, Morty, Birdperson…"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          <button type="submit">Buscar</button>
          {busqueda && (
            <button type="button" className="secundario" onClick={limpiar}>
              Ver todos
            </button>
          )}
        </form>
      </header>

      <main>
        {estado === 'cargando' && (
          <div className="rejilla" aria-busy="true" aria-label="Cargando personajes">
            {Array.from({ length: 8 }, (_, i) => <div key={i} className="tarjeta esqueleto" />)}
          </div>
        )}

        {estado === 'error' && (
          <div className="aviso aviso-error" role="alert">
            <h2>No se pudieron cargar los personajes</h2>
            <p>{error}</p>
            <button type="button" onClick={() => setReintento((n) => n + 1)}>Intentar de nuevo</button>
          </div>
        )}

        {estado === 'vacio' && (
          <div className="aviso">
            <h2>Nadie se llama “{busqueda}” en este multiverso</h2>
            <p>Revisa cómo lo escribiste o prueba con solo una parte del nombre.</p>
            <button type="button" className="secundario" onClick={limpiar}>Ver todos los personajes</button>
          </div>
        )}

        {estado === 'listo' && (
          <>
            <div className="rejilla">
              {personajes.map((personaje) => (
                // key: React la necesita para saber qué tarjeta es cuál al volver a dibujar
                <TarjetaPersonaje key={personaje.id} personaje={personaje} />
              ))}
            </div>
            <Paginacion pagina={pagina} totalPaginas={info.pages} irA={irAPagina} />
          </>
        )}
      </main>

      <footer className="pie">
        Datos de <a href="https://rickandmortyapi.com" target="_blank" rel="noreferrer">rickandmortyapi.com</a>
      </footer>
    </div>
  )
}
