// ==========================================================
// GEOPORTAL — Plataforma Territorial
// Conexión con Supabase (PostGIS) + Leaflet
// ==========================================================

// --- Conexión con el proyecto Supabase (embebida) ---
const SUPABASE_URL = 'https://qjrbcbysjwkmrulufouy.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFqcmJjYnlzandrbXJ1bHVmb3V5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5NzI4OTMsImV4cCI6MjA5OTU0ODg5M30.5qxrDL7crnaRAOjvkWG8J4GXaE4JBlBM6E7fx3AyXDs';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// --- Sidebar colapsable (clave en móvil para que se vea el mapa) ---
function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('oculto');
  setTimeout(() => map.invalidateSize(), 260);
}

// En pantallas pequeñas, el sidebar arranca oculto para priorizar el mapa
if (window.innerWidth <= 768) {
  document.getElementById('sidebar').classList.add('oculto');
}

// --- Pestañas del sidebar ---
function mostrarTab(nombre) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + nombre).classList.add('active');
  document.querySelector(`.tab-btn[data-tab="${nombre}"]`).classList.add('active');
}

// ==========================================================
// MAPA BASE
// ==========================================================
const map = L.map('map').setView([-0.22, -78.51], 12);

map.createPane('etiquetasBase');
map.getPane('etiquetasBase').style.zIndex = 350;
map.getPane('etiquetasBase').style.pointerEvents = 'none';

L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
  maxZoom: 19
}).addTo(map);

// Capa de referencia (nombres de calles y lugares) sobre las imágenes satelitales,
// en un pane propio para que quede por debajo de las capas de datos.
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19,
  pane: 'etiquetasBase'
}).addTo(map);

map.on('mousemove', e => {
  document.getElementById('coords').textContent =
    `lat ${e.latlng.lat.toFixed(4)}, lng ${e.latlng.lng.toFixed(4)}`;
});

// ==========================================================
// CAPAS: colores, emojis y utilidades
// ==========================================================
const capasActivas = {}; // { nombreTabla: { layer, minZoom, zoomHandler } }

// Paleta fija de colores muy distinguibles entre sí, asignados por capa
const PALETA = {
  policia: '#2563EB',        // azul
  salud: '#DB2777',          // magenta
  bombero: '#EA580C',        // naranja fuego
  agua: '#0891B2',           // cian
  alcantarill: '#7C3AED',    // violeta
  barrio: '#65A30D',         // verde oliva
  escuela: '#CA8A04',        // ámbar
  parque: '#16A34A',         // verde
  reporte: '#DC2626',        // rojo (reportes ciudadanos)
};
const PALETA_FALLBACK = ['#334155', '#B91C1C', '#0D9488', '#9333EA', '#C2410C'];
let fallbackIndex = 0;

function colorParaCapa(nombre) {
  const n = nombre.toLowerCase();
  for (const key in PALETA) {
    if (n.includes(key)) return PALETA[key];
  }
  const c = PALETA_FALLBACK[fallbackIndex % PALETA_FALLBACK.length];
  fallbackIndex++;
  return c;
}

function emojiParaCapa(nombre) {
  const n = nombre.toLowerCase();
  if (n.includes('policia')) return '👮';
  if (n.includes('salud')) return '🏥';
  if (n.includes('bombero')) return '🚒';
  if (n.includes('agua')) return '💧';
  if (n.includes('alcantarill')) return '🕳️';
  if (n.includes('barrio')) return '🏘️';
  if (n.includes('escuela') || n.includes('educa')) return '🏫';
  if (n.includes('parque')) return '🌳';
  if (n.includes('via') || n.includes('calle') || n.includes('vial')) return '🛣️';
  if (n.includes('reporte')) return '📣';
  return '🗺️';
}

function claseParaGeometria(tipo) {
  if (!tipo) return 'point';
  const t = tipo.toUpperCase();
  if (t.includes('POINT')) return 'point';
  if (t.includes('LINE')) return 'line';
  return 'polygon';
}

