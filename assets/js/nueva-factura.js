/**
 * Página "Nueva factura": elegir cliente, agregar/quitar filas de productos sin
 * recargar, calcular subtotales y total en pantalla, y enviar la factura a la API.
 *
 * OJO: el total que se ve aquí es solo informativo. El servidor (api/facturas.php)
 * vuelve a calcular todo con los precios de la base de datos.
 */

// ---------- Elementos de la página ----------
const form = document.getElementById('form-factura');
const selectCliente = document.getElementById('cliente_id');
const cuerpoFilas = document.getElementById('filas');
const plantillaFila = document.getElementById('plantilla-fila');
const celdaTotal = document.getElementById('total');
const btnAgregar = document.getElementById('btn-agregar');
const btnGuardar = document.getElementById('btn-guardar');

// Productos traídos de la API. Map = "diccionario": productos.get(4) → el producto 4.
const productos = new Map();

// ---------- 1. CARGAR clientes y productos ----------
async function cargarDatos() {
  try {
    // Promise.all hace las dos peticiones AL MISMO TIEMPO y espera a que terminen ambas.
    const [listaClientes, listaProductos] = await Promise.all([
      api('api/clientes.php?todos=1'),
      api('api/productos.php?todos=1'),
    ]);

    llenarClientes(listaClientes);
    guardarProductos(listaProductos);

    if (listaClientes.length === 0 || listaProductos.length === 0) {
      mostrarMensaje('Para facturar necesitas al menos un cliente y un producto registrados.', 'error');
      btnGuardar.disabled = true;
      return;
    }

    agregarFila(); // la factura empieza con una fila vacía
  } catch (error) {
    mostrarMensaje(error.message, 'error');
  }
}

function llenarClientes(clientes) {
  selectCliente.innerHTML = '';
  selectCliente.add(new Option('Selecciona un cliente…', ''));
  for (const cliente of clientes) {
    // new Option(texto visible, valor que se envía)
    selectCliente.add(new Option(`${cliente.nombre} — ${cliente.documento}`, cliente.id));
  }
}

function guardarProductos(lista) {
  productos.clear();
  for (const producto of lista) {
    productos.set(producto.id, producto);
  }
}

// ---------- 2. AGREGAR y QUITAR filas (sin recargar la página) ----------
function agregarFila() {
  // Copia el molde <template> (true = con todo lo que tiene adentro).
  const fila = plantillaFila.content.firstElementChild.cloneNode(true);

  const selectProducto = fila.querySelector('.producto');
  selectProducto.add(new Option('Selecciona…', ''));
  for (const producto of productos.values()) {
    const agotado = producto.stock === 0;
    const opcion = new Option(agotado ? `${producto.nombre} (agotado)` : producto.nombre, producto.id);
    opcion.disabled = agotado; // los agotados se ven pero no se pueden elegir
    selectProducto.add(opcion);
  }

  // Cada cambio en la fila vuelve a calcular los totales.
  selectProducto.addEventListener('change', recalcular);
  fila.querySelector('.cantidad').addEventListener('input', recalcular);
  fila.querySelector('.quitar').addEventListener('click', () => {
    fila.remove();   // quita la fila del HTML
    recalcular();
  });

  cuerpoFilas.appendChild(fila);
  recalcular();
  selectProducto.focus();
}

btnAgregar.addEventListener('click', agregarFila);

// Cuando la persona corrige un campo marcado en rojo, se le quita el rojo.
// Un solo "escuchador" en el formulario atiende a todos sus campos (incluso a las
// filas que se agreguen después): el evento "sube" desde el campo hasta el form.
form.addEventListener('input', (evento) => evento.target.classList.remove('invalido'));
form.addEventListener('change', (evento) => evento.target.classList.remove('invalido'));

// ---------- 3. CALCULAR subtotales y total en pantalla ----------
/**
 * Los cálculos se hacen en CENTAVOS (números enteros) para evitar los errores
 * de los decimales en JavaScript (0.1 + 0.2 = 0.30000000000000004).
 * $12.600,50 → 1260050 centavos.
 */
function aCentavos(precio) {
  return Math.round(Number(precio) * 100);
}

