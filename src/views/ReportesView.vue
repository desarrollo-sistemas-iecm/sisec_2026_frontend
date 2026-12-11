<script setup>
import { computed, onMounted, reactive, ref, watch, defineAsyncComponent } from 'vue'
import Swal from 'sweetalert2'
import {
  FileSpreadsheet,
  FileText,
  Loader2,
  Download,
  AlertCircle,
  GraduationCap,
  ClipboardCheck,
  History,
  Users,
  Search,
  RotateCcw,
  Calendar,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  Eye,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
} from '@lucide/vue'
import api from '../services/api.js'
import { useAuthStore } from '../stores/authStore.js'
import { useToast } from '../composables/useToast.js'
import { useGsapAnimations } from '../composables/useGsapAnimations.js'

const FormatosView = defineAsyncComponent(() => import('./admin/FormatosView.vue'))

import AppCard from '../components/ui/AppCard.vue'
import AppButton from '../components/ui/AppButton.vue'

const toast = useToast()
const authStore = useAuthStore()
const { animarVista } = useGsapAnimations()
const vistaRef = ref(null)

// ── Pestaña Activa del Módulo (Reportes vs Formatos) ─────────────────────────
const moduloTab = ref('reportes')

// ── Permiso del usuario en sesión ────────────────────────────────────────────
const isAdmin = computed(() => Number(authStore.user?.permiso) >= 2)
const userDistrito = computed(() => Number(authStore.user?.idsede || authStore.user?.id_distrito || 1))

// ── Tipos Principales de Reporte (Diferenciados por Color y Vigencia) ─────────
const TIPOS_REPORTES = [
  {
    id: 'acciones_educativas',
    titulo: 'Acciones Educativas.',
    subtitulo: 'Desde 2027.',
    badge: 'Desde 2027.',
    badgeClass: 'bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700 font-black',
    descripcion: 'Reporte general de acciones educativas.',
    icon: GraduationCap,
    colorClass: 'border-purple-500/80 bg-purple-500/10 text-[#6B2D8B] dark:text-purple-300',
    activeClass: 'border-purple-600 bg-purple-50/70 dark:bg-purple-950/40 ring-2 ring-purple-600 shadow-purple-500/15 shadow-lg',
    inactiveClass: 'border-purple-200/80 dark:border-purple-900/40 bg-white dark:bg-iecm-dark-header hover:border-purple-400',
    footerTextClass: 'text-purple-700 dark:text-purple-300'
  },
  {
    id: 'encuestas',
    titulo: 'Encuestas de Satisfacción.',
    subtitulo: 'Desde 2027.',
    badge: 'Desde 2027.',
    badgeClass: 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 font-black',
    descripcion: 'Reporte de cuestionarios vinculados por acción educativa.',
    icon: ClipboardCheck,
    colorClass: 'border-emerald-500/80 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
    activeClass: 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-600 shadow-emerald-500/15 shadow-lg',
    inactiveClass: 'border-emerald-200/80 dark:border-emerald-900/40 bg-white dark:bg-iecm-dark-header hover:border-emerald-400',
    footerTextClass: 'text-emerald-700 dark:text-emerald-300'
  },
  {
    id: 'historico',
    titulo: 'Base Histórica (Talleres e Intervenciones)',
    subtitulo: '2026 y anteriores.',
    badge: '2026 y anteriores.',
    badgeClass: 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 font-black',
    descripcion: 'Reporte histórico de acciones educativas de años anteriores.',
    icon: History,
    colorClass: 'border-amber-500/80 bg-amber-500/10 text-amber-600 dark:text-amber-300',
    activeClass: 'border-amber-600 bg-amber-50/70 dark:bg-amber-950/40 ring-2 ring-amber-600 shadow-amber-500/15 shadow-lg',
    inactiveClass: 'border-amber-200/80 dark:border-amber-900/40 bg-white dark:bg-iecm-dark-header hover:border-amber-400',
    footerTextClass: 'text-amber-700 dark:text-amber-300'
  }
]

// ── Estado del Formulario de Filtros ──────────────────────────────────────────
const tipoSeleccionado = ref('acciones_educativas')
const filtroDistrito = ref(isAdmin.value ? 0 : userDistrito.value)
const fechaInic = ref('')
const fechaFin = ref('')

// Distritos 1 a 33
const distritosList = Array.from({ length: 33 }, (_, i) => ({
  id: i + 1,
  label: `Dirección Distrital ${String(i + 1).padStart(2, '0')}`
}))

// ── Estado de Datos y UI ─────────────────────────────────────────────────────
const consultando = ref(false)
const descargando = ref(false)
const reporteData = ref(null)
const paginaActual = ref(1)
const porPagina = ref(15)

// ── Ordenamiento de Columnas ──────────────────────────────────────────────────
const sortField = ref('')
const sortDir = ref('asc')

const toggleSort = (field) => {
  if (sortField.value === field) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortField.value = field
    sortDir.value = 'asc'
  }
  paginaActual.value = 1
}