// Ajusta el tamaño de letra de la etiqueta de un barrio para que quepa
// dentro de su polígono, calculado en el momento en que se muestra (hover).
function ajustarEtiquetaIndividual(layer) {
  const tooltip = layer.getTooltip && layer.getTooltip();
  if (!tooltip || !layer.getBounds) return;
  const el = tooltip.getElement();
  if (!el) return;

  const bounds = layer.getBounds();
  const p1 = map.latLngToContainerPoint(bounds.getNorthWest());
  const p2 = map.latLngToContainerPoint(bounds.getSouthEast());
  const anchoPx = Math.abs(p2.x - p1.x);
  const altoPx = Math.abs(p2.y - p1.y);
  const texto = tooltip.getContent() || '';

  let fontSize = Math.min(anchoPx / (texto.length * 0.62), altoPx * 0.5);
  fontSize = Math.max(9, Math.min(fontSize, 16));

  el.style.fontSize = fontSize + 'px';
}

// ==========================================================
// LISTAR Y CARGAR CAPAS
// ==========================================================
async function mostrarCapas() {
  const status = document.getElementById('status');
  const capasWrap = document.getElementById('capasWrap');

  status.className = 'status-msg';
  status.textContent = 'Buscando capas...';

  try {
    const { data, error } = await supabaseClient.rpc('listar_tablas');
    if (error) throw error;

    const tablas = (data || []).map(r => r.nombre_tabla);
    if (tablas.length === 0) {
      status.classList.add('error');
      status.textContent = 'No se encontraron capas (revisa permisos RLS).';
      return;
    }

    status.textContent = `${tablas.length} capas disponibles.`;
    capasWrap.innerHTML = '';

    tablas.forEach(t => {
      const color = colorParaCapa(t);
      const item = document.createElement('div');
      item.className = 'capa-item';
      item.innerHTML = `
        <span class="capa-swatch point" id="swatch-${t}" style="background:${color};border-color:${color};"></span>
        <span class="capa-nombre">${emojiParaCapa(t)} ${t}</span>
        <span class="toggle" id="toggle-${t}"></span>
      `;
      item.onclick = () => toggleCapa(t);
      capasWrap.appendChild(item);
    });

  } catch (err) {
    status.classList.add('error');
    status.textContent = 'Error: ' + err.message;
  }
}

