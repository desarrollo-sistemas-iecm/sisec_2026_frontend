<script setup>
import { ref, onMounted, onUnmounted, computed } from 'vue'
import {
  Bell, CheckCircle2, AlertCircle, FileEdit, CalendarRange,
  UploadCloud, Trash2, Send, MessageSquarePlus, ShieldCheck,
  Clock, Sparkles, Building, Check, X, RefreshCw, Eye,
  Search, Filter, Inbox, CheckCheck, User, MapPin, Tag
} from '@lucide/vue'
import api from '../services/api.js'
import Swal from 'sweetalert2'
import { useAuthStore } from '../stores/authStore.js'
import { useToast } from '../composables/useToast.js'
import { getSocket } from '../services/socket.js'
import AppCard from '../components/ui/AppCard.vue'
import AppButton from '../components/ui/AppButton.vue'
import AppModal from '../components/AppModal.vue'

const authStore = useAuthStore()
const toast = useToast()

const userPermiso = computed(() => Number(authStore.user?.permiso || authStore.user?.idpermiso || authStore.user?.id_tipousuario || 1))
const isDistrital = computed(() => userPermiso.value === 1)
const isAdmin = computed(() => userPermiso.value === 2)
const isSuperAdmin = computed(() => userPermiso.value === 3)
const userDistrito = computed(() => Number(authStore.user?.idsede || authStore.user?.id_distrito || 1))

const notificaciones = ref([])
const loading = ref(true)
const marcandoTodas = ref(false)
const marcandoId = ref(null)

// Filtros y Búsqueda
const tabFiltro = ref('todas') // 'todas' | 'no_leidas' | 'leidas'
const busqueda = ref('')
const filtroDistritoAdmin = ref(0) // 0: todos los distritos (para admin)

// Distritos 1 a 33
const distritosList = Array.from({ length: 33 }, (_, i) => ({
  id: i + 1,
  label: `Dirección Distrital ${String(i + 1).padStart(2, '0')}`
}))

// Modal Nuevo Mensaje Institucional
const modalNuevoMensajeOpen = ref(false)
const loadingCatalog = ref(false)
const catalogMensajes = ref([])
const idMensajeSeleccionado = ref('')
const comentarioAdicional = ref('')
const idAccionLigada = ref('')
const sendingMensaje = ref(false)

const mensajeObj = computed(() => {
  return catalogMensajes.value.find(m => String(m.id_mensaje_predeterminado) === String(idMensajeSeleccionado.value))
})

// Consulta de Notificaciones
const fetchNotificaciones = async () => {
  loading.value = true
  try {
    const { data } = await api.get('/notificaciones-2027/bandeja')
    notificaciones.value = data?.data ?? []
  } catch (error) {
    // Fallback secundario si aplica
    try {
      const { data } = await api.get('/notificaciones-2027')
      notificaciones.value = data?.data ?? []
    } catch (e) {
      console.error('Error fetching notifications:', e)
      toast.error('No se pudo cargar la bandeja de notificaciones.')
    }
  } finally {
    loading.value = false
  }
}

// Métricas de conteo
const totalCount = computed(() => notificaciones.value.length)
const noLeidasCount = computed(() => notificaciones.value.filter(n => !n.leido).length)
const leidasCount = computed(() => notificaciones.value.filter(n => n.leido).length)

// Lista Filtrada por Tab, Búsqueda y Distrito
const notificacionesFiltradas = computed(() => {
  let list = notificaciones.value

  // Filtro por tab de lectura
  if (tabFiltro.value === 'no_leidas') {
    list = list.filter(n => !n.leido)
  } else if (tabFiltro.value === 'leidas') {
    list = list.filter(n => n.leido)
  }

  // Filtro por distrito en modo Administrador
  if (!isDistrital.value && filtroDistritoAdmin.value > 0) {
    const d = Number(filtroDistritoAdmin.value)
    list = list.filter(n => Number(n.id_distrito_origen) === d || Number(n.id_distrito_destino) === d)
  }

  // Filtro por texto de búsqueda
  if (busqueda.value && busqueda.value.trim()) {
    const q = busqueda.value.toLowerCase().trim()
    list = list.filter(n => {
      const t = (n.titulo || '').toLowerCase()
      const m = (n.mensaje_base || '').toLowerCase()
      const c = (n.comentario_adicional || '').toLowerCase()
      const orig = (n.nombre_origen || n.usuario_origen || '').toLowerCase()
      const dest = (n.nombre_destino || n.usuario_destino || '').toLowerCase()
      const f = (n.folio_accion_educativa || '').toLowerCase()
      return t.includes(q) || m.includes(q) || c.includes(q) || orig.includes(q) || dest.includes(q) || f.includes(q)
    })
  }

  return list
})