const COLS_ACCIONES = [
  { key: 'num', label: '#', cls: 'p-2.5 pl-3 whitespace-nowrap' },
  { key: 'folio_accion_educativa', label: 'Folio Oficial', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'id_acciones_educativas', label: 'id_accion_educativa', cls: 'p-2.5 text-center whitespace-nowrap', center: true },
  { key: 'id_distrito', label: 'Distrito', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'con_convenio_texto', label: 'Convenio con Alcaldía', cls: 'p-2.5 text-center whitespace-nowrap', center: true },
  { key: 'clave_accion', label: 'Clave', cls: 'p-2.5 text-center whitespace-nowrap', center: true },
  { key: 'nombre_accion', label: 'Acción Educativa', cls: 'p-2.5 min-w-[220px] whitespace-nowrap' },
  { key: 'vertiente', label: 'Vertiente', cls: 'p-2.5 min-w-[140px] whitespace-nowrap' },
  { key: 'tipo_institucion', label: 'Tipo de Institución', cls: 'p-2.5 min-w-[160px] whitespace-nowrap' },
  { key: 'nombre_institucion', label: 'Institución / Espacio', cls: 'p-2.5 min-w-[190px] whitespace-nowrap' },
  { key: 'calle_numero', label: 'Calle y Número', cls: 'p-2.5 min-w-[170px] whitespace-nowrap' },
  { key: 'colonia', label: 'Colonia', cls: 'p-2.5 min-w-[130px] whitespace-nowrap' },
  { key: 'demarcacion', label: 'Demarcación (Alcaldía)', cls: 'p-2.5 min-w-[140px] whitespace-nowrap' },
  { key: 'cp', label: 'C.P.', cls: 'p-2.5 text-center whitespace-nowrap', center: true },
  { key: 'grupo_poblacion_atendida', label: 'Grupo / Población Atendida', cls: 'p-2.5 min-w-[160px] whitespace-nowrap' },
  { key: 'nombre_contacto', label: 'Contacto Enlace', cls: 'p-2.5 min-w-[150px] whitespace-nowrap' },
  { key: 'telefono_contacto', label: 'Teléfono Contacto', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'num_personas_atender', label: 'Aforo Est.', cls: 'p-2.5 text-center whitespace-nowrap', center: true },
  { key: 'nombre_cargo_persona_atendera', label: 'Persona que Atenderá', cls: 'p-2.5 min-w-[180px] whitespace-nowrap' },
  { key: 'modalidad_texto', label: 'Modalidad', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'fecha_programada', label: 'Fecha Prog.', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'fecha_realizacion', label: 'Fecha Real.', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'hora_inicio', label: 'Hora Inicio', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'hora_fin', label: 'Hora Fin', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'estado_texto', label: 'Estado', cls: 'p-2.5 whitespace-nowrap' },
  // Mujeres
  { key: 'm_1', label: '0-5', cls: 'p-2 text-center text-pink-700 dark:text-pink-300 whitespace-nowrap', center: true },
  { key: 'm_2', label: '6-11', cls: 'p-2 text-center text-pink-700 dark:text-pink-300 whitespace-nowrap', center: true },
  { key: 'm_3', label: '12-17', cls: 'p-2 text-center text-pink-700 dark:text-pink-300 whitespace-nowrap', center: true },
  { key: 'm_4', label: '18-29', cls: 'p-2 text-center text-pink-700 dark:text-pink-300 whitespace-nowrap', center: true },
  { key: 'm_5', label: '30-59', cls: 'p-2 text-center text-pink-700 dark:text-pink-300 whitespace-nowrap', center: true },
  { key: 'm_6', label: '60+', cls: 'p-2 text-center text-pink-700 dark:text-pink-300 whitespace-nowrap', center: true },
  { key: 'total_mujeres', label: 'Tot M', cls: 'p-2 text-center font-black bg-pink-50 dark:bg-pink-950/40 text-pink-700 dark:text-pink-300 whitespace-nowrap', center: true },
  // Hombres
  { key: 'h_1', label: '0-5', cls: 'p-2 text-center text-blue-700 dark:text-blue-300 whitespace-nowrap', center: true },
  { key: 'h_2', label: '6-11', cls: 'p-2 text-center text-blue-700 dark:text-blue-300 whitespace-nowrap', center: true },
  { key: 'h_3', label: '12-17', cls: 'p-2 text-center text-blue-700 dark:text-blue-300 whitespace-nowrap', center: true },
  { key: 'h_4', label: '18-29', cls: 'p-2 text-center text-blue-700 dark:text-blue-300 whitespace-nowrap', center: true },
  { key: 'h_5', label: '30-59', cls: 'p-2 text-center text-blue-700 dark:text-blue-300 whitespace-nowrap', center: true },
  { key: 'h_6', label: '60+', cls: 'p-2 text-center text-blue-700 dark:text-blue-300 whitespace-nowrap', center: true },
  { key: 'total_hombres', label: 'Tot H', cls: 'p-2 text-center font-black bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 whitespace-nowrap', center: true },
  // Persona No Binaria
  { key: 'nb_1', label: '0-5', cls: 'p-2 text-center text-purple-700 dark:text-purple-300 whitespace-nowrap', center: true },
  { key: 'nb_2', label: '6-11', cls: 'p-2 text-center text-purple-700 dark:text-purple-300 whitespace-nowrap', center: true },
  { key: 'nb_3', label: '12-17', cls: 'p-2 text-center text-purple-700 dark:text-purple-300 whitespace-nowrap', center: true },
  { key: 'nb_4', label: '18-29', cls: 'p-2 text-center text-purple-700 dark:text-purple-300 whitespace-nowrap', center: true },
  { key: 'nb_5', label: '30-59', cls: 'p-2 text-center text-purple-700 dark:text-purple-300 whitespace-nowrap', center: true },
  { key: 'nb_6', label: '60+', cls: 'p-2 text-center text-purple-700 dark:text-purple-300 whitespace-nowrap', center: true },
  { key: 'total_no_binario', label: 'Tot NB', cls: 'p-2 text-center font-black bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 whitespace-nowrap', center: true },
  // Otro
  { key: 'o_1', label: '0-5', cls: 'p-2 text-center text-amber-700 dark:text-amber-300 whitespace-nowrap', center: true },
  { key: 'o_2', label: '6-11', cls: 'p-2 text-center text-amber-700 dark:text-amber-300 whitespace-nowrap', center: true },
  { key: 'o_3', label: '12-17', cls: 'p-2 text-center text-amber-700 dark:text-amber-300 whitespace-nowrap', center: true },
  { key: 'o_4', label: '18-29', cls: 'p-2 text-center text-amber-700 dark:text-amber-300 whitespace-nowrap', center: true },
  { key: 'o_5', label: '30-59', cls: 'p-2 text-center text-amber-700 dark:text-amber-300 whitespace-nowrap', center: true },
  { key: 'o_6', label: '60+', cls: 'p-2 text-center text-amber-700 dark:text-amber-300 whitespace-nowrap', center: true },
  { key: 'total_otro', label: 'Tot Otro', cls: 'p-2 text-center font-black bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 whitespace-nowrap', center: true },
  // Prefiero No Decirlo
  { key: 'pnd_1', label: '0-5', cls: 'p-2 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap', center: true },
  { key: 'pnd_2', label: '6-11', cls: 'p-2 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap', center: true },
  { key: 'pnd_3', label: '12-17', cls: 'p-2 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap', center: true },
  { key: 'pnd_4', label: '18-29', cls: 'p-2 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap', center: true },
  { key: 'pnd_5', label: '30-59', cls: 'p-2 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap', center: true },
  { key: 'pnd_6', label: '60+', cls: 'p-2 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap', center: true },
  { key: 'total_pnd', label: 'Tot PND', cls: 'p-2 text-center font-black bg-slate-200/70 dark:bg-slate-700/60 text-slate-700 dark:text-slate-200 whitespace-nowrap', center: true },
  // Total General + Expediente
  { key: 'total_general', label: 'Total', cls: 'p-2 text-center font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 whitespace-nowrap', center: true },
  { key: 'tiene_registro', label: 'Reg. (F1)', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'tiene_foto', label: 'Foto (EF)', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'tiene_encuestas_pdf', label: 'Enc. PDF (ES)', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'total_encuestas_sistema', label: 'Enc. Sist.', cls: 'p-2 text-center whitespace-nowrap', center: true }
]

const COLS_ENCUESTAS = [
  { key: 'folio_accion_educativa', label: 'Folio Acción', cls: 'p-2.5 pl-3 whitespace-nowrap' },
  { key: 'id_distrito', label: 'Distrito', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'nombre_accion', label: 'Acción Educativa', cls: 'p-2.5 min-w-[200px] whitespace-nowrap' },
  { key: 'fecha_accion', label: 'Fecha Acción', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'folio_encuesta', label: 'Folio Encuesta', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'consecutivo_encuesta', label: '#', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'edad', label: 'Edad', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'genero', label: 'Género', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'fecha_registro', label: 'Fecha Registro', cls: 'p-2.5 whitespace-nowrap' },
  { key: 'p3', label: 'P3', cls: 'p-2 text-center text-emerald-700 whitespace-nowrap', center: true },
  { key: 'p4', label: 'P4', cls: 'p-2 text-center text-emerald-700 whitespace-nowrap', center: true },
  { key: 'p5', label: 'P5', cls: 'p-2 text-center text-emerald-700 whitespace-nowrap', center: true },
  { key: 'p6', label: 'P6', cls: 'p-2 text-center text-emerald-700 whitespace-nowrap', center: true },
  { key: 'p7', label: 'P7', cls: 'p-2 text-center text-emerald-700 whitespace-nowrap', center: true },
  { key: 'p8', label: 'P8', cls: 'p-2 text-center text-emerald-700 whitespace-nowrap', center: true },
  { key: 'promedio_satisfaccion', label: 'Promedio', cls: 'p-2.5 text-center font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 whitespace-nowrap', center: true },
  { key: 'nivel_satisfaccion', label: 'Nivel', cls: 'p-2.5 text-center whitespace-nowrap', center: true }
]