// Trae todos los registros de una tabla, paginando de a 1000 (límite de PostgREST)
async function obtenerTodosLosRegistros(tabla) {
  const pageSize = 1000;
  let desde = 0;
  let todos = [];
  while (true) {
    const { data, error } = await supabaseClient
      .from(tabla)
      .select('*')
      .range(desde, desde + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    todos = todos.concat(data);
    if (data.length < pageSize) break;
    desde += pageSize;
  }
  return todos;
}

async function toggleCapa(tabla) {
  const toggle = document.getElementById('toggle-' + tabla);
  const status = document.getElementById('status');

  // Si ya está activa, la quitamos
  if (capasActivas[tabla]) {
    map.removeLayer(capasActivas[tabla].layer);
    map.off('zoomend', capasActivas[tabla].zoomHandler);
    delete capasActivas[tabla];
    toggle.classList.remove('on');
    return;
  }

  status.classList.remove('error');
  status.textContent = `Cargando "${tabla}"...`;

  try {
    const data = await obtenerTodosLosRegistros(tabla);
    if (!data || data.length === 0) {
      status.classList.add('error');
      status.textContent = `"${tabla}" no tiene registros visibles.`;
      return;
    }

    const colGeom = Object.keys(data[0]).find(c => {
      const v = data[0][c];
      return v && typeof v === 'object' && v.type && v.coordinates;
    });

    if (!colGeom) {
      status.classList.add('error');
      status.textContent = `"${tabla}" no tiene geometría en formato GeoJSON.`;
      return;
    }

    const tipoGeom = data[0][colGeom].type;
    const clase = claseParaGeometria(tipoGeom);
    const color = colorParaCapa(tabla);

    // Las capas de líneas suelen tener muchos segmentos: solo se muestran
    // a partir de un zoom cercano para no saturar el mapa.
    const minZoom = clase === 'line' ? 16 : 0;

    const swatch = document.getElementById('swatch-' + tabla);
    swatch.className = 'capa-swatch ' + clase;
    swatch.style.background = color;
    swatch.style.borderColor = color;

    const features = data.map(row => ({
      type: 'Feature',
      geometry: row[colGeom],
      properties: row
    }));

    const esBarrios = tabla.toLowerCase().includes('barrio');

    const capa = L.geoJSON(features, {
      pointToLayer: (f, latlng) => L.circleMarker(latlng, {
        radius: 5, color: color, weight: 1, fillColor: color, fillOpacity: .85
      }),
      style: { color: color, weight: 2, fillOpacity: .25 },
      onEachFeature: (feature, layer) => {
        const props = Object.entries(feature.properties)
          .filter(([k]) => k !== colGeom)
          .map(([k, v]) => `<b>${k}:</b> ${v}`).join('<br>');
        layer.bindPopup(props);

        if (esBarrios) {
          const nombreBarrio = feature.properties['BARRIO'] || '';
          if (nombreBarrio) {
            layer.bindTooltip(nombreBarrio, {
              permanent: false,
              direction: 'center',
              className: 'barrio-label'
            });
            layer.on('tooltipopen', () => ajustarEtiquetaIndividual(layer));
          }
        }
      }
    });

    // Control de visibilidad por zoom mínimo
    const actualizarVisibilidad = () => {
      const zoomActual = map.getZoom();
      if (zoomActual >= minZoom) {
        if (!map.hasLayer(capa)) capa.addTo(map);
        status.classList.remove('error');
      } else {
        if (map.hasLayer(capa)) map.removeLayer(capa);
        status.textContent = `"${tabla}" se muestra desde zoom ${minZoom}. Acerca el mapa para verla.`;
      }
    };
    map.on('zoomend', actualizarVisibilidad);
    actualizarVisibilidad();

    capasActivas[tabla] = {
      layer: capa,
      minZoom,
      zoomHandler: actualizarVisibilidad
    };
    document.getElementById('toggle-' + tabla).classList.add('on');

    if (map.getZoom() >= minZoom) {
      status.textContent = `"${tabla}" cargada: ${data.length} registros.`;
    }

    // Ajustar vista a todas las capas activas
    const grupo = L.featureGroup(Object.values(capasActivas).map(c => c.layer));
    if (grupo.getLayers().length > 0) {
      map.fitBounds(grupo.getBounds(), { maxZoom: 15 });
    }

  } catch (err) {
    status.classList.add('error');
    status.textContent = 'Error: ' + err.message;
  }
}

// Cargar automáticamente la lista de capas al abrir la página
window.addEventListener('load', mostrarCapas);

// ==========================================================
// BÚSQUEDA DE BARRIOS
// ==========================================================
let capaBarrioSeleccionado = null;
let debounceTimer = null;

document.getElementById('buscarBarrio').addEventListener('input', (e) => {
  clearTimeout(debounceTimer);
  const termino = e.target.value.trim();
  const resultados = document.getElementById('resultadosBarrios');

  if (termino.length < 2) {
    resultados.innerHTML = '';
    return;
  }

  debounceTimer = setTimeout(async () => {
    try {
      const { data, error } = await supabaseClient.rpc('buscar_barrios', { termino });
      if (error) throw error;

      resultados.innerHTML = '';
      (data || []).forEach(b => {
        const div = document.createElement('div');
        div.className = 'resultado-barrio';
        div.innerHTML = `${b.barrio}<br><span class="parroquia">${b.parroquia || ''}</span>`;
        div.onclick = () => seleccionarBarrio(b.id, b.barrio, b.geom);
        resultados.appendChild(div);
      });

      if ((data || []).length === 0) {
        resultados.innerHTML = '<div class="resultado-barrio" style="cursor:default;">Sin resultados</div>';
      }
    } catch (err) {
      resultados.innerHTML = `<div class="resultado-barrio" style="cursor:default;color:#DC2626;">Error: ${err.message}</div>`;
    }
  }, 300);
});

async function seleccionarBarrio(id, nombre, geom) {
  const panel = document.getElementById('panelResumen');
  document.getElementById('resultadosBarrios').innerHTML = '';
  document.getElementById('buscarBarrio').value = nombre;

  panel.classList.add('visible');
  panel.innerHTML = `<h4>${nombre}</h4><p style="color:var(--ink-soft);">Calculando...</p>`;

  try {
    const { data, error } = await supabaseClient.rpc('resumen_barrio', { id_barrio: id });
    if (error) throw error;

    const r = (data && data[0]) || {};
    const km = ((r.longitud_alcantarillado_m || 0) / 1000).toFixed(2);

    const etiqueta = (cantidad) => {
      const n = cantidad || 0;
      return n >= 1
        ? `<span style="color:#15803D;font-weight:600;">✔️ Disponibles</span> ${n}`
        : `<span style="color:#DC2626;font-weight:600;">❌ No Disponible</span> ${n}`;
    };

    panel.innerHTML = `
      <h4>${nombre}</h4>
      <div class="fila"><span>🕳️ Alcantarillado</span><span>${km} km</span></div>
      <div class="fila"><span>🚒 Bomberos</span><span>${etiqueta(r.num_bomberos)}</span></div>
      <div class="fila"><span>👮 Policía</span><span>${etiqueta(r.num_policia)}</span></div>
      <div class="fila"><span>🏥 Salud</span><span>${etiqueta(r.num_salud)}</span></div>
    `;

    // Resaltar únicamente el barrio seleccionado en el mapa
    if (geom) {
      if (capaBarrioSeleccionado) map.removeLayer(capaBarrioSeleccionado);
      capaBarrioSeleccionado = L.geoJSON(geom, {
        style: { color: '#0D2B5C', weight: 3, fillOpacity: .08, dashArray: '4' }
      }).addTo(map);
      map.fitBounds(capaBarrioSeleccionado.getBounds(), { maxZoom: 16 });
    }

  } catch (err) {
    panel.innerHTML = `<h4>${nombre}</h4><p style="color:#DC2626;">Error: ${err.message}</p>`;
  }
}

// ==========================================================
// DISTANCIA A SERVICIOS MÁS CERCANOS AL HACER CLIC EN EL MAPA
// ==========================================================
const iconosServicio = { bomberos: '🚒', policia: '👮', salud: '🏥' };
const nombresServicio = { bomberos: 'Bomberos', policia: 'Policía', salud: 'Salud' };

map.on('click', async (e) => {
  const { lat, lng } = e.latlng;
  const marcador = L.marker(e.latlng).addTo(map);
  marcador.bindPopup('Calculando distancias...').openPopup();

  try {
    const { data, error } = await supabaseClient.rpc('servicios_cercanos', { lat, lng });
    if (error) throw error;

    let html = '<b>Servicio más cercano desde aquí</b><br>';
    (data || []).forEach(row => {
      const emoji = iconosServicio[row.servicio] || '📍';
      const nombreLegible = nombresServicio[row.servicio] || row.servicio;
      const km = row.distancia_km != null ? row.distancia_km.toFixed(2) + ' km' : 'N/D';
      html += `${emoji} ${nombreLegible}: <b>${km}</b><br>`;
    });

    marcador.bindPopup(html).openPopup();
    marcador.on('popupclose', () => map.removeLayer(marcador));

  } catch (err) {
    marcador.bindPopup('Error: ' + err.message).openPopup();
    marcador.on('popupclose', () => map.removeLayer(marcador));
  }
});

// ==========================================================
// ENVÍO DE REPORTES CIUDADANOS
// ==========================================================
function enviarReporte() {
  const nombre = document.getElementById('reporteNombre').value.trim();
  const tipo = document.getElementById('reporteTipo').value;
  const comentarios = document.getElementById('reporteComentarios').value.trim();
  const status = document.getElementById('statusReporte');

  status.classList.remove('error');
  status.style.color = '';

  if (!nombre || !tipo) {
    status.classList.add('error');
    status.textContent = 'Completa al menos tu nombre y el tipo de requerimiento.';
    return;
  }

  if (!navigator.geolocation) {
    status.classList.add('error');
    status.textContent = 'Tu navegador no permite obtener la ubicación.';
    return;
  }

  status.textContent = 'Obteniendo tu ubicación...';

  navigator.geolocation.getCurrentPosition(async (pos) => {
    const latitud = pos.coords.latitude;
    const longitud = pos.coords.longitude;

    status.textContent = 'Enviando reporte...';

    try {
      const { error } = await supabaseClient.from('reportes_ciudadanos').insert({
        nombre, tipo_requerimiento: tipo, comentarios, latitud, longitud
      });
      if (error) throw error;

      status.classList.remove('error');
      status.style.color = '#15803D';
      status.textContent = '¡Reporte enviado! Ya aparece en la capa "reportes_ciudadanos".';

      document.getElementById('reporteNombre').value = '';
      document.getElementById('reporteTipo').value = '';
      document.getElementById('reporteComentarios').value = '';

      // Si la capa de reportes ya está activa en el mapa, se refresca sola
      if (capasActivas['reportes_ciudadanos']) {
        await toggleCapa('reportes_ciudadanos'); // apaga
        await toggleCapa('reportes_ciudadanos'); // vuelve a encender con el dato nuevo
      }

    } catch (err) {
      status.classList.add('error');
      status.textContent = 'Error al enviar: ' + err.message;
    }
  }, (err) => {
    status.classList.add('error');
    status.textContent = 'No se pudo obtener tu ubicación: ' + err.message;
  });
}