// Marcar como leída una notificación individual
const marcarComoLeida = async (notif) => {
  if (notif.leido) return
  marcandoId.value = notif.id_mensaje
  try {
    const { data } = await api.patch(`/notificaciones-2027/${notif.id_mensaje}/leer`)
    if (data.success) {
      notif.leido = true
      notif.fecha_lectura = new Date().toISOString()
      toast.success('Notificación marcada como leída.')
    }
  } catch (error) {
    toast.error('No se pudo actualizar el estado de lectura.')
  } finally {
    marcandoId.value = null
  }
}

// Marcar todas como leídas
const marcarTodasLeidas = async () => {
  if (noLeidasCount.value === 0) return
  marcandoTodas.value = true
  try {
    const { data } = await api.patch('/notificaciones-2027/leer-todas')
    if (data.success) {
      const nowStr = new Date().toISOString()
      notificaciones.value.forEach(n => {
        if (!n.leido) {
          n.leido = true
          n.fecha_lectura = nowStr
        }
      })
      toast.success('Todas las notificaciones se marcaron como leídas.')
    }
  } catch (error) {
    toast.error('Error al marcar todas las notificaciones como leídas.')
  } finally {
    marcandoTodas.value = false
  }
}

// Cargar catálogo de plantillas predeterminadas
const cargarCatalogoMensajes = async () => {
  loadingCatalog.value = true
  try {
    const flujo = isDistrital.value ? 'DISTRITO_A_ADMIN' : 'ADMIN_A_SUPERADMIN'
    const { data } = await api.get('/notificaciones-2027/mensajes-predeterminados', {
      params: { tipo_flujo: flujo }
    })
    catalogMensajes.value = data?.data ?? []
    if (catalogMensajes.value.length > 0) {
      idMensajeSeleccionado.value = catalogMensajes.value[0].id_mensaje_predeterminado
    }
  } catch (error) {
    toast.error('No se pudo cargar el catálogo de mensajes predeterminados.')
  } finally {
    loadingCatalog.value = false
  }
}

const abrirModalNuevoMensaje = () => {
  comentarioAdicional.value = ''
  idAccionLigada.value = ''
  cargarCatalogoMensajes()
  modalNuevoMensajeOpen.value = true
}

const enviarMensaje = async () => {
  if (!idMensajeSeleccionado.value) {
    toast.warning('Selecciona un mensaje predeterminado.')
    return
  }

  const selected = mensajeObj.value
  if (!selected) return

  sendingMensaje.value = true
  try {
    const payload = {
      id_mensaje_predeterminado: selected.id_mensaje_predeterminado,
      id_acciones_educativas: idAccionLigada.value ? Number(idAccionLigada.value) : null,
      id_tipousuario_destino: isDistrital.value ? 2 : 3,
      titulo: selected.titulo,
      mensaje_base: selected.cuerpo_mensaje,
      comentario_adicional: comentarioAdicional.value.trim().slice(0, 100)
    }

    const { data } = await api.post('/notificaciones-2027/enviar', payload)
    if (data.success) {
      toast.success('Mensaje institucional enviado correctamente.')
      modalNuevoMensajeOpen.value = false
      fetchNotificaciones()
    }
  } catch (error) {
    toast.error(error?.response?.data?.message || 'Error al enviar el mensaje institucional.')
  } finally {
    sendingMensaje.value = false
  }
}