const COLS_HISTORICO = [
  { key: 'num', label: '#', cls: 'p-2 pl-3 text-center whitespace-nowrap', center: true },
  { key: 'id_distrito', label: 'DISTRI', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'idcurso', label: 'ID', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'curso', label: 'TALLER O INTERVENCIÓN', cls: 'p-2 min-w-[220px] whitespace-nowrap' },
  { key: 'presencial', label: 'PRESENC', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'virtual', label: 'VIRTU', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'institucion', label: 'INSTITUCIÓN', cls: 'p-2 min-w-[160px] whitespace-nowrap' },
  { key: 'total_m', label: 'GÉNERO', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'm1', label: '0-12', cls: 'p-2 text-center bg-slate-800 whitespace-nowrap', center: true },
  { key: 'm2', label: '13-16', cls: 'p-2 text-center bg-slate-800 whitespace-nowrap', center: true },
  { key: 'm3', label: '17-20', cls: 'p-2 text-center bg-slate-800 whitespace-nowrap', center: true },
  { key: 'm4', label: '21-30', cls: 'p-2 text-center bg-slate-800 whitespace-nowrap', center: true },
  { key: 'm5', label: '31-40', cls: 'p-2 text-center bg-slate-800 whitespace-nowrap', center: true },
  { key: 'm6', label: '41-50', cls: 'p-2 text-center bg-slate-800 whitespace-nowrap', center: true },
  { key: 'm7', label: '51-61', cls: 'p-2 text-center bg-slate-800 whitespace-nowrap', center: true },
  { key: 'm8', label: '>62', cls: 'p-2 text-center bg-slate-800 whitespace-nowrap', center: true },
  { key: 'total_m', label: 'TOT', cls: 'p-2 text-center bg-teal-800 font-black whitespace-nowrap', center: true },
  { key: 'duracion_formato', label: 'DURACIÓN', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'fecha', label: 'FECHA', cls: 'p-2 text-center whitespace-nowrap', center: true },
  { key: 'comentarios', label: 'COMENTARIOS', cls: 'p-2 whitespace-nowrap' },
  { key: 'convenio', label: 'CONVENIO', cls: 'p-2 text-center whitespace-nowrap', center: true }
]

// ── KPIs / Resumen del Reporte ────────────────────────────────────────────────
const resumen = computed(() => reporteData.value?.resumen || {})
const registrosTotales = computed(() => reporteData.value?.registros || [])

const registrosOrdenados = computed(() => {
  const list = registrosTotales.value
  if (!sortField.value) return list
  const dir = sortDir.value === 'asc' ? 1 : -1
  const f = sortField.value
  return [...list].sort((a, b) => {
    const va = a?.[f]
    const vb = b?.[f]
    const na = Number(va)
    const nb = Number(vb)
    const bothNumeric = va !== null && va !== '' && vb !== null && vb !== '' && !Number.isNaN(na) && !Number.isNaN(nb) && typeof va !== 'boolean'
    if (bothNumeric) return (na - nb) * dir
    return String(va ?? '').toLowerCase().localeCompare(String(vb ?? '').toLowerCase(), 'es') * dir
  })
})

const registrosPaginados = computed(() => {
  const inicio = (paginaActual.value - 1) * porPagina.value
  return registrosOrdenados.value.slice(inicio, inicio + porPagina.value)
})

const totalPaginas = computed(() => {
  return Math.ceil(registrosTotales.value.length / porPagina.value) || 1
})

// ── Consultar / Previsualizar Reporte ─────────────────────────────────────────
const consultarReporte = async () => {
  consultando.value = true
  reporteData.value = null
  paginaActual.value = 1

  try {
    const payload = {
      tipo: tipoSeleccionado.value,
      distrito: isAdmin.value ? Number(filtroDistrito.value) : userDistrito.value,
      fechaInic: fechaInic.value || null,
      fechaFin: fechaFin.value || null
    }

    const { data } = await api.post('/reportes/preview', payload)
    if (data.success) {
      reporteData.value = data.data
      if (!data.data.registros || data.data.registros.length === 0) {
        toast.info('No se encontraron registros con los filtros seleccionados.')
      } else {
        toast.success(`Se encontraron ${data.data.registros.length} registros.`)
      }
    }
  } catch (error) {
    console.error('Error al consultar reporte:', error)
    toast.error(error?.response?.data?.message || 'Error al obtener la previsualización del reporte.')
  } finally {
    consultando.value = false
  }
}

// ── Descargar Excel (.xlsx) ──────────────────────────────────────────────────
const descargarExcel = async () => {
  descargando.value = true
  try {
    const payload = {
      tipo: tipoSeleccionado.value,
      distrito: isAdmin.value ? Number(filtroDistrito.value) : userDistrito.value,
      fechaInic: fechaInic.value || null,
      fechaFin: fechaFin.value || null
    }

    const response = await api.post('/reportes/generar', payload, {
      responseType: 'blob'
    })

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url

    const hoy = new Date().toISOString().split('T')[0]
    let nombreReporte = 'Reporte'
    if (tipoSeleccionado.value === 'acciones_educativas') nombreReporte = 'Acciones_Educativas'
    if (tipoSeleccionado.value === 'encuestas') nombreReporte = 'Encuestas_Satisfaccion'
    if (tipoSeleccionado.value === 'historico') nombreReporte = 'Historico_Talleres_Intervenciones'

    a.download = `SISEAEEC_${nombreReporte}_${hoy}.xlsx`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)

    toast.success('Archivo Excel generado y descargado exitosamente.')
  } catch (error) {
    console.error('Error al generar Excel:', error)
    toast.error('No se pudo generar el archivo Excel. Verifica los filtros e intenta de nuevo.')
  } finally {
    descargando.value = false
  }
}

const limpiarFiltros = () => {
  filtroDistrito.value = isAdmin.value ? 0 : userDistrito.value
  fechaInic.value = ''
  fechaFin.value = ''
  reporteData.value = null
  paginaActual.value = 1
}

watch(tipoSeleccionado, () => {
  reporteData.value = null
  paginaActual.value = 1
  sortField.value = ''
  sortDir.value = 'asc'
})

const getEstadoRowClass = (idEstado) => {
  switch (Number(idEstado)) {
    case 3:
      return 'border-l-4 border-l-emerald-500 bg-emerald-50/35 dark:bg-emerald-950/15 hover:bg-emerald-50/75 dark:hover:bg-emerald-950/30'
    case 2:
      return 'border-l-4 border-l-blue-500 bg-blue-50/35 dark:bg-blue-950/15 hover:bg-blue-50/75 dark:hover:bg-blue-950/30'
    case 4:
      return 'border-l-4 border-l-rose-500 bg-rose-50/35 dark:bg-rose-950/15 hover:bg-rose-50/75 dark:hover:bg-rose-950/30'
    default: // 1: Sin Capturar
      return 'border-l-4 border-l-amber-500 bg-amber-50/35 dark:bg-amber-950/15 hover:bg-amber-50/75 dark:hover:bg-amber-950/30'
  }
}

const getEstadoBadgeClass = (idEstado) => {
  switch (Number(idEstado)) {
    case 3:
      return 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700'
    case 2:
      return 'bg-blue-100 text-blue-800 border border-blue-300 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-700'
    case 4:
      return 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-700'
    default: // 1: Sin Capturar
      return 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700'
  }
}

