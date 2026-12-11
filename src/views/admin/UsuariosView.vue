<script setup>
import { ref, onMounted, onUnmounted, computed, reactive, nextTick, watch } from 'vue'
import { Users, UserPlus, Edit, Trash2, Shield, Search, Zap, Power } from '@lucide/vue'
import api from '../../services/api'
import Swal from 'sweetalert2'
import { useAuthStore } from '../../stores/authStore.js'
import { gsap } from 'gsap'
import AppCard from '../../components/ui/AppCard.vue'
import AppInput from '../../components/ui/AppInput.vue'
import AppSelect from '../../components/ui/AppSelect.vue'
import AppButton from '../../components/ui/AppButton.vue'
import AppBadge from '../../components/ui/AppBadge.vue'
import AppTable from '../../components/ui/AppTable.vue'
import AppModal from '../../components/AppModal.vue'
import ModalPermisosUsuario from '../../components/modals/ModalPermisosUsuario.vue'

const authStore = useAuthStore()
const usuarios = ref([])
const loading = ref(true)
const search = ref('')
const saving = ref(false)
const bulkToggling = ref(false)
const showForm = ref(false)
const isEditing = ref(false)

const modalPermisosOpen = ref(false)
const selectedUserForPermisos = ref(null)

const openPermisos = (user) => {
  selectedUserForPermisos.value = user
  modalPermisosOpen.value = true
}

const form = reactive({
  idusuario: null,
  usuario: '',
  password: '',
  confirmPassword: '',
  idpermiso: 1,
  idsede: 1
})

const distritos = Array.from({ length: 33 }, (_, i) => i + 1)
const permisos = [
  { id: 1, nombre: 'Distrital' },
  { id: 2, nombre: 'Central' },
  { id: 3, nombre: 'Superadministrador' }
]

const usuariosDistritales = computed(() => usuarios.value.filter(u => Number(u.idpermiso) === 1))
const distritalesActivos = computed(() => usuariosDistritales.value.filter(u => Boolean(u.estado !== undefined ? u.estado : u.status)).length)
const distritalesInactivos = computed(() => usuariosDistritales.value.length - distritalesActivos.value)

const permisosDisponibles = computed(() => {
  if (authStore.isSuperAdmin) return permisos
  return permisos.filter(p => p.id !== 3)
})

// --- KPIs de Conexión y Animación GSAP ---
const circleConectados = ref(null)
const circleDesconectados = ref(null)

const totalConectados = computed(() => usuarios.value.filter(u => u.conectado).length)
const totalDesconectados = computed(() => usuarios.value.length - totalConectados.value)

const pctConectados = computed(() => {
  if (usuarios.value.length === 0) return 0
  return (totalConectados.value / usuarios.value.length) * 100
})

const pctDesconectados = computed(() => {
  if (usuarios.value.length === 0) return 0
  return (totalDesconectados.value / usuarios.value.length) * 100
})

const animarConexiones = () => {
  nextTick(() => {
    const circ = 2 * Math.PI * 54
    if (circleConectados.value) {
      const offset = circ - (pctConectados.value / 100) * circ
      gsap.fromTo(circleConectados.value,
        { strokeDashoffset: circ },
        { strokeDashoffset: offset, duration: 1.2, ease: 'power3.out' }
      )
    }
    if (circleDesconectados.value) {
      const offset = circ - (pctDesconectados.value / 100) * circ
      gsap.fromTo(circleDesconectados.value,
        { strokeDashoffset: circ },
        { strokeDashoffset: offset, duration: 1.2, ease: 'power3.out' }
      )
    }
  })
}

watch([pctConectados, pctDesconectados], () => {
  animarConexiones()
})

const loadUsuarios = async () => {
  loading.value = true
  try {
    const { data } = await api.get('/admin/usuarios')
    if (data.success && Array.isArray(data.data)) {
      const currentUid = Number(authStore.user?.idUsuario || authStore.user?.id_usuario || 0)
      const currentUname = String(authStore.user?.usuario || authStore.user?.nombre || '').toLowerCase().trim()

      usuarios.value = data.data.map(u => {
        const uid = Number(u.idusuario || u.id_usuario || 0)
        const uname = String(u.usuario || '').toLowerCase().trim()
        const isMe = (currentUid && uid === currentUid) || (currentUname && uname === currentUname)
        return {
          ...u,
          conectado: Boolean(u.conectado || isMe)
        }
      })
      animarConexiones()
    }
  } catch (error) {
    console.error('Error fetching usuarios:', error)
  } finally {
    loading.value = false
  }
}