// Acción de Administrador: Atender solicitud
const atenderSolicitud = async (notif, resolucion) => {
  const { value: respuesta } = await Swal.fire({
    title: resolucion === 'ATENDIDA' ? 'Aprobar Solicitud' : 'Rechazar Solicitud',
    text: `Indica una nota o resolución para la Dirección Distrital ${notif.id_distrito_origen || ''}:`,
    input: 'text',
    inputPlaceholder: 'Ej. Solicitud autorizada formalmente por Administración Central.',
    showCancelButton: true,
    confirmButtonText: 'Confirmar',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: resolucion === 'ATENDIDA' ? '#10b981' : '#ef4444',
    background: '#1e1b4b',
    color: '#ffffff'
  })

  if (respuesta !== undefined) {
    try {
      await api.put(`/notificaciones-2027/${notif.id_mensaje}/atender`, {
        estado_solicitud: resolucion,
        respuesta_admin: respuesta
      })
      toast.success(`Solicitud marcada como ${resolucion}.`)
      fetchNotificaciones()
    } catch (error) {
      toast.error('No se pudo actualizar la solicitud.')
    }
  }
}

// Formateo exacto de fecha y hora
const formatDateTime = (dateString) => {
  if (!dateString) return 'No registrado'
  try {
    const s = String(dateString).trim()
    const clean = s.endsWith('Z') ? s.slice(0, -1) : s
    const date = new Date(clean.replace(' ', 'T'))
    if (isNaN(date.getTime())) return s
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: 'America/Mexico_City',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(date)
  } catch (e) {
    return String(dateString)
  }
}

// Sockets en tiempo real
let socket = null
onMounted(() => {
  fetchNotificaciones()
  try {
    socket = getSocket()
    if (socket) {
      socket.on('notificacion:nueva', (data) => {
        toast.info(`Nueva notificación: ${data?.titulo || 'Aviso del sistema'}`)
        fetchNotificaciones()
      })
      socket.on('notificacion:recordatorio_meta', (data) => {
        toast.info(`Recordatorio recibido: ${data?.titulo || 'Meta Anual'}`)
        fetchNotificaciones()
      })
      socket.on('notificacion:atendida', () => {
        fetchNotificaciones()
      })
    }
  } catch (err) {
    console.warn('[SOCKET] No se pudo inicializar escucha en notificaciones:', err)
  }
})

onUnmounted(() => {
  if (socket) {
    socket.off('notificacion:nueva')
    socket.off('notificacion:recordatorio_meta')
    socket.off('notificacion:atendida')
  }
})
</script>

