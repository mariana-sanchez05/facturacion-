// La API manda el estado y la especie en inglés; aquí se traducen los más comunes.
const ESTADOS = {
  Alive: 'Vivo',
  Dead: 'Muerto',
  unknown: 'Desconocido',
}

const ESPECIES = {
  Human: 'Humano',
  Alien: 'Alienígena',
  Humanoid: 'Humanoide',
  Robot: 'Robot',
  Animal: 'Animal',
  Cronenberg: 'Cronenberg',
  'Mythological Creature': 'Criatura mitológica',
  Poopybutthole: 'Poopybutthole',
  Disease: 'Enfermedad',
  unknown: 'Desconocida',
}

/**
 * Una tarjeta = un personaje. Recibe el objeto "personaje" por props.
 */
export default function TarjetaPersonaje({ personaje }) {
  const { name, image, status, species } = personaje // desestructurar: sacar solo lo que se usa

  return (
    <article className="tarjeta">
      <img src={image} alt={name} loading="lazy" width="300" height="300" />
      <div className="tarjeta-cuerpo">
        <h2>{name}</h2>
        <dl>
          <div>
            <dt>Estado</dt>
            <dd>
              {/* la clase cambia el color del puntico: estado-alive, estado-dead, estado-unknown */}
              <span className={`estado estado-${status.toLowerCase()}`}>{ESTADOS[status] ?? status}</span>
            </dd>
          </div>
          <div>
            <dt>Especie</dt>
            <dd>{ESPECIES[species] ?? species}</dd>
          </div>
        </dl>
      </div>
    </article>
  )
}