const filterConexion = ref('')
const filterPermiso = ref('')
const filterSede = ref('')

const hasActiveFilters = computed(() => {
  return search.value.trim() !== '' || filterConexion.value !== '' || filterPermiso.value !== '' || filterSede.value !== ''
})

const clearFilters = () => {
  search.value = ''
  filterConexion.value = ''
  filterPermiso.value = ''
  filterSede.value = ''
}

const filteredUsuarios = computed(() => {
  let list = [...usuarios.value]

  // Filtro por texto
  if (search.value.trim()) {
    const term = search.value.trim().toLowerCase()
    list = list.filter(u => {
      const nameMatch = u.usuario?.toLowerCase().includes(term)
      const idMatch = String(u.idusuario).includes(term)
      const isCentralUser = Number(u.idsede) === 0 || Number(u.idpermiso) >= 2 || u.usuario === 'admin'
      const sedeMatch = isCentralUser 
        ? ('central'.includes(term) || 'sede central'.includes(term) || 'admin'.includes(term))
        : `distrito ${u.idsede}`.includes(term)
      const rolMatch = getPermisoName(u.idpermiso).toLowerCase().includes(term)
      return nameMatch || idMatch || sedeMatch || rolMatch
    })
  }

  // Filtro por Estado de Conexión
  if (filterConexion.value === 'conectado') {
    list = list.filter(u => u.conectado)
  } else if (filterConexion.value === 'desconectado') {
    list = list.filter(u => !u.conectado)
  }

  // Filtro por Nivel de Permiso / Rol
  if (filterPermiso.value !== '') {
    list = list.filter(u => Number(u.idpermiso) === Number(filterPermiso.value))
  }

  // Filtro por Distrito / Sede
  if (filterSede.value !== '') {
    list = list.filter(u => Number(u.idsede) === Number(filterSede.value))
  }

  // Ordenamiento por jerarquía de los conectados:
  // 1. Conectados primero (true > false)
  // 2. Jerarquía de rol (Super Admin [3] > Admin [2] > Operador [1])
  // 3. Sede ascendente (0 = Sede Central, 1... 33)
  // 4. Nombre de usuario alfabético
  list.sort((a, b) => {
    // 1) Conectados primero
    const connA = a.conectado ? 1 : 0
    const connB = b.conectado ? 1 : 0
    if (connB !== connA) {
      return connB - connA
    }

    // 2) Jerarquía de rol descendente (3 > 2 > 1)
    const permA = Number(a.idpermiso) || 0
    const permB = Number(b.idpermiso) || 0
    if (permB !== permA) {
      return permB - permA
    }

    // 3) Sede ascendente
    const sedeA = Number(a.idsede) || 0
    const sedeB = Number(b.idsede) || 0
    if (sedeA !== sedeB) {
      return sedeA - sedeB
    }

    // 4) Nombre alfabético
    return String(a.usuario || '').localeCompare(String(b.usuario || ''))
  })

  return list
})

const getPermisoName = (id) => permisos.find(p => p.id === id)?.nombre || 'Desconocido'
const getPermisoColor = (id) => {
  if (id === 3) return 'danger'
  if (id === 2) return 'warning'
  return 'info'
}

const resetForm = () => {
  form.idusuario = null
  form.usuario = ''
  form.password = ''
  form.confirmPassword = ''
  form.idpermiso = 1
  form.idsede = 1
  isEditing.value = false
  showForm.value = false
}

const editUser = (user) => {
  if (user.idpermiso === 3 && !authStore.isSuperAdmin) {
    Swal.fire('Acceso Restringido', 'Solo un Super Administrador puede editar cuentas de Super Administrador.', 'warning')
    return
  }
  form.idusuario = user.idusuario
  form.usuario = user.usuario
  form.password = ''
  form.confirmPassword = ''
  form.idpermiso = user.idpermiso
  form.idsede = user.idsede
  isEditing.value = true
  showForm.value = true
}