<template>
  <div class="space-y-6 max-w-5xl mx-auto">
    <!-- Header Principal Institucional -->
    <header class="p-6 bg-gradient-to-r from-[#31204d] via-[#4d236b] to-[#6B2D8B] text-white rounded-3xl shadow-lg border border-purple-500/20 flex flex-col md:flex-row md:items-center justify-between gap-5">
      <div class="flex items-start sm:items-center gap-4">
        <div class="p-3.5 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 shadow-inner shrink-0">
          <Bell class="w-7 h-7 text-white" />
        </div>
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <h1 class="text-xl sm:text-2xl font-black tracking-tight text-white">
              Bandeja de Notificaciones y Comunicaciones
            </h1>
            <span v-if="noLeidasCount > 0" class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-400 text-amber-950 border border-amber-300 shadow-xs animate-pulse">
              <span class="w-2 h-2 rounded-full bg-amber-600"></span>
              {{ noLeidasCount }} pendiente{{ noLeidasCount > 1 ? 's' : '' }}
            </span>
          </div>
          <p class="text-purple-200 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
            Historial de avisos oficiales, recordatorios de metas, solicitudes de captura y resoluciones administrativas.
          </p>
        </div>
      </div>

      <!-- Acciones del Header -->
      <div class="flex items-center gap-2.5 self-start md:self-auto flex-wrap">
        <!-- Botón Marcar todas como leídas -->
        <button
          type="button"
          @click="marcarTodasLeidas"
          :disabled="noLeidasCount === 0 || marcandoTodas"
          class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-xs cursor-pointer active:scale-95"
          title="Marcar todas las notificaciones pendientes como leídas"
        >
          <CheckCheck class="w-4 h-4 text-emerald-300" :class="marcandoTodas ? 'animate-spin' : ''" />
          <span>Marcar todas leídas</span>
        </button>

        <!-- Botón Actualizar Estado -->
        <button
          type="button"
          @click="fetchNotificaciones"
          :disabled="loading"
          class="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white transition-all disabled:opacity-50 cursor-pointer shadow-xs active:scale-95"
          title="Refrescar bandeja"
        >
          <RefreshCw class="w-4 h-4" :class="loading ? 'animate-spin text-purple-200' : ''" />
        </button>

        <!-- Botón Redactar Nuevo Mensaje -->
        <button
          type="button"
          @click="abrirModalNuevoMensaje"
          class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#4d236b] hover:bg-purple-50 text-xs font-extrabold shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
        >
          <MessageSquarePlus class="w-4 h-4 text-[#6B2D8B] stroke-[2.5]" />
          <span>Nuevo Mensaje</span>
        </button>
      </div>
    </header>

    <!-- Barra de Filtros, Búsqueda y Pestañas -->
    <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
      <!-- Pestañas de Estado -->
      <div class="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0 overflow-x-auto">
        <button
          type="button"
          @click="tabFiltro = 'todas'"
          class="flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
          :class="tabFiltro === 'todas'
            ? 'bg-[#6B2D8B] text-white shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
        >
          <Inbox class="w-3.5 h-3.5" />
          <span>Todas</span>
          <span class="px-1.5 py-0.2 rounded-full text-[10px]" :class="tabFiltro === 'todas' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'">
            {{ totalCount }}
          </span>
        </button>

        <button
          type="button"
          @click="tabFiltro = 'no_leidas'"
          class="flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
          :class="tabFiltro === 'no_leidas'
            ? 'bg-amber-600 text-white shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
        >
          <Bell class="w-3.5 h-3.5" />
          <span>No Leídas</span>
          <span
            class="px-1.5 py-0.2 rounded-full text-[10px]"
            :class="noLeidasCount > 0 ? (tabFiltro === 'no_leidas' ? 'bg-white/30 text-white font-black' : 'bg-amber-100 text-amber-800 font-black') : 'bg-slate-200 dark:bg-slate-700 text-slate-500'"
          >
            {{ noLeidasCount }}
          </span>
        </button>

        <button
          type="button"
          @click="tabFiltro = 'leidas'"
          class="flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
          :class="tabFiltro === 'leidas'
            ? 'bg-emerald-600 text-white shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
        >
          <CheckCircle2 class="w-3.5 h-3.5" />
          <span>Historial Leídas</span>
          <span class="px-1.5 py-0.2 rounded-full text-[10px]" :class="tabFiltro === 'leidas' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'">
            {{ leidasCount }}
          </span>
        </button>
      </div>

      <!-- Filtro Distrito (Solo Admin / Superadmin) y Buscador -->
      <div class="flex items-center gap-3 flex-1 justify-end flex-wrap">
        <div v-if="!isDistrital" class="w-full sm:w-56 shrink-0">
          <select
            v-model="filtroDistritoAdmin"
            class="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-purple-500 font-medium cursor-pointer"
          >
            <option :value="0">Todos los Distritos (1 al 33)</option>
            <option v-for="d in distritosList" :key="d.id" :value="d.id">
              {{ d.label }}
            </option>
          </select>
        </div>

        <div class="relative w-full sm:w-64">
          <Search class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="busqueda"
            type="text"
            placeholder="Buscar por título, emisor o folio..."
            class="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-purple-500 font-medium"
          />
        </div>
      </div>
    </div>

    <!-- Lista Principal de Notificaciones -->
    <div class="space-y-4">
      <!-- Loading State -->
      <div v-if="loading" class="flex flex-col justify-center items-center py-24 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
        <div class="w-10 h-10 border-4 border-purple-200 border-t-[#6B2D8B] rounded-full animate-spin mb-3"></div>
        <p class="text-sm font-bold text-slate-600 dark:text-slate-300">Cargando historial de notificaciones...</p>
      </div>

      <!-- Empty State -->
      <div
        v-else-if="notificacionesFiltradas.length === 0"
        class="flex flex-col justify-center items-center py-20 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 text-slate-400 text-center px-4"
      >
        <div class="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3 text-slate-300 dark:text-slate-600">
          <Inbox class="w-8 h-8" />
        </div>
        <h3 class="text-base font-bold text-slate-700 dark:text-slate-200">
          {{ busqueda ? 'Sin coincidencias con la búsqueda' : 'Bandeja al día sin notificaciones' }}
        </h3>
        <p class="text-xs text-slate-400 max-w-md mt-1">
          {{ busqueda ? 'Intenta modificar el término de búsqueda o cambia la pestaña seleccionada.' : 'No tienes notificaciones pendientes bajo los filtros seleccionados.' }}
        </p>
      </div>

      <!-- Tarjetas de Notificaciones Detalladas -->
      <div
        v-for="notif in notificacionesFiltradas"
        :key="notif.id_mensaje"
        class="p-5 rounded-2xl border transition-all duration-200 shadow-xs relative group"
        :class="notif.leido
          ? 'bg-white dark:bg-slate-900/90 border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          : 'bg-purple-50/40 dark:bg-purple-950/20 border-purple-300 dark:border-purple-800 ring-1 ring-purple-400/20 shadow-purple-500/5'"
      >
        <!-- Fila Superior: Badges y Marcar como Leída -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <div class="flex items-center gap-2 flex-wrap">
            <!-- Badge Estado de Lectura -->
            <span
              v-if="!notif.leido"
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-700 animate-pulse"
            >
              <span class="w-2 h-2 rounded-full bg-amber-500"></span>
              No leída
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
            >
              <CheckCircle2 class="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              Leída
            </span>

            <!-- Badge Tipo de Notificación -->
            <span
              class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider"
              :class="notif.estado_solicitud === 'INFORMATIVA'
                ? 'bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                : notif.estado_solicitud === 'PENDIENTE'
                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                  : notif.estado_solicitud === 'RECHAZADA'
                    ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                    : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'"
            >
              <Tag class="w-3 h-3" />
              {{
                notif.estado_solicitud === 'INFORMATIVA'
                  ? 'Aviso Oficial'
                  : notif.estado_solicitud === 'ATENDIDA' && isDistrital
                    ? 'Resolución: Autorizada'
                    : notif.estado_solicitud === 'RECHAZADA' && isDistrital
                      ? 'Resolución: Rechazada'
                      : `Solicitud: ${notif.estado_solicitud}`
              }}
            </span>

            <!-- Badge de Folio de Acción Educativa si aplica -->
            <span
              v-if="notif.folio_accion_educativa"
              class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
            >
              {{ notif.folio_accion_educativa }}
            </span>
          </div>

          <!-- Botón Marcar Leída Individual (si no está leída) -->
          <button
            v-if="!notif.leido"
            type="button"
            @click="marcarComoLeida(notif)"
            :disabled="marcandoId === notif.id_mensaje"
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-100 dark:bg-purple-950/70 hover:bg-[#6B2D8B] text-[#6B2D8B] hover:text-white dark:text-purple-300 dark:hover:text-white text-xs font-bold transition-all border border-purple-200 dark:border-purple-800 cursor-pointer self-start sm:self-auto active:scale-95 shadow-2xs"
            title="Marcar esta notificación como vista y leída"
          >
            <Check class="w-3.5 h-3.5 stroke-[2.5]" />
            <span>{{ marcandoId === notif.id_mensaje ? 'Marcando...' : 'Marcar como leída' }}</span>
          </button>
        </div>

        <!-- Fila de Metadatos: De Quién, Para Quién y Horarios Exactos -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 my-3 text-xs bg-slate-50/70 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
          <!-- Emisor (De) -->
          <div class="flex items-center gap-2">
            <User class="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
            <div class="min-w-0">
              <span class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">De:</span>
              <span class="font-bold text-slate-800 dark:text-slate-200 truncate block">
                {{ notif.id_distrito_origen ? `Dirección Distrital ${String(notif.id_distrito_origen).padStart(2, '0')}` : 'Administración Central' }}
              </span>
              <span class="text-[11px] text-slate-500 dark:text-slate-400 truncate block">
                {{ notif.nombre_origen || notif.usuario_origen }}
              </span>
            </div>
          </div>

          <!-- Destinatario (Para) -->
          <div class="flex items-center gap-2">
            <MapPin class="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div class="min-w-0">
              <span class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Para:</span>
              <span class="font-bold text-slate-800 dark:text-slate-200 truncate block">
                {{ notif.id_distrito_destino ? `Dirección Distrital ${String(notif.id_distrito_destino).padStart(2, '0')}` : (notif.id_tipousuario_destino === 1 ? 'Todas las Direcciones Distritales' : 'Administración Central') }}
              </span>
              <span v-if="notif.nombre_destino" class="text-[11px] text-slate-500 dark:text-slate-400 truncate block">
                {{ notif.nombre_destino }}
              </span>
            </div>
          </div>

          <!-- Fecha y Hora de Envío -->
          <div class="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
            <Clock class="w-4 h-4 text-slate-400 shrink-0" />
            <div class="min-w-0">
              <span class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Enviado:</span>
              <span class="font-bold text-slate-800 dark:text-slate-200 font-mono text-[11px] block">
                {{ formatDateTime(notif.fecha_envio) }}
              </span>
            </div>
          </div>
        </div>

        <!-- Contenido Principal del Mensaje -->
        <div class="space-y-2 mt-3">
          <h2 class="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
            {{ notif.titulo }}
          </h2>
          <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-normal">
            {{ notif.mensaje_base }}
          </p>

          <!-- Observación específica adicional (si existe) -->
          <div
            v-if="notif.comentario_adicional"
            class="p-3 bg-purple-50/60 dark:bg-purple-950/30 rounded-xl border border-purple-200 dark:border-purple-800 text-xs text-purple-900 dark:text-purple-200 mt-2"
          >
            <span class="font-bold uppercase tracking-wider text-[10px] text-purple-700 dark:text-purple-300 block mb-0.5">
              Observación Específica del Remitente:
            </span>
            <p class="italic">"{{ notif.comentario_adicional }}"</p>
          </div>

          <!-- Resolución Administrativa si ya fue atendida -->
          <div
            v-if="notif.respuesta_admin"
            class="p-3 rounded-xl border text-xs mt-2"
            :class="notif.estado_solicitud === 'ATENDIDA'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'"
          >
            <div class="flex items-center justify-between gap-2 mb-1">
              <span class="font-bold uppercase tracking-wider text-[10px]">
                Resolución de Administración Central:
              </span>
              <span v-if="notif.fecha_atencion" class="text-[10px] font-mono opacity-80">
                {{ formatDateTime(notif.fecha_atencion) }}
              </span>
            </div>
            <p>{{ notif.respuesta_admin }}</p>
            <span v-if="notif.nombre_atendido" class="text-[10px] block mt-1 font-semibold opacity-75">
              Atendido por: {{ notif.nombre_atendido }}
            </span>
          </div>

          <!-- Botones de Acción para Administradores sobre Solicitudes Pendientes -->
          <div v-if="(isAdmin || isSuperAdmin) && notif.estado_solicitud === 'PENDIENTE'" class="flex items-center gap-2 pt-3">
            <AppButton
              variant="primary"
              size="sm"
              class="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              @click="atenderSolicitud(notif, 'ATENDIDA')"
            >
              <template #icon><Check class="w-3.5 h-3.5 stroke-[2.5]" /></template>
              Autorizar Solicitud
            </AppButton>
            <AppButton
              variant="secondary"
              size="sm"
              class="text-rose-600 hover:bg-rose-50 border border-rose-200 text-xs font-bold"
              @click="atenderSolicitud(notif, 'RECHAZADA')"
            >
              <template #icon><X class="w-3.5 h-3.5 stroke-[2.5]" /></template>
              Rechazar
            </AppButton>
          </div>
        </div>

        <!-- Footer de Auditoría: Cuándo se leyó / Estado de visualización -->
        <div class="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div v-if="notif.leido" class="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
            <Eye class="w-3.5 h-3.5" />
            <span>Vista y leída el <strong>{{ formatDateTime(notif.fecha_lectura || notif.fecha_envio) }}</strong></span>
          </div>
          <div v-else class="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
            <Clock class="w-3.5 h-3.5" />
            <span>Pendiente de lectura</span>
          </div>

          <span class="font-mono text-[10px] text-slate-400">
            ID #{{ notif.id_mensaje }}
          </span>
        </div>
      </div>
    </div>

    <!-- Modal Redactar Nuevo Mensaje Institucional -->
    <AppModal
      :open="modalNuevoMensajeOpen"
      title="Redactar Mensaje Institucional"
      maxWidth="max-w-lg"
      @close="modalNuevoMensajeOpen = false"
    >
      <div class="space-y-4 text-slate-700 dark:text-slate-300">
        <!-- Selector de Plantilla Predeterminada -->
        <div>
          <label class="block text-xs font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
            Plantilla Oficial de Mensaje Predeterminado
          </label>
          <div v-if="loadingCatalog" class="text-xs text-purple-600 py-2">
            Cargando catálogo institucional...
          </div>
          <select
            v-else
            v-model="idMensajeSeleccionado"
            class="w-full border rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
          >
            <option v-for="m in catalogMensajes" :key="m.id_mensaje_predeterminado" :value="m.id_mensaje_predeterminado">
              [{{ m.categoria }}] {{ m.titulo }}
            </option>
          </select>
        </div>

        <!-- Vista previa de la plantilla seleccionada -->
        <div v-if="mensajeObj" class="p-3.5 bg-purple-50 dark:bg-purple-950/40 rounded-xl border border-purple-200 dark:border-purple-800 text-xs">
          <p class="font-bold text-purple-950 dark:text-purple-200 mb-1">{{ mensajeObj.titulo }}</p>
          <p class="text-purple-800 dark:text-purple-300">{{ mensajeObj.cuerpo_mensaje }}</p>
        </div>

        <!-- Input para ID / Folio de Acción si aplica -->
        <div v-if="mensajeObj?.requiere_id_accion">
          <label class="block text-xs font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
            ID de la Acción Educativa Involucrada
          </label>
          <input
            v-model="idAccionLigada"
            type="number"
            placeholder="Ej. 10"
            class="w-full border rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
          />
        </div>

        <!-- Observación adicional de hasta 100 caracteres -->
        <div v-if="mensajeObj?.permite_comentario_adicional">
          <div class="flex justify-between items-center mb-1">
            <label class="block text-xs font-bold uppercase text-slate-600 dark:text-slate-400">
              Observación Específica (Máximo 100 caracteres)
            </label>
            <span class="text-[11px] font-mono" :class="comentarioAdicional.length > 90 ? 'text-amber-600 font-bold' : 'text-slate-400'">
              {{ comentarioAdicional.length }}/100
            </span>
          </div>
          <input
            v-model="comentarioAdicional"
            type="text"
            maxlength="100"
            placeholder="Detalla brevemente la situación institucional..."
            class="w-full border rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
          />
        </div>
      </div>

      <template #footer>
        <div class="flex items-center justify-end gap-3">
          <AppButton variant="secondary" @click="modalNuevoMensajeOpen = false">
            Cancelar
          </AppButton>
          <AppButton
            variant="primary"
            class="bg-[#6B2D8B] text-white hover:bg-[#582472]"
            :loading="sendingMensaje"
            @click="enviarMensaje"
          >
            <template #icon><Send class="w-4 h-4" /></template>
            Enviar Notificación
          </AppButton>
        </div>
      </template>
    </AppModal>
  </div>
</template>