const getClaveStyle = (colorHex) => {
  const clean = String(colorHex || '#6B2D8B').replace('#', '').trim()
  const hex = /^[0-9A-Fa-f]{6}$/.test(clean) ? clean : '6B2D8B'
  const r = parseInt(hex.substr(0, 2), 16)
  const g = parseInt(hex.substr(2, 2), 16)
  const b = parseInt(hex.substr(4, 2), 16)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000
  return {
    backgroundColor: `#${hex}`,
    color: yiq >= 135 ? '#0f172a' : '#ffffff'
  }
}

const formatDistrito = (id) => {
  const num = Number(id || 0)
  return num === 0 ? 'CEN' : `DD${String(num).padStart(2, '0')}`
}

const getGeneroClass = (genero) => {
  const g = String(genero || '').toLowerCase()
  if (g.includes('mujer')) return 'bg-pink-50/90 dark:bg-pink-950/40 text-pink-700 dark:text-pink-300 font-bold border-x border-pink-200/60 dark:border-pink-900/40'
  if (g.includes('hombre')) return 'bg-blue-50/90 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold border-x border-blue-200/60 dark:border-blue-900/40'
  if (g.includes('binari') || g.includes('persona')) return 'bg-purple-50/90 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-bold border-x border-purple-200/60 dark:border-purple-900/40'
  if (g.includes('otro')) return 'bg-amber-50/90 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-bold border-x border-amber-200/60 dark:border-amber-900/40'
  if (g.includes('decirlo') || g.includes('pnd')) return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold border-x border-slate-300 dark:border-slate-700'
  return 'text-slate-600 dark:text-slate-300'
}

onMounted(() => {
  animarVista(vistaRef.value)
  // Consulta automática inicial
  consultarReporte()
})
</script>