const toggleAccountStatus = async (user) => {
  const currentStatus = Boolean(user.estado !== undefined ? user.estado : user.status)
  const newStatus = !currentStatus

  const result = await Swal.fire({
    title: newStatus ? `¿Activar cuenta de ${user.usuario}?` : `¿Desactivar cuenta de ${user.usuario}?`,
    text: newStatus 
      ? `Se habilitará el acceso al sistema para este usuario distrital.`
      : `El usuario ya no podrá iniciar sesión en el sistema hasta que sea reactivado por la Administración. Sus datos registrados se conservan intactos.`,
    icon: newStatus ? 'question' : 'warning',
    showCancelButton: true,
    confirmButtonColor: newStatus ? '#10b981' : '#ef4444',
    cancelButtonColor: '#64748b',
    confirmButtonText: newStatus ? 'Sí, activar cuenta' : 'Sí, desactivar cuenta',
    cancelButtonText: 'Cancelar'
  })

  if (result.isConfirmed) {
    try {
      await api.put(`/admin/usuarios/${user.idusuario}`, { status: newStatus ? 1 : 0 })
      Swal.fire({
        icon: 'success',
        title: newStatus ? 'Cuenta Activada' : 'Cuenta Desactivada',
        text: `La cuenta de ${user.usuario} ha sido ${newStatus ? 'activada' : 'desactivada'} exitosamente.`,
        timer: 1800,
        showConfirmButton: false
      })
      await loadUsuarios()
    } catch (error) {
      Swal.fire('Error', error.response?.data?.message || 'No se pudo cambiar el estado de la cuenta.', 'error')
    }
  }
}

const deleteUser = async (id) => {
  if (!authStore.isSuperAdmin) {
    Swal.fire('Acceso denegado', 'No cuentas con permisos para eliminar usuarios.', 'warning')
    return
  }
  const result = await Swal.fire({
    title: '¿Eliminar usuario?',
    text: "Esta acción no se puede deshacer.",
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#ef4444',
    cancelButtonColor: '#64748b',
    confirmButtonText: 'Sí, eliminar',
    cancelButtonText: 'Cancelar'
  })

  if (result.isConfirmed) {
    try {
      await api.delete(`/admin/usuarios/${id}`)
      await loadUsuarios()
      Swal.fire('Eliminado', 'El usuario ha sido eliminado.', 'success')
    } catch (error) {
      Swal.fire('Error', 'No se pudo eliminar el usuario.', 'error')
    }
  }
}

const forceDisconnect = async (user) => {
  if (!authStore.isSuperAdmin) {
    Swal.fire('Acceso denegado', 'Únicamente el Super Administrador puede desconectar usuarios.', 'warning')
    return
  }

  const result = await Swal.fire({
    title: `¿Desconectar a ${user.usuario}?`,
    text: "Se cerrará su sesión de inmediato en todos sus dispositivos en tiempo real.",
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#ef4444',
    cancelButtonColor: '#64748b',
    confirmButtonText: 'Sí, desconectar',
    cancelButtonText: 'Cancelar'
  })

  if (result.isConfirmed) {
    try {
      await api.put(`/admin/usuarios/${user.idusuario}/desconectar`)
      Swal.fire('Desconectado', 'El usuario ha sido desconectado.', 'success')
      await loadUsuarios()
    } catch (error) {
      Swal.fire('Error', 'No se pudo desconectar al usuario.', 'error')
    }
  }
}

const toggleAllDistritos = async (activar) => {
  const nuevoStatus = activar ? 1 : 0
  const result = await Swal.fire({
    title: activar ? 'Activar todas las cuentas distritales' : 'Desactivar todas las cuentas distritales',
    text: activar
      ? `Se habilitará el acceso al sistema para las ${usuariosDistritales.value.length} cuentas distritales.`
      : `Se deshabilitará el acceso y se cerrará la sesión de las ${usuariosDistritales.value.length} cuentas distritales hasta que vuelvan a activarse.`,
    icon: activar ? 'question' : 'warning',
    showCancelButton: true,
    confirmButtonColor: activar ? '#10b981' : '#ef4444',
    cancelButtonColor: '#64748b',
    confirmButtonText: activar ? 'Sí, activar todos' : 'Sí, desactivar todos',
    cancelButtonText: 'Cancelar'
  })

  if (!result.isConfirmed) return

  bulkToggling.value = true
  try {
    const { data } = await api.put('/admin/usuarios/distritos/status', { status: nuevoStatus })
    await loadUsuarios()
    Swal.fire({
      icon: 'success',
      title: activar ? 'Distritos Activados' : 'Distritos Desactivados',
      text: data?.message || (activar ? 'Todas las cuentas distritales fueron activadas.' : 'Todas las cuentas distritales fueron desactivadas.'),
      timer: 2200,
      showConfirmButton: false
    })
  } catch (error) {
    Swal.fire('Error', error.response?.data?.message || 'No se pudo actualizar el estado masivo de las cuentas distritales.', 'error')
  } finally {
    bulkToggling.value = false
  }
}