function recalcular() {
  const filas = cuerpoFilas.querySelectorAll('.fila-item');
  let totalCentavos = 0;

  for (const fila of filas) {
    const producto = productos.get(Number(fila.querySelector('.producto').value));
    const textoCantidad = fila.querySelector('.cantidad').value.trim();
    const cantidad = /^\d+$/.test(textoCantidad) ? Number(textoCantidad) : 0;

    if (producto) {
      const subtotal = aCentavos(producto.precio) * cantidad;
      totalCentavos += subtotal;
      fila.querySelector('.disponible').textContent = producto.stock;
      fila.querySelector('.precio').textContent = formatoPesos(producto.precio);
      fila.querySelector('.subtotal').textContent = formatoPesos(subtotal / 100);
    } else {
      fila.querySelector('.disponible').textContent = '—';
      fila.querySelector('.precio').textContent = '—';
      fila.querySelector('.subtotal').textContent = '—';
    }

    // Si solo queda una fila, no se puede quitar (la factura necesita al menos una).
    fila.querySelector('.quitar').disabled = filas.length === 1;
  }

  celdaTotal.textContent = formatoPesos(totalCentavos / 100);
}

// ---------- 4. VALIDAR antes de enviar (mismas reglas que PHP) ----------
/**
 * Devuelve { errores, datos }. Si errores está vacío, datos está listo para enviar:
 *   { cliente_id: 2, items: [ { producto_id: 4, cantidad: 3 }, ... ] }
 */
function validarFactura() {
  const errores = {};
  const filasConError = []; // [elemento, ...] para marcarlos en rojo

  if (selectCliente.value === '') {
    errores.cliente_id = 'Selecciona un cliente.';
  }

  const items = [];
  const pedidas = new Map(); // producto_id → cantidad total pedida (por si se repite)

  cuerpoFilas.querySelectorAll('.fila-item').forEach((fila, i) => {
    const selectProducto = fila.querySelector('.producto');
    const inputCantidad = fila.querySelector('.cantidad');
    const productoId = Number(selectProducto.value);
    const textoCantidad = inputCantidad.value.trim();

    if (!productoId) {
      errores.items ??= `Fila ${i + 1}: selecciona un producto.`; // ??= guarda solo el primer error
      filasConError.push(selectProducto);
      return;
    }
    if (!/^\d+$/.test(textoCantidad) || Number(textoCantidad) < 1) {
      errores.items ??= `Fila ${i + 1}: la cantidad debe ser un número entero mayor que 0.`;
      filasConError.push(inputCantidad);
      return;
    }

    const cantidad = Number(textoCantidad);
    items.push({ producto_id: productoId, cantidad });
    pedidas.set(productoId, (pedidas.get(productoId) ?? 0) + cantidad);
  });

  // Revisar stock (sumando si el producto está en varias filas).
  for (const [productoId, cantidad] of pedidas) {
    const producto = productos.get(productoId);
    if (cantidad > producto.stock) {
      errores.items ??= `No hay suficiente "${producto.nombre}": hay ${producto.stock} disponibles y pediste ${cantidad}.`;
      cuerpoFilas.querySelectorAll('.fila-item').forEach((fila) => {
        if (Number(fila.querySelector('.producto').value) === productoId) {
          filasConError.push(fila.querySelector('.cantidad'));
        }
      });
    }
  }

  if (items.length === 0 && !errores.items) {
    errores.items = 'Agrega al menos un producto a la factura.';
  }

  return { errores, filasConError, datos: { cliente_id: Number(selectCliente.value), items } };
}

// ---------- 5. GUARDAR ----------
form.addEventListener('submit', async (evento) => {
  evento.preventDefault(); // que no recargue la página

  const { errores, filasConError, datos } = validarFactura();
  mostrarErroresCampos(form, errores);
  filasConError.forEach((elemento) => elemento.classList.add('invalido'));

  if (Object.keys(errores).length > 0) return; // hay errores: no se envía

  btnGuardar.disabled = true;
  try {
    const respuesta = await api('api/facturas.php', 'POST', datos);
    // Ir al historial, que mostrará el mensaje y abrirá la factura recién creada.
    window.location.href = `facturas.html?creada=${respuesta.id}`;
  } catch (error) {
    mostrarErroresCampos(form, error.campos);
    mostrarMensaje(error.message, 'error');

    // Si el problema fue de stock, puede que otra venta lo haya cambiado:
    // se traen los productos de nuevo para mostrar el disponible actualizado.
    try {
      guardarProductos(await api('api/productos.php?todos=1'));
      recalcular();
    } catch { /* si falla, se queda con los datos anteriores */ }

    btnGuardar.disabled = false;
  }
});

// ---------- Al abrir la página ----------
// Fecha de hoy en la cabecera del documento (ej. "22 de diciembre de 2026").
document.getElementById('fecha-hoy').textContent =
  new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' }).format(new Date());

cargarDatos();