<template>
  <div ref="vistaRef" class="space-y-6">
    <!-- Navegación Superior de Pestañas: Reportes Estadísticos vs Formatos Normativos -->
    <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 pb-2 border-b border-slate-200 dark:border-white/10">
      <div class="flex items-center gap-1.5 sm:gap-2 p-1.5 bg-slate-100 dark:bg-slate-900/80 rounded-2xl border border-slate-200 dark:border-white/10 overflow-x-auto max-w-full">
        <button
          type="button"
          @click="moduloTab = 'reportes'"
          class="flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
          :class="moduloTab === 'reportes'
            ? 'bg-[#6B2D8B] text-white shadow-md shadow-purple-900/25'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
        >
          <FileSpreadsheet class="w-4 h-4 shrink-0" />
          <span>Reportes y Estadísticas</span>
        </button>

        <button
          type="button"
          @click="moduloTab = 'formatos'"
          class="flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
          :class="moduloTab === 'formatos'
            ? 'bg-[#6B2D8B] text-white shadow-md shadow-purple-900/25'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'"
        >
          <FileText class="w-4 h-4 shrink-0" />
          <span>Formatos y Documentos Oficiales</span>
          <span class="hidden sm:inline-block text-[10px] font-black px-2 py-0.5 rounded-full bg-white/20 text-white border border-white/20">
            Descargas
          </span>
        </button>
      </div>
    </div>

    <!-- Pestaña 1: Reportes y Estadísticas -->
    <div v-if="moduloTab === 'reportes'" class="space-y-6">
      <!-- Header Institucional -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-purple-100 dark:bg-purple-950/60 text-[#6B2D8B] dark:text-purple-300 border border-purple-200/80 dark:border-purple-800/60">
              <FileSpreadsheet class="w-3.5 h-3.5" />
              Módulo de Reportería Institucional
            </span>
          </div>
          <h1 class="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Reportes y Estadísticas Oficiales
          </h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            Consulta y descarga los reportes integrales de Acciones Educativas, Encuestas de Satisfacción y Base Histórica.
          </p>
        </div>
      </div>

      <!-- 1. SELECTOR DE TIPO DE REPORTE (3 CARDS DIFERENCIADOS POR COLOR) -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          v-for="rep in TIPOS_REPORTES"
          :key="rep.id"
          @click="tipoSeleccionado = rep.id"
          class="relative p-5 rounded-2xl border transition-all duration-200 cursor-pointer shadow-xs hover:shadow-md flex flex-col justify-between group"
          :class="tipoSeleccionado === rep.id ? rep.activeClass : rep.inactiveClass"
        >
          <div>
            <div class="flex items-center justify-between gap-2 mb-3">
              <span class="text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border shadow-2xs" :class="rep.badgeClass">
                {{ rep.badge }}
              </span>
              <div
                class="w-8 h-8 rounded-xl flex items-center justify-center transition-transform group-hover:scale-110"
                :class="rep.colorClass"
              >
                <component :is="rep.icon" class="w-4 h-4" />
              </div>
            </div>
            <h3 class="text-base font-extrabold text-slate-800 dark:text-slate-100 mb-1">
              {{ rep.titulo }}
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 leading-relaxed">
              {{ rep.descripcion }}
            </p>
          </div>

          <div class="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs font-bold">
            <span :class="tipoSeleccionado === rep.id ? rep.footerTextClass : 'text-slate-400'">
              {{ tipoSeleccionado === rep.id ? '● Reporte Activo' : 'Seleccionar reporte' }}
            </span>
            <CheckCircle2
              v-if="tipoSeleccionado === rep.id"
              class="w-4 h-4"
              :class="rep.footerTextClass"
            />
          </div>
        </div>
      </div>

    <!-- 2. BARRA DE FILTROS Y ACCIONES -->
    <AppCard class="border-slate-200/80 dark:border-white/10 shadow-xs">
      <div class="p-4 space-y-4">
        <div class="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-white/5 pb-3">
          <span class="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 uppercase tracking-wider">
            <Filter class="w-4 h-4 text-purple-600" />
            Filtros de Búsqueda
          </span>
          <button
            type="button"
            @click="limpiarFiltros"
            class="text-xs font-semibold text-slate-500 hover:text-purple-600 flex items-center gap-1 transition-colors cursor-pointer"
          >
            <RotateCcw class="w-3.5 h-3.5" />
            Limpiar filtros
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <!-- Filtro Distrito -->
          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              Dirección Distrital
            </label>
            <select
              v-model="filtroDistrito"
              :disabled="!isAdmin"
              class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:border-iecm-morado focus:ring-2 focus:ring-iecm-morado/20 disabled:opacity-70 transition-all font-medium cursor-pointer"
            >
              <option :value="0" v-if="isAdmin">Todos los Distritos (1 al 33)</option>
              <option v-for="d in distritosList" :key="d.id" :value="d.id">
                {{ d.label }}
              </option>
            </select>
            <span v-if="!isAdmin" class="text-[10px] text-slate-400 mt-1 block">
              Bloqueado a tu distrito asignado
            </span>
          </div>

          <!-- Filtro Fecha Inicio -->
          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              Fecha Inicio (ej. 2026-11-23)
            </label>
            <input
              v-model="fechaInic"
              type="date"
              placeholder="AAAA-MM-DD"
              class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:border-iecm-morado focus:ring-2 focus:ring-iecm-morado/20 transition-all font-medium"
            />
          </div>

          <!-- Filtro Fecha Fin -->
          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              Fecha Fin (ej. 2026-11-23)
            </label>
            <input
              v-model="fechaFin"
              type="date"
              placeholder="AAAA-MM-DD"
              class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:border-iecm-morado focus:ring-2 focus:ring-iecm-morado/20 transition-all font-medium"
            />
          </div>

          <!-- Botones de Acción -->
          <div class="flex flex-col sm:flex-row items-stretch sm:items-end gap-2 sm:col-span-2 lg:col-span-1">
            <AppButton
              variant="primary"
              size="md"
              :loading="consultando"
              class="flex-1 bg-[#6B2D8B] hover:bg-[#582472] text-white font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              @click="consultarReporte"
            >
              <template #icon v-if="!consultando"><Search class="w-4 h-4" /></template>
              Consultar
            </AppButton>

            <AppButton
              variant="success"
              size="md"
              :loading="descargando"
              class="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              @click="descargarExcel"
            >
              <template #icon v-if="!descargando"><Download class="w-4 h-4" /></template>
              Excel (.xlsx)
            </AppButton>
          </div>
        </div>
      </div>
    </AppCard>

    <!-- 3. RESUMEN / KPIS SEGÚN EL REPORTE -->
    <div
      v-if="reporteData"
      class="grid gap-3"
      :class="tipoSeleccionado === 'encuestas' ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7' : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6'"
    >
      <!-- KPIs para Acciones Educativas -->
      <template v-if="tipoSeleccionado === 'acciones_educativas'">
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-purple-200 dark:border-purple-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Acciones</span>
          <span class="text-xl font-black text-[#6B2D8B] dark:text-purple-300">{{ resumen.totalAcciones || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-emerald-200 dark:border-emerald-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Total Beneficiados</span>
          <span class="text-xl font-black text-emerald-600 dark:text-emerald-400">{{ resumen.totalGeneral || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-pink-200 dark:border-pink-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Mujeres</span>
          <span class="text-xl font-black text-pink-600 dark:text-pink-400">{{ resumen.totalMujeres || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-blue-200 dark:border-blue-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Hombres</span>
          <span class="text-xl font-black text-blue-600 dark:text-blue-400">{{ resumen.totalHombres || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-violet-200 dark:border-violet-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Otras Identidades</span>
          <span class="text-xl font-black text-violet-600 dark:text-violet-400">{{ resumen.totalOtras || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-purple-200 dark:border-purple-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Encuestas Sistema</span>
          <span class="text-xl font-black text-purple-700 dark:text-purple-300">{{ resumen.totalEncuestas || 0 }}</span>
        </div>
      </template>

      <!-- KPIs para Encuestas -->
      <template v-else-if="tipoSeleccionado === 'encuestas'">
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-emerald-200 dark:border-emerald-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Total Encuestas</span>
          <span class="text-2xl font-black text-emerald-600 dark:text-emerald-400">{{ resumen.totalEncuestas || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-purple-200 dark:border-purple-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Promedio General</span>
          <div class="flex items-center gap-1.5">
            <span class="text-2xl font-black text-[#6B2D8B] dark:text-purple-300">{{ resumen.promedioGlobal || 0 }}</span>
            <span class="text-xs font-semibold text-slate-400">/ 5.0</span>
          </div>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-pink-200 dark:border-pink-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Mujeres</span>
          <span class="text-xl font-black text-pink-600 dark:text-pink-400">{{ resumen.distribucionGenero?.mujeres || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-blue-200 dark:border-blue-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Hombres</span>
          <span class="text-xl font-black text-blue-600 dark:text-blue-400">{{ resumen.distribucionGenero?.hombres || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-purple-200 dark:border-purple-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">No Binario</span>
          <span class="text-xl font-black text-purple-600 dark:text-purple-400">{{ resumen.distribucionGenero?.noBinario || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-amber-200 dark:border-amber-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Otro</span>
          <span class="text-xl font-black text-amber-600 dark:text-amber-400">{{ resumen.distribucionGenero?.otro || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-slate-200 dark:border-slate-700 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Prefiero No Decirlo</span>
          <span class="text-xl font-black text-slate-600 dark:text-slate-300">{{ resumen.distribucionGenero?.prefieroNoDecirlo || 0 }}</span>
        </div>
      </template>

      <!-- KPIs para Histórico -->
      <template v-else-if="tipoSeleccionado === 'historico'">
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs col-span-2">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Actividades Registradas</span>
          <span class="text-2xl font-black text-slate-800 dark:text-slate-100">{{ resumen.totalActividades || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-teal-200 dark:border-teal-900/50 rounded-xl shadow-xs col-span-2">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Población Total</span>
          <span class="text-2xl font-black text-teal-600 dark:text-teal-400">{{ resumen.totalGeneral || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-pink-200 dark:border-pink-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Mujeres</span>
          <span class="text-xl font-black text-pink-600">{{ resumen.totalMujeres || 0 }}</span>
        </div>
        <div class="p-3.5 bg-white dark:bg-iecm-dark-header border border-blue-200 dark:border-blue-900/50 rounded-xl shadow-xs">
          <span class="text-[11px] font-bold text-slate-500 uppercase block">Hombres</span>
          <span class="text-xl font-black text-blue-600">{{ resumen.totalHombres || 0 }}</span>
        </div>
      </template>
    </div>

    <!-- 4. TABLA DE PREVISUALIZACIÓN CON SECCIONES EN COLOR -->
    <AppCard class="border-slate-200/80 dark:border-white/10 shadow-xs overflow-hidden">
      <!-- Loading State -->
      <div v-if="consultando" class="p-16 flex flex-col items-center justify-center text-center">
        <Loader2 class="w-10 h-10 text-[#6B2D8B] animate-spin mb-3" />
        <h4 class="text-base font-bold text-slate-800 dark:text-slate-100">Cargando datos del reporte...</h4>
        <p class="text-xs text-slate-400">Procesando registros de la base de datos.</p>
      </div>

      <!-- Empty State -->
      <div v-else-if="!reporteData || registrosTotales.length === 0" class="p-16 text-center">
        <AlertCircle class="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
        <h4 class="text-base font-bold text-slate-700 dark:text-slate-300">No hay registros disponibles</h4>
        <p class="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
          Modifica los filtros de distrito o fechas y presiona "Consultar" para ver los datos.
        </p>
      </div>

      <!-- Tabla de Datos -->
      <div v-else class="overflow-x-auto">
        <!-- Leyenda de Colores por Estado (Únicamente para Reporte de Acciones Educativas) -->
        <div
          v-if="tipoSeleccionado === 'acciones_educativas'"
          class="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-900/50 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-[11px]"
        >
          <span class="font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Desglose por Estado ({{ resumen.totalAcciones || 0 }} registros):
          </span>
          <div class="flex flex-wrap items-center gap-2">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700">
              <span class="w-2 h-2 rounded-full bg-amber-500"></span>
              Sin Capturar: {{ resumen.totalSinCapturar || 0 }}
            </span>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold bg-blue-100 text-blue-800 border border-blue-300 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-700">
              <span class="w-2 h-2 rounded-full bg-blue-500"></span>
              Capturadas: {{ resumen.totalCapturadas || 0 }}
            </span>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700">
              <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
              Finalizadas: {{ resumen.totalFinalizadas || 0 }}
            </span>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700">
              <span class="w-2 h-2 rounded-full bg-rose-500"></span>
              Canceladas: {{ resumen.totalCanceladas || 0 }}
            </span>
          </div>
        </div>

        <!-- ── TABLA 1: ACCIONES EDUCATIVAS ─────────────────────────────── -->
        <table v-if="tipoSeleccionado === 'acciones_educativas'" class="w-full text-xs text-left border-collapse min-w-[3900px]">
          <thead>
            <!-- Fila Superior de Categorías con Colores Temáticos (5 géneros completos × 6 edades + total cada uno) -->
            <tr class="text-[10px] uppercase font-black tracking-wider text-white">
              <th colspan="25" class="p-2.5 text-center bg-[#6B2D8B] border-r border-purple-800/60">
                1. Datos Generales de la Acción Educativa (Programación y Seguimiento)
              </th>
              <th colspan="7" class="p-2.5 text-center bg-pink-600 border-r border-pink-700/60">
                2. Población Beneficiada - Mujeres
              </th>
              <th colspan="7" class="p-2.5 text-center bg-blue-600 border-r border-blue-700/60">
                3. Población Beneficiada - Hombres
              </th>
              <th colspan="7" class="p-2.5 text-center bg-purple-700 border-r border-purple-800/60">
                4. Persona No Binaria
              </th>
              <th colspan="7" class="p-2.5 text-center bg-amber-600 border-r border-amber-700/60">
                5. Otro
              </th>
              <th colspan="7" class="p-2.5 text-center bg-slate-600 border-r border-slate-700/60">
                6. Prefiero No Decirlo
              </th>
              <th class="p-2.5 text-center bg-emerald-600 border-r border-emerald-700/60">
                Total
              </th>
              <th colspan="4" class="p-2.5 text-center bg-slate-700">
                7. Expediente Digital
              </th>
            </tr>
            <!-- Fila Inferior de Columnas (con ordenamiento en todas las columnas) -->
            <tr class="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold border-b border-slate-200 dark:border-white/10">
              <th
                v-for="col in COLS_ACCIONES"
                :key="col.key"
                :class="[col.cls, 'cursor-pointer select-none hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors']"
                @click="toggleSort(col.key)"
              >
                <span class="inline-flex items-center gap-1" :class="col.center ? 'justify-center' : ''">
                  {{ col.label }}
                  <ArrowUp v-if="sortField === col.key && sortDir === 'asc'" class="w-3 h-3 text-[#6B2D8B] dark:text-purple-300 shrink-0" />
                  <ArrowDown v-else-if="sortField === col.key && sortDir === 'desc'" class="w-3 h-3 text-[#6B2D8B] dark:text-purple-300 shrink-0" />
                  <ArrowUpDown v-else class="w-3 h-3 text-slate-400 opacity-65 shrink-0" />
                </span>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-white/5">
            <tr
              v-for="r in registrosPaginados"
              :key="r.id_acciones_educativas"
              class="transition-colors"
              :class="getEstadoRowClass(r.id_estado)"
            >
              <td class="p-2.5 pl-3 font-mono text-slate-400">{{ r.num }}</td>
              <td class="p-2.5 font-mono whitespace-nowrap">
                <span
                  v-if="r.folio_accion_educativa && r.folio_accion_educativa !== 'Sin folio'"
                  class="inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700"
                >
                  {{ r.folio_accion_educativa }}
                </span>
                <span
                  v-else
                  class="inline-block px-2 py-0.5 rounded text-[11px] font-bold italic bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-700"
                >
                  Sin folio
                </span>
              </td>
              <td class="p-2.5 text-center font-mono font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">{{ r.id_acciones_educativas }}</td>
              <td class="p-2.5 font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">{{ formatDistrito(r.id_distrito) }}</td>
              <td class="p-2.5 text-center">
                <span
                  class="px-2 py-0.5 rounded text-[10px] font-bold"
                  :class="r.con_convenio_texto === 'SI'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'"
                >
                  {{ r.con_convenio_texto || 'NO' }}
                </span>
              </td>
              <td class="p-2.5 text-center whitespace-nowrap">
                <span
                  class="inline-block px-2 py-0.5 rounded font-mono text-[11px] font-extrabold shadow-2xs"
                  :style="getClaveStyle(r.color_accion)"
                >
                  {{ r.clave_accion || '—' }}
                </span>
              </td>
              <td class="p-2.5 font-medium text-slate-800 dark:text-slate-200">{{ r.nombre_accion }}</td>
              <td class="p-2.5 text-slate-600 dark:text-slate-300">{{ r.vertiente || '—' }}</td>
              <td class="p-2.5 text-slate-600 dark:text-slate-300">{{ r.tipo_institucion || '—' }}</td>
              <td class="p-2.5 font-medium text-slate-800 dark:text-slate-200">{{ r.nombre_institucion || '—' }}</td>
              <td class="p-2.5 text-slate-600 dark:text-slate-300">{{ r.calle_numero || '—' }}</td>
              <td class="p-2.5 text-slate-600 dark:text-slate-300">{{ r.colonia || '—' }}</td>
              <td class="p-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">{{ r.demarcacion || '—' }}</td>
              <td class="p-2.5 text-center font-mono text-slate-600 dark:text-slate-300">{{ r.cp || '—' }}</td>
              <td class="p-2.5">
                <span v-if="r.grupo_poblacion_atendida" class="text-slate-700 dark:text-slate-200">{{ r.grupo_poblacion_atendida }}</span>
                <span v-else class="italic text-slate-400 dark:text-slate-500">No aplica</span>
              </td>
              <td class="p-2.5 text-slate-700 dark:text-slate-300">{{ r.nombre_contacto || '—' }}</td>
              <td class="p-2.5 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">{{ r.telefono_contacto || '—' }}</td>
              <td class="p-2.5 text-center font-mono font-bold text-slate-700 dark:text-slate-200">{{ r.num_personas_atender ?? 0 }}</td>
              <td class="p-2.5 text-slate-700 dark:text-slate-300">{{ r.nombre_cargo_persona_atendera || '—' }}</td>
              <td class="p-2.5 whitespace-nowrap">
                <span
                  class="px-2 py-0.5 rounded text-[10px] font-bold"
                  :class="r.modalidad === -1
                    ? 'bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                    : r.modalidad === 1
                      ? 'bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'"
                >
                  {{ r.modalidad_texto }}
                </span>
              </td>
              <td class="p-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">{{ r.fecha_programada || '—' }}</td>
              <td class="p-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">{{ r.fecha_realizacion || '—' }}</td>
              <td class="p-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">{{ r.hora_inicio || r.hora_programada || '—' }}</td>
              <td class="p-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">{{ r.hora_fin || r.duracion_real || '—' }}</td>
              <td class="p-2.5">
                <span
                  class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap"
                  :class="getEstadoBadgeClass(r.id_estado)"
                >
                  <span class="w-1.5 h-1.5 rounded-full" :class="{
                    'bg-amber-500': Number(r.id_estado) === 1,
                    'bg-blue-500': Number(r.id_estado) === 2,
                    'bg-emerald-500': Number(r.id_estado) === 3,
                    'bg-rose-500': Number(r.id_estado) === 4
                  }"></span>
                  {{ r.estado_texto }}
                </span>
              </td>
              <!-- Mujeres -->
              <td class="p-2 text-center text-pink-600 font-medium">{{ r.m_1 }}</td>
              <td class="p-2 text-center text-pink-600 font-medium">{{ r.m_2 }}</td>
              <td class="p-2 text-center text-pink-600 font-medium">{{ r.m_3 }}</td>
              <td class="p-2 text-center text-pink-600 font-medium">{{ r.m_4 }}</td>
              <td class="p-2 text-center text-pink-600 font-medium">{{ r.m_5 }}</td>
              <td class="p-2 text-center text-pink-600 font-medium">{{ r.m_6 }}</td>
              <td class="p-2 text-center font-bold bg-pink-50/70 dark:bg-pink-950/30 text-pink-700 dark:text-pink-300">{{ r.total_mujeres }}</td>
              <!-- Hombres -->
              <td class="p-2 text-center text-blue-600 font-medium">{{ r.h_1 }}</td>
              <td class="p-2 text-center text-blue-600 font-medium">{{ r.h_2 }}</td>
              <td class="p-2 text-center text-blue-600 font-medium">{{ r.h_3 }}</td>
              <td class="p-2 text-center text-blue-600 font-medium">{{ r.h_4 }}</td>
              <td class="p-2 text-center text-blue-600 font-medium">{{ r.h_5 }}</td>
              <td class="p-2 text-center text-blue-600 font-medium">{{ r.h_6 }}</td>
              <td class="p-2 text-center font-bold bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300">{{ r.total_hombres }}</td>
              <!-- Persona No Binaria -->
              <td class="p-2 text-center text-purple-600 font-medium">{{ r.nb_1 }}</td>
              <td class="p-2 text-center text-purple-600 font-medium">{{ r.nb_2 }}</td>
              <td class="p-2 text-center text-purple-600 font-medium">{{ r.nb_3 }}</td>
              <td class="p-2 text-center text-purple-600 font-medium">{{ r.nb_4 }}</td>
              <td class="p-2 text-center text-purple-600 font-medium">{{ r.nb_5 }}</td>
              <td class="p-2 text-center text-purple-600 font-medium">{{ r.nb_6 }}</td>
              <td class="p-2 text-center font-bold bg-purple-50/70 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300">{{ r.total_no_binario }}</td>
              <!-- Otro -->
              <td class="p-2 text-center text-amber-600 font-medium">{{ r.o_1 }}</td>
              <td class="p-2 text-center text-amber-600 font-medium">{{ r.o_2 }}</td>
              <td class="p-2 text-center text-amber-600 font-medium">{{ r.o_3 }}</td>
              <td class="p-2 text-center text-amber-600 font-medium">{{ r.o_4 }}</td>
              <td class="p-2 text-center text-amber-600 font-medium">{{ r.o_5 }}</td>
              <td class="p-2 text-center text-amber-600 font-medium">{{ r.o_6 }}</td>
              <td class="p-2 text-center font-bold bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300">{{ r.total_otro }}</td>
              <!-- Prefiero No Decirlo -->
              <td class="p-2 text-center text-slate-600 dark:text-slate-300 font-medium">{{ r.pnd_1 }}</td>
              <td class="p-2 text-center text-slate-600 dark:text-slate-300 font-medium">{{ r.pnd_2 }}</td>
              <td class="p-2 text-center text-slate-600 dark:text-slate-300 font-medium">{{ r.pnd_3 }}</td>
              <td class="p-2 text-center text-slate-600 dark:text-slate-300 font-medium">{{ r.pnd_4 }}</td>
              <td class="p-2 text-center text-slate-600 dark:text-slate-300 font-medium">{{ r.pnd_5 }}</td>
              <td class="p-2 text-center text-slate-600 dark:text-slate-300 font-medium">{{ r.pnd_6 }}</td>
              <td class="p-2 text-center font-bold bg-slate-200/70 dark:bg-slate-700/60 text-slate-700 dark:text-slate-200">{{ r.total_pnd }}</td>
              <!-- Total -->
              <td class="p-2 text-center font-black bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">{{ r.total_general }}</td>
              <!-- Evidencias -->
              <td class="p-2 text-center" :title="r.archivo_registro || 'Sin archivo F1'">
                <span :class="r.tiene_registro === 'SI' ? 'text-emerald-600 font-bold' : 'text-slate-300'">{{ r.tiene_registro }}</span>
              </td>
              <td class="p-2 text-center" :title="r.archivo_foto || 'Sin archivo EF'">
                <span :class="r.tiene_foto === 'SI' ? 'text-emerald-600 font-bold' : 'text-slate-300'">{{ r.tiene_foto }}</span>
              </td>
              <td class="p-2 text-center" :title="r.archivo_encuestas_pdf || 'Sin archivo ES'">
                <span :class="r.tiene_encuestas_pdf === 'SI' ? 'text-emerald-600 font-bold' : 'text-slate-300'">{{ r.tiene_encuestas_pdf }}</span>
              </td>
              <td class="p-2 text-center font-bold text-purple-700 dark:text-purple-300">
                {{ r.total_encuestas_sistema }}
              </td>
            </tr>
          </tbody>
        </table>

        <!-- ── TABLA 2: ENCUESTAS DE SATISFACCIÓN ────────────────────────── -->
        <table v-else-if="tipoSeleccionado === 'encuestas'" class="w-full text-xs text-left border-collapse min-w-[1100px]">
          <thead>
            <tr class="text-[10px] uppercase font-black tracking-wider text-white">
              <th colspan="4" class="p-2.5 text-center bg-[#6B2D8B] border-r border-purple-800/60">
                Acción Educativa Vinculada
              </th>
              <th colspan="5" class="p-2.5 text-center bg-blue-600 border-r border-blue-700/60">
                Datos de la Encuesta y Asistente
              </th>
              <th colspan="8" class="p-2.5 text-center bg-emerald-600">
                Calificación de Preguntas (1 a 5) y Nivel de Satisfacción
              </th>
            </tr>
            <tr class="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold border-b border-slate-200 dark:border-white/10">
              <th
                v-for="col in COLS_ENCUESTAS"
                :key="col.key"
                :class="[col.cls, 'cursor-pointer select-none hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors']"
                @click="toggleSort(col.key)"
              >
                <span class="inline-flex items-center gap-1" :class="col.center ? 'justify-center' : ''">
                  {{ col.label }}
                  <ArrowUp v-if="sortField === col.key && sortDir === 'asc'" class="w-3 h-3 text-[#6B2D8B] dark:text-purple-300 shrink-0" />
                  <ArrowDown v-else-if="sortField === col.key && sortDir === 'desc'" class="w-3 h-3 text-[#6B2D8B] dark:text-purple-300 shrink-0" />
                  <ArrowUpDown v-else class="w-3 h-3 text-slate-400 opacity-65 shrink-0" />
                </span>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-white/5">
            <tr
              v-for="r in registrosPaginados"
              :key="r.id_encuestas"
              class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
            >
              <td class="p-2.5 pl-3 font-mono font-bold text-[#6B2D8B] dark:text-purple-300 whitespace-nowrap">{{ r.folio_accion_educativa }}</td>
              <td class="p-2.5 font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">{{ formatDistrito(r.id_distrito) }}</td>
              <td class="p-2.5 font-medium text-slate-800 dark:text-slate-200">{{ r.nombre_accion }}</td>
              <td class="p-2.5 text-slate-500 font-mono whitespace-nowrap">{{ r.fecha_accion }}</td>
              <td class="p-2.5 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">{{ r.folio_encuesta }}</td>
              <td class="p-2 text-center font-mono text-slate-500 dark:text-slate-400">{{ String(r.consecutivo_encuesta || 1).padStart(3, '0') }}</td>
              <td class="p-2 text-center font-bold bg-slate-50/70 dark:bg-slate-800/40 text-slate-800 dark:text-slate-200 border-x border-slate-200/60 dark:border-white/5">{{ r.edad }}</td>
              <td class="p-2.5 text-center font-bold" :class="getGeneroClass(r.genero)">{{ r.genero }}</td>
              <td class="p-2.5 text-slate-500 font-mono">{{ r.fecha_registro }}</td>
              <td class="p-2 text-center font-medium text-slate-700 dark:text-slate-300">{{ r.p3 }}</td>
              <td class="p-2 text-center font-medium text-slate-700 dark:text-slate-300">{{ r.p4 }}</td>
              <td class="p-2 text-center font-medium text-slate-700 dark:text-slate-300">{{ r.p5 }}</td>
              <td class="p-2 text-center font-medium text-slate-700 dark:text-slate-300">{{ r.p6 }}</td>
              <td class="p-2 text-center font-medium text-slate-700 dark:text-slate-300">{{ r.p7 }}</td>
              <td class="p-2 text-center font-medium text-slate-700 dark:text-slate-300">{{ r.p8 }}</td>
              <td class="p-2.5 text-center font-black bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                {{ r.promedio_satisfaccion }}
              </td>
              <td class="p-2.5 text-center">
                <span
                  class="px-2 py-0.5 rounded text-[10px] font-bold"
                  :class="r.nivel_satisfaccion === 'Excelente' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'"
                >
                  {{ r.nivel_satisfaccion }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>

        <!-- ── TABLA 3: HISTÓRICO DE TALLERES (FORMATO OFICIAL) ────────── -->
        <table v-else-if="tipoSeleccionado === 'historico'" class="w-full text-xs text-left border-collapse min-w-[1200px]">
          <thead>
            <tr class="bg-slate-700 text-white text-[11px] font-bold border-b border-slate-600">
              <th
                v-for="(col, idx) in COLS_HISTORICO"
                :key="`${col.key}-${idx}`"
                :class="[col.cls, 'cursor-pointer select-none hover:bg-slate-600/80 transition-colors']"
                @click="toggleSort(col.key)"
              >
                <span class="inline-flex items-center gap-1" :class="col.center ? 'justify-center' : ''">
                  {{ col.label }}
                  <ArrowUp v-if="sortField === col.key && sortDir === 'asc'" class="w-3 h-3 text-emerald-300 shrink-0" />
                  <ArrowDown v-else-if="sortField === col.key && sortDir === 'desc'" class="w-3 h-3 text-emerald-300 shrink-0" />
                  <ArrowUpDown v-else class="w-3 h-3 text-slate-300 opacity-65 shrink-0" />
                </span>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 dark:divide-white/10 font-sans">
            <!-- 2 filas por actividad (Mujeres M y Hombres H) -->
            <template v-for="r in registrosPaginados" :key="r.idcurso">
              <!-- Fila Mujeres M -->
              <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors bg-white dark:bg-iecm-dark-header">
                <td rowspan="2" class="p-2 pl-3 text-center font-mono font-bold text-slate-400 border-r border-slate-200 dark:border-white/10 align-middle">
                  {{ r.num }}
                </td>
                <td rowspan="2" class="p-2 text-center font-bold text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-white/10 align-middle">
                  {{ r.id_distrito }}
                </td>
                <td rowspan="2" class="p-2 text-center font-mono font-bold text-[#6B2D8B] dark:text-purple-300 border-r border-slate-200 dark:border-white/10 align-middle">
                  {{ r.idcurso }}
                </td>
                <td rowspan="2" class="p-2 font-semibold text-slate-800 dark:text-slate-100 border-r border-slate-200 dark:border-white/10 align-middle">
                  {{ r.curso }}
                </td>
                <td rowspan="2" class="p-2 text-center font-bold text-slate-600 border-r border-slate-200 dark:border-white/10 align-middle">
                  {{ r.presencial }}
                </td>
                <td rowspan="2" class="p-2 text-center font-bold text-slate-600 border-r border-slate-200 dark:border-white/10 align-middle">
                  {{ r.virtual }}
                </td>
                <td rowspan="2" class="p-2 text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-white/10 align-middle">
                  {{ r.institucion }}
                </td>
                <!-- Género M -->
                <td class="p-2 text-center font-bold text-pink-600 bg-pink-50/60 dark:bg-pink-950/30 border-r border-slate-200 dark:border-white/10">
                  M
                </td>
                <!-- 8 Rangos M -->
                <td class="p-2 text-center text-pink-600">{{ r.m1 }}</td>
                <td class="p-2 text-center text-pink-600">{{ r.m2 }}</td>
                <td class="p-2 text-center text-pink-600">{{ r.m3 }}</td>
                <td class="p-2 text-center text-pink-600">{{ r.m4 }}</td>
                <td class="p-2 text-center text-pink-600">{{ r.m5 }}</td>
                <td class="p-2 text-center text-pink-600">{{ r.m6 }}</td>
                <td class="p-2 text-center text-pink-600">{{ r.m7 }}</td>
                <td class="p-2 text-center text-pink-600">{{ r.m8 }}</td>
                <td class="p-2 text-center font-black bg-pink-100/70 dark:bg-pink-950/60 text-pink-800 dark:text-pink-200 border-r border-slate-200 dark:border-white/10">
                  {{ r.total_m }}
                </td>
                <td rowspan="2" class="p-2 text-center font-mono font-medium border-r border-slate-200 dark:border-white/10 align-middle">
                  {{ r.duracion_formato }}
                </td>
                <td rowspan="2" class="p-2 text-center font-mono border-r border-slate-200 dark:border-white/10 align-middle">
                  {{ r.fecha }}
                </td>
                <td rowspan="2" class="p-2 text-slate-500 text-[11px] border-r border-slate-200 dark:border-white/10 align-middle">
                  {{ r.comentarios }}
                </td>
                <td rowspan="2" class="p-2 text-center font-bold align-middle" :class="r.convenio === 'SI' ? 'text-emerald-600' : 'text-slate-400'">
                  {{ r.convenio }}
                </td>
              </tr>
              <!-- Fila Hombres H -->
              <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors bg-white dark:bg-iecm-dark-header border-b-2 border-slate-200 dark:border-white/10">
                <!-- Género H -->
                <td class="p-2 text-center font-bold text-blue-600 bg-blue-50/60 dark:bg-blue-950/30 border-r border-slate-200 dark:border-white/10">
                  H
                </td>
                <!-- 8 Rangos H -->
                <td class="p-2 text-center text-blue-600">{{ r.h1 }}</td>
                <td class="p-2 text-center text-blue-600">{{ r.h2 }}</td>
                <td class="p-2 text-center text-blue-600">{{ r.h3 }}</td>
                <td class="p-2 text-center text-blue-600">{{ r.h4 }}</td>
                <td class="p-2 text-center text-blue-600">{{ r.h5 }}</td>
                <td class="p-2 text-center text-blue-600">{{ r.h6 }}</td>
                <td class="p-2 text-center text-blue-600">{{ r.h7 }}</td>
                <td class="p-2 text-center text-blue-600">{{ r.h8 }}</td>
                <td class="p-2 text-center font-black bg-blue-100/70 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 border-r border-slate-200 dark:border-white/10">
                  {{ r.total_h }}
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <!-- Footer Paginación -->
      <div v-if="reporteData && registrosTotales.length > 0" class="p-4 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/30">
        <span class="text-xs text-slate-500 font-medium">
          Mostrando {{ registrosPaginados.length }} de {{ registrosTotales.length }} registros totales
        </span>

        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="paginaActual <= 1"
            @click="paginaActual--"
            class="px-2.5 py-1 text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 disabled:opacity-40 transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
          >
            <ChevronLeft class="w-3.5 h-3.5" /> Anterior
          </button>
          <span class="text-xs font-bold text-slate-700 dark:text-slate-200 px-2 font-mono">
            Pág. {{ paginaActual }} de {{ totalPaginas }}
          </span>
          <button
            type="button"
            :disabled="paginaActual >= totalPaginas"
            @click="paginaActual++"
            class="px-2.5 py-1 text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 disabled:opacity-40 transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
          >
            Siguiente <ChevronRight class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </AppCard>
    </div>

    <!-- Pestaña 2: Formatos Oficiales Normativos -->
    <div v-else-if="moduloTab === 'formatos'" class="space-y-6">
      <FormatosView :modo-reporte="true" />
    </div>
  </div>
</template>