const onSubmit = async () => {
  if (!isEditing.value && !authStore.isSuperAdmin) {
    Swal.fire('Acceso denegado', 'No cuentas con permisos para crear nuevos usuarios.', 'warning')
    return
  }

  // Validación de confirmación de contraseña si se ingresa contraseña
  if (form.password) {
    if (form.password !== form.confirmPassword) {
      Swal.fire('Contraseñas no coinciden', 'La nueva contraseña y su confirmación deben ser exactamente iguales.', 'warning')
      return
    }
    if (form.password.length < 6) {
      Swal.fire('Contraseña muy corta', 'La contraseña debe contener al menos 6 caracteres.', 'warning')
      return
    }
  }

  saving.value = true
  try {
    if (isEditing.value) {
      const payload = {}
      if (authStore.isSuperAdmin) {
        payload.idsede = form.idsede
        payload.idpermiso = form.idpermiso
      }
      if (form.password) {
        payload.password = form.password
      }
      
      await api.put(`/admin/usuarios/${form.idusuario}`, payload)
      Swal.fire('Actualizado', 'Usuario actualizado correctamente', 'success')
    } else {
      if (!form.password || !form.usuario) {
        Swal.fire('Error', 'Usuario y contraseña son requeridos', 'error')
        return
      }
      await api.post('/admin/usuarios', form)
      Swal.fire('Creado', 'Usuario creado correctamente', 'success')
    }
    resetForm()
    await loadUsuarios()
  } catch (error) {
    if (error.response?.data?.message) {
      Swal.fire('Error', error.response.data.message, 'error')
    } else {
      Swal.fire('Error', 'No se pudo guardar el usuario.', 'error')
    }
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  loadUsuarios()

  // Escuchar actualizaciones de presencia del WebSocket
  authStore.socket?.on('usuarios:estado', (data) => {
    const ids = Array.isArray(data) ? data.map(Number) : (Array.isArray(data?.ids) ? data.ids.map(Number) : [])
    const usernames = Array.isArray(data?.usernames) ? data.usernames.map(x => String(x).toLowerCase().trim()) : []
    const currentUid = Number(authStore.user?.idUsuario || authStore.user?.id_usuario || 0)
    const currentUname = String(authStore.user?.usuario || authStore.user?.nombre || '').toLowerCase().trim()

    usuarios.value = usuarios.value.map(u => {
      const uid = Number(u.idusuario || u.id_usuario || 0)
      const uname = String(u.usuario || '').toLowerCase().trim()
      const isMe = (currentUid && uid === currentUid) || (currentUname && uname === currentUname)
      const isOnline = isMe || ids.includes(uid) || usernames.includes(uname)
      return {
        ...u,
        conectado: Boolean(isOnline)
      }
    })
    animarConexiones()
  })
})

