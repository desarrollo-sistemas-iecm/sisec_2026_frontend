import { ref, computed } from 'vue'
import { useAuthStore } from '../stores/authStore'
import api from '../services/api'
import Swal from 'sweetalert2'

export function useDateRestrictions() {
  const authStore = useAuthStore()
  const loading = ref(false)
  const configs = ref([])

  // Obtener fecha actual en formato local (evita desfase UTC después de las 18:00 CDMX)
  const getLocalToday = () => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1 // 1 a 12
  const currentYearMonth = `${currentYear}-${String(currentMonth).padStart(2, '0')}` // ej: "2026-12"
  const firstDayCurrentMonth = `${currentYearMonth}-01` // ej: "2026-12-01"

  const nombresMeses = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ]
  const currentMonthName = nombresMeses[currentMonth - 1]

  const loadRestrictions = async () => {
    loading.value = true
    try {
      const { data } = await api.get('/admin/restricciones')
      if (data.success && data.data) {
        configs.value = data.data
      }
    } catch (e) {
      console.error('Error cargando restricciones de fechas:', e)
    } finally {
      loading.value = false
    }
  }

  /**
   * Determina si una fecha pertenece a un mes anterior al mes vigente.
   * @param {string} dateStr 'YYYY-MM-DD'
   */
  const getYearMonth = (dateStr) => {
    if (!dateStr) return ''
    const s = String(dateStr).trim()
    if (s.includes('/')) {
      const parts = s.split('/')
      if (parts.length === 3) {
        const y = parts[2].length === 4 ? parts[2] : parts[0]
        const m = parts[1].padStart(2, '0')
        return `${y}-${m}`
      }
    }
    return s.slice(0, 7)
  }

  /**
   * Determina si una fecha pertenece a un mes anterior al mes vigente.
   * @param {string} dateStr 'YYYY-MM-DD'
   */
  const isPastMonth = (dateStr) => {
    const ym = getYearMonth(dateStr)
    if (!ym) return false
    return ym < currentYearMonth
  }

  /**
   * Determina si una fecha pertenece al mes vigente.
   * @param {string} dateStr 'YYYY-MM-DD'
   */
  const isCurrentMonth = (dateStr) => {
    const ym = getYearMonth(dateStr)
    if (!ym) return false
    return ym === currentYearMonth
  }

  const isConfigVigente = (c, todayStr = getLocalToday()) => {
    if (!c || !c.habilitado) return false
    if (!c.fecha_limite) return true
    return todayStr <= String(c.fecha_limite).slice(0, 10)
  }

  /**
   * Devuelve TODAS las excepciones vigentes para un módulo ('captura' | 'programacion')
   * que apliquen al distrito actual (o rowSede) y/o a nivel global (idsede = 0).
   */
  const getActiveExceptionsForModule = (modulo = 'captura', rowSede = null) => {
    if (!configs.value.length) return []
    const userSede = rowSede !== null && rowSede !== undefined
      ? Number(rowSede)
      : Number(authStore.user?.idsede ?? authStore.user?.id_distrito ?? 0)
    const today = getLocalToday()

    return configs.value.filter(c => {
      const modMatch = c.modulo === modulo || c.modulo === 'ambos' || c.modulo === 'captura,programacion'
      if (!modMatch || !isConfigVigente(c, today)) return false
      const cSede = Number(c.idsede ?? 0)
      return cSede === 0 || (userSede > 0 && cSede === userSede)
    })
  }

  /**
   * Encuentra si existe una excepción activa (específica de distrito o global) que cubra dateStr.
   * @param {string} dateStr 'YYYY-MM-DD'
   * @param {string} modulo 'captura' | 'programacion'
   * @param {number|null} rowSede
   */
  const getCoveringException = (dateStr, modulo = 'captura', rowSede = null) => {
    if (!dateStr || !configs.value.length) return null
    const cleanDate = String(dateStr).trim().split('T')[0]
    const userSede = rowSede !== null && rowSede !== undefined
      ? Number(rowSede)
      : Number(authStore.user?.idsede ?? authStore.user?.id_distrito ?? 0)
    const list = getActiveExceptionsForModule(modulo, userSede)

    // 1. Prioridad: Excepción específica del distrito
    if (userSede > 0) {
      const distMatch = list.find(c => Number(c.idsede) === userSede && cleanDate >= c.fecha_inicio && cleanDate <= c.fecha_fin)
      if (distMatch) return distMatch
    }

    // 2. Cobertura global (idsede = 0)
    const globalMatch = list.find(c => Number(c.idsede) === 0 && cleanDate >= c.fecha_inicio && cleanDate <= c.fecha_fin)
    if (globalMatch) return globalMatch

    return null
  }

  /**
   * Calcula la fecha mínima permitida para el selector <input type="date"> en un módulo.
   * - Sin excepciones activas del módulo: primer día del mes vigente (ej. "2026-12-01").
   * - Con excepciones activas del módulo (ej. Octubre): fecha_inicio más temprana habilitada (ej. "2026-10-01").
   */
  const getMinDateForModule = (modulo = 'programacion', rowSede = null) => {
    let minDate = firstDayCurrentMonth
    const activeList = getActiveExceptionsForModule(modulo, rowSede)
    for (const ex of activeList) {
      if (ex.fecha_inicio && ex.fecha_inicio < minDate) {
        minDate = ex.fecha_inicio
      }
    }
    return minDate
  }

  /**
   * Comprueba si el sistema global está deshabilitado explícitamente
   */
  const isGlobalDisabled = computed(() => {
    return configs.value.some(c => Number(c.idsede) === 0 && !c.habilitado)
  })

  /**
   * Comprueba si el distrito tiene una excepción activa
   */
  const activeDistrictException = computed(() => {
    const userSede = Number(authStore.user?.idsede ?? authStore.user?.id_distrito ?? 0)
    if (!userSede) return null
    const today = getLocalToday()
    return configs.value.find(c => Number(c.idsede) === userSede && isConfigVigente(c, today)) || null
  })

  /**
   * Excepción activa aplicable para Captura (distrital o global)
   */
  const activeCapturaException = computed(() => {
    const list = getActiveExceptionsForModule('captura')
    return list[0] || null
  })

  /**
   * Excepción activa aplicable para Programación (distrital o global)
   */
  const activeProgramacionException = computed(() => {
    const list = getActiveExceptionsForModule('programacion')
    return list[0] || null
  })

  /**
   * Excepción activa aplicable (distrital o global, compatibilidad)
   */
  const activeException = computed(() => {
    return activeCapturaException.value || activeProgramacionException.value || null
  })

  /**
   * Comprueba si una fecha está permitida para capturar/editar/programar.
   * @param {string} dateStr 'YYYY-MM-DD'
   * @param {string} modulo 'captura' | 'programacion'
   * @param {number|null} rowSede
   */
  const isDateEnabled = (dateStr, modulo = 'captura', rowSede = null) => {
    // Si hay una excepción activa que cubre la fecha: SIEMPRE HABILITADO
    const exception = getCoveringException(dateStr, modulo, rowSede)
    if (exception) return true

    // Si el sistema global está apagado y no hay excepción: BLOQUEADO
    if (isGlobalDisabled.value) return false

    // Si es del mes vigente: HABILITADO
    if (isCurrentMonth(dateStr)) return true

    // Si es de un mes pasado y no tiene excepción: BLOQUEADO (aplica a todos los usuarios, requiere habilitación)
    if (isPastMonth(dateStr)) return false

    // Fechas futuras: permitidas en programación si el sistema no está cerrado
    return modulo === 'programacion'
  }

  /**
   * Muestra la alerta de advertencia y permite solicitar excepción
   */
  const alertPastMonthBlocked = async (row, modulo = 'captura') => {
    const fecha = row?.fecha || row
    let mesNombre = ''
    if (fecha) {
      const parts = fecha.split('-')
      if (parts.length >= 2) {
        const m = parseInt(parts[1], 10)
        mesNombre = nombresMeses[m - 1] || ''
      }
    }

    const { isConfirmed } = await Swal.fire({
      icon: 'warning',
      title: 'Periodo de Mes Pasado Concluido',
      html: `
        <div class="text-left text-sm space-y-2">
          <p>Esta actividad corresponde a <strong class="text-iecm-morado">${mesNombre || 'un mes anterior'} (${fecha})</strong>, cuyo periodo regular de captura y edición ya ha concluido.</p>
          <p class="text-slate-500">Actualmente sólo se encuentran habilitados los registros del <strong>mes vigente (${currentMonthName} ${currentYear})</strong>.</p>
          <div class="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-600 dark:text-amber-400 text-xs">
            Si requieres registrar o editar información de este mes anterior, debes solicitar una habilitación de fechas al <strong>Super Administrador</strong>.
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Solicitar Habilitación al Super Admin',
      cancelButtonText: 'Cerrar',
      confirmButtonColor: '#6B2D8B',
      cancelButtonColor: '#64748b'
    })

    if (isConfirmed) {
      try {
        const { data } = await api.post('/admin/restricciones/solicitar', {
          fecha_solicitada: fecha,
          modulo
        })
        if (data.success) {
          Swal.fire({
            icon: 'success',
            title: 'Solicitud Enviada',
            text: 'Tu solicitud de habilitación ha sido notificada al Super Administrador.',
            confirmButtonColor: '#6B2D8B'
          })
        }
      } catch (err) {
        Swal.fire('Error', 'No se pudo enviar la solicitud. Intenta de nuevo más tarde.', 'error')
      }
    }
  }

  return {
    configs,
    loading,
    loadRestrictions,
    isDateEnabled,
    isPastMonth,
    isCurrentMonth,
    isGlobalDisabled,
    activeDistrictException,
    activeException,
    activeCapturaException,
    activeProgramacionException,
    getActiveExceptionsForModule,
    getCoveringException,
    getMinDateForModule,
    firstDayCurrentMonth,
    currentYear,
    currentMonth,
    currentMonthName,
    alertPastMonthBlocked
  }
}