onUnmounted(() => {
  authStore.socket?.off('usuarios:estado')
})
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5 sm:mb-8">
      <div class="flex items-center gap-3 sm:gap-4">
        <div class="p-2.5 sm:p-3 bg-iecm-morado-100 dark:bg-iecm-morado-950/30 text-iecm-morado-700 dark:text-iecm-morado-300 rounded-xl shrink-0">
          <Users class="w-5 h-5 sm:w-6 sm:h-6" />
        </div>
        <div>
          <h1 class="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Gestión de Usuarios</h1>
          <p class="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-0.5 sm:mt-1">Administra los accesos y permisos del sistema.</p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <template v-if="(authStore.isAdmin || authStore.isSuperAdmin) && usuariosDistritales.length > 0">
          <button
            v-if="distritalesActivos > 0"
            type="button"
            :disabled="bulkToggling"
            @click="toggleAllDistritos(false)"
            class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800 transition-all cursor-pointer disabled:opacity-50"
          >
            <Power class="w-4 h-4" />
            <span>Desactivar todos los distritos</span>
          </button>
          <button
            v-if="distritalesInactivos > 0"
            type="button"
            :disabled="bulkToggling"
            @click="toggleAllDistritos(true)"
            class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition-all cursor-pointer disabled:opacity-50"
          >
            <Power class="w-4 h-4" />
            <span>Activar todos los distritos</span>
          </button>
        </template>

        <AppButton v-if="authStore.isSuperAdmin" @click="() => { resetForm(); showForm = true; }" variant="primary">
          <template #icon><UserPlus class="w-4 h-4" /></template>
          Nuevo Usuario
        </AppButton>
      </div>
    </header>

    <!-- Modal Crear / Editar Usuario -->
    <AppModal
      :open="showForm"
      :title="isEditing ? 'Editar Usuario' : 'Nuevo Usuario'"
      max-width="max-w-2xl"
      @close="resetForm"
    >
      <form @submit.prevent="onSubmit" class="space-y-6">
        <div class="grid md:grid-cols-2 gap-6">
          <AppInput v-model="form.usuario" label="Nombre de Usuario (Login)" :disabled="isEditing" required />
          
          <AppSelect v-model.number="form.idpermiso" label="Nivel de Permiso" required :disabled="!authStore.isSuperAdmin">
            <option v-for="p in permisosDisponibles" :key="p.id" :value="p.id">{{ p.nombre }}</option>
          </AppSelect>
          
          <AppSelect v-model.number="form.idsede" label="Distrito Territorial (Sede)" required :disabled="form.idpermiso === 3 || !authStore.isSuperAdmin">
            <option value="0" v-if="form.idpermiso === 3">Sede Central (0)</option>
            <option v-for="d in distritos" :key="d" :value="d">Distrito {{ d }}</option>
          </AppSelect>

          <AppInput v-model="form.password" type="password" :label="isEditing ? 'Nueva Contraseña (dejar en blanco si no cambia)' : 'Contraseña'" :required="!isEditing" />

          <AppInput 
            v-if="form.password || !isEditing"
            v-model="form.confirmPassword" 
            type="password" 
            label="Confirmar Contraseña" 
            :required="Boolean(form.password || !isEditing)" 
          />
        </div>
        <div class="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-4 border-t border-slate-100 dark:border-white/5">
          <AppButton type="button" variant="outline" @click="resetForm">Cancelar</AppButton>
          <AppButton type="submit" variant="primary" :loading="saving">Guardar Usuario</AppButton>
        </div>
      </form>
    </AppModal>

    <!-- Resumen de Conexiones (Radiales) -->
    <AppCard class="mb-6">
      <template #header>
        <h3 class="text-slate-900 dark:text-white text-sm font-semibold tracking-wide">
          Resumen de Conexiones
        </h3>
      </template>
      <div class="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-16 py-4">
        
        <!-- Radial Conectados -->
        <div class="flex flex-col items-center">
          <div class="relative flex items-center justify-center w-32 h-32">
            <!-- Background track -->
            <svg class="w-full h-full transform -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="54" fill="none" class="stroke-emerald-100 dark:stroke-emerald-950/20" stroke-width="8" />
            </svg>
            <!-- Animated progress -->
            <svg class="absolute inset-0 w-full h-full transform -rotate-90" viewBox="0 0 120 120">
              <defs>
                <linearGradient id="gradConectados" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#34d399" />
                  <stop offset="100%" stop-color="#10b981" />
                </linearGradient>
              </defs>
              <circle
                ref="circleConectados"
                cx="60" cy="60" r="54"
                fill="none"
                stroke="url(#gradConectados)"
                stroke-width="8"
                stroke-linecap="round"
                stroke-dasharray="339.292"
                stroke-dashoffset="339.292"
                style="filter: drop-shadow(0 0 8px rgba(52,211,153,0.35));"
              />
            </svg>
            <!-- Center Text -->
            <div class="absolute flex flex-col items-center justify-center">
              <span class="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tighter">
                {{ Math.round(pctConectados) }}%
              </span>
              <span class="text-[9px] text-slate-400 dark:text-white/40 font-semibold uppercase tracking-wider mt-0.5">
                Conectados
              </span>
            </div>
          </div>
          <!-- Label -->
          <div class="mt-3 flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)] animate-pulse"></span>
            <span class="text-sm font-bold text-slate-700 dark:text-white/80">{{ totalConectados }}</span>
            <span class="text-xs text-slate-400 dark:text-white/40">En línea</span>
          </div>
        </div>

        <!-- Divider -->
        <div class="hidden sm:block w-px h-24 bg-slate-200 dark:bg-white/10"></div>

        <!-- Radial Desconectados -->
        <div class="flex flex-col items-center">
          <div class="relative flex items-center justify-center w-32 h-32">
            <!-- Background track -->
            <svg class="w-full h-full transform -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="54" fill="none" class="stroke-slate-200 dark:stroke-white/5" stroke-width="8" />
            </svg>
            <!-- Animated progress -->
            <svg class="absolute inset-0 w-full h-full transform -rotate-90" viewBox="0 0 120 120">
              <defs>
                <linearGradient id="gradDesconectados" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#94a3b8" />
                  <stop offset="100%" stop-color="#475569" />
                </linearGradient>
              </defs>
              <circle
                ref="circleDesconectados"
                cx="60" cy="60" r="54"
                fill="none"
                stroke="url(#gradDesconectados)"
                stroke-width="8"
                stroke-linecap="round"
                stroke-dasharray="339.292"
                stroke-dashoffset="339.292"
                style="filter: drop-shadow(0 0 8px rgba(148,163,184,0.35));"
              />
            </svg>
            <!-- Center Text -->
            <div class="absolute flex flex-col items-center justify-center">
              <span class="text-xl font-extrabold text-slate-650 dark:text-slate-400 tracking-tighter">
                {{ Math.round(pctDesconectados) }}%
              </span>
              <span class="text-[9px] text-slate-400 dark:text-white/40 font-semibold uppercase tracking-wider mt-0.5">
                Desconectados
              </span>
            </div>
          </div>
          <!-- Label -->
          <div class="mt-3 flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-slate-400 shadow-[0_0_6px_rgba(148,163,184,0.5)]"></span>
            <span class="text-sm font-bold text-slate-700 dark:text-white/80">{{ totalDesconectados }}</span>
            <span class="text-xs text-slate-400 dark:text-white/40">Desconectados</span>
          </div>
        </div>
      </div>
      <div class="text-center text-xs text-slate-400 dark:text-slate-500 pb-3">
        Total Usuarios: {{ usuarios.length }} | Conectados: {{ totalConectados }} | Desconectados: {{ totalDesconectados }}
      </div>
    </AppCard>

    <AppCard>
      <template #header>
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-[#5B3166]/40 dark:border-white/10">
            <div class="flex items-center gap-2">
              <Users class="w-5 h-5 text-purple-200 dark:text-iecm-morado-400" />
              <h2 class="text-lg font-semibold text-white">Directorio de Usuarios</h2>
              <span class="text-xs px-2.5 py-0.5 rounded-full bg-white/20 text-white font-medium">
                {{ filteredUsuarios.length }} de {{ usuarios.length }} usuarios
              </span>
            </div>
            <button
              v-if="hasActiveFilters"
              type="button"
              @click="clearFilters"
              class="text-xs font-semibold text-purple-200 hover:text-white underline transition-colors cursor-pointer"
            >
              Limpiar filtros
            </button>
          </div>

          <!-- Filtros de la tabla -->
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <AppInput
              v-model="search"
              placeholder="Buscar por usuario o ID..."
              label="Búsqueda"
            >
              <template #icon><Search class="w-4 h-4" /></template>
            </AppInput>

            <AppSelect v-model="filterConexion" label="Estado de Conexión">
              <option value="">Todos los estados</option>
              <option value="conectado">Conectados (En línea)</option>
              <option value="desconectado">Desconectados</option>
            </AppSelect>

            <AppSelect v-model="filterPermiso" label="Nivel de Permiso (Rol)">
              <option value="">Todos los roles</option>
              <option v-if="authStore.isSuperAdmin" value="3">Superadministrador</option>
              <option value="2">Central</option>
              <option value="1">Distrital</option>
            </AppSelect>

            <AppSelect v-model="filterSede" label="Distrito Territorial">
              <option value="">Todas las sedes</option>
              <option value="0">Sede Central (0)</option>
              <option v-for="d in distritos" :key="d" :value="String(d)">Distrito {{ d }}</option>
            </AppSelect>
          </div>
        </div>
      </template>

      <AppTable :loading="loading" :is-empty="!loading && filteredUsuarios.length === 0" empty-message="No se encontraron usuarios.">
        <template #head>
          <th class="px-6 py-3 text-left">Usuario</th>
          <th class="px-6 py-3 text-left">Sede / Distrito</th>
          <th class="px-6 py-3 text-left">Nivel de Permiso</th>
          <th class="px-6 py-3 text-left">Estado</th>
          <th class="px-6 py-3 text-left">Fecha Registro</th>
          <th class="px-6 py-3 text-right">Acciones</th>
        </template>
        <template #body>
          <tr v-for="row in filteredUsuarios" :key="row.idusuario" class="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
            <td class="px-6 py-4 font-medium text-slate-900 dark:text-white">{{ row.usuario }}</td>
            <td class="px-6 py-4 text-slate-600 dark:text-slate-400">
              <span
                v-if="Number(row.idsede) === 0 || Number(row.idpermiso) >= 2 || row.usuario === 'admin'"
                class="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
              >
                Central
              </span>
              <span v-else class="text-sm font-medium">Distrito {{ row.idsede }}</span>
            </td>
            <td class="px-6 py-4">
              <AppBadge :variant="getPermisoColor(row.idpermiso)">{{ getPermisoName(row.idpermiso) }}</AppBadge>
            </td>
            <td class="px-6 py-4">
              <div class="space-y-1">
                <div>
                  <span 
                    class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border"
                    :class="Boolean(row.estado !== undefined ? row.estado : row.status) ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800'"
                  >
                    {{ Boolean(row.estado !== undefined ? row.estado : row.status) ? 'Cuenta Activa' : 'Cuenta Desactivada' }}
                  </span>
                </div>
                <AppBadge :variant="row.conectado ? 'success' : 'gray'">
                  <span class="inline-block w-1.5 h-1.5 rounded-full mr-1.5" :class="row.conectado ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'"></span>
                  {{ row.conectado ? 'En línea' : 'Desconectado' }}
                </AppBadge>
              </div>
            </td>
            <td class="px-6 py-4 text-slate-500 dark:text-slate-400 text-sm">{{ row.fecha_registro }}</td>
            <td class="px-6 py-4 text-right">
              <div class="flex justify-end gap-2">
                <template v-if="row.idpermiso === 1">
                  <!-- Desactivar / Activar Cuenta Distrital -->
                  <button 
                    v-if="authStore.isAdmin || authStore.isSuperAdmin" 
                    @click="toggleAccountStatus(row)" 
                    :class="Boolean(row.estado !== undefined ? row.estado : row.status) ? 'p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30' : 'p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'" 
                    class="rounded-lg transition-colors cursor-pointer" 
                    :title="Boolean(row.estado !== undefined ? row.estado : row.status) ? 'Desactivar Cuenta' : 'Activar Cuenta'"
                  >
                    <Power class="w-4 h-4" />
                  </button>
                </template>
                <button v-if="authStore.isSuperAdmin && row.conectado && row.idusuario !== authStore.user?.idUsuario" @click="forceDisconnect(row)" class="p-1.5 text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-lg transition-colors cursor-pointer" title="Desconectar Forzosamente">
                  <Zap class="w-4 h-4" />
                </button>
                <button v-if="authStore.isSuperAdmin" @click="openPermisos(row)" class="p-1.5 text-iecm-morado-600 dark:text-iecm-morado-400 hover:bg-iecm-morado-50 dark:hover:bg-iecm-morado-950/30 rounded-lg transition-colors cursor-pointer" title="Permisos Granulares y Catálogo">
                  <Shield class="w-4 h-4" />
                </button>
                <button v-if="authStore.isSuperAdmin || row.idpermiso !== 3" @click="editUser(row)" class="p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer" title="Editar">
                  <Edit class="w-4 h-4" />
                </button>
                <button v-if="authStore.isSuperAdmin" @click="deleteUser(row.idusuario)" class="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer" title="Eliminar">
                  <Trash2 class="w-4 h-4" />
                </button>
              </div>
            </td>
          </tr>
        </template>
      </AppTable>
    </AppCard>

    <!-- Modal Catálogo y Matriz de Permisos Granulares (RBAC 2027) -->
    <ModalPermisosUsuario
      :isOpen="modalPermisosOpen"
      :user="selectedUserForPermisos"
      @close="modalPermisosOpen = false"
      @saved="() => { modalPermisosOpen = false; loadUsuarios(); }"
    />
  </div>
</template>
