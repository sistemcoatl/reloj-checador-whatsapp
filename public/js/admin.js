// Funciones globales para el panel de administración
class AdminApp {
  constructor() {
    this.socket = io();
    this.currentPage = 1;
    this.init();
  }

  init() {
    this.initSocketEvents();
    this.initEventListeners();
    this.loadRealTimeStats();
    this.setupAutoRefresh();
  }

  initSocketEvents() {
    // Actualizaciones en tiempo real
    this.socket.on('attendanceUpdated', (data) => {
      this.showNotification(`Asistencia registrada: ${data.attendance.Employee.name}`, 'success');
      this.updateDashboardStats();
    });

    this.socket.on('employeeUpdated', (data) => {
      const actions = {
        'created': 'agregado',
        'updated': 'actualizado',
        'deleted': 'eliminado'
      };
      this.showNotification(`Empleado ${actions[data.action]}: ${data.employee.name}`, 'info');
      
      if (data.action === 'created' || data.action === 'deleted') {
        this.updateEmployeeCount();
      }
    });

    this.socket.on('systemAlert', (data) => {
      this.showAlert(data.message, data.level || 'warning');
    });

    // Reconexión
    this.socket.on('connect', () => {
      console.log('✅ Conectado al servidor');
    });

    this.socket.on('disconnect', () => {
      console.log('❌ Desconectado del servidor');
    });
  }

  initEventListeners() {
    // Filtros de fecha
    const dateFilters = document.querySelectorAll('.date-filter');
    dateFilters.forEach(filter => {
      filter.addEventListener('change', function() {
        this.closest('form').submit();
      });
    });

    // Confirmaciones de eliminación
    const deleteButtons = document.querySelectorAll('.btn-delete');
    deleteButtons.forEach(btn => {
      btn.addEventListener('click', function(e) {
        if (!confirm('¿Estás seguro de que quieres eliminar este elemento?')) {
          e.preventDefault();
        }
      });
    });

    // Tooltips
    this.initTooltips();
    
    // Form submissions
    this.initFormHandlers();
  }

  initTooltips() {
    const tooltips = document.querySelectorAll('[data-toggle="tooltip"]');
    tooltips.forEach(element => {
      element.addEventListener('mouseenter', this.showTooltip);
      element.addEventListener('mouseleave', this.hideTooltip);
    });
  }

  showTooltip(e) {
    const tooltipText = this.getAttribute('title');
    if (!tooltipText) return;

    const tooltip = document.createElement('div');
    tooltip.className = 'tooltip';
    tooltip.textContent = tooltipText;
    tooltip.style.cssText = `
      position: absolute;
      background: #333;
      color: white;
      padding: 0.5rem;
      border-radius: 4px;
      font-size: 0.875rem;
      z-index: 1000;
      max-width: 200px;
      word-wrap: break-word;
    `;

    document.body.appendChild(tooltip);

    const rect = this.getBoundingClientRect();
    tooltip.style.left = rect.left + 'px';
    tooltip.style.top = (rect.top - tooltip.offsetHeight - 5) + 'px';
  }

  hideTooltip() {
    const tooltip = document.querySelector('.tooltip');
    if (tooltip) {
      tooltip.remove();
    }
  }

  initFormHandlers() {
    // Formularios con validación
    const forms = document.querySelectorAll('form[data-validate]');
    forms.forEach(form => {
      form.addEventListener('submit', this.validateForm);
    });
  }

  validateForm(e) {
    const form = e.target;
    const requiredFields = form.querySelectorAll('[required]');
    let isValid = true;

    requiredFields.forEach(field => {
      if (!field.value.trim()) {
        field.style.borderColor = 'var(--danger)';
        isValid = false;
      } else {
        field.style.borderColor = '';
      }
    });

    if (!isValid) {
      e.preventDefault();
      this.showNotification('Por favor completa todos los campos requeridos', 'warning');
    }
  }

  setupAutoRefresh() {
    // Actualizar estadísticas cada 30 segundos
    setInterval(() => {
      if (document.getElementById('dashboard').classList.contains('active')) {
        this.updateDashboardStats();
      }
    }, 30000);
  }

  async updateDashboardStats() {
    try {
      const response = await fetch('/api/stats');
      const data = await response.json();
      
      if (data.success) {
        this.updateStatCards(data.data);
        this.updateRecentActivity();
      }
    } catch (error) {
      console.error('Error updating stats:', error);
    }
  }

  updateStatCards(stats) {
    const statElements = {
      'total-employees': stats.employees.total,
      'active-employees': stats.employees.active,
      'today-checkins': stats.attendance.today,
      'pending-checkins': stats.employees.pendingCheckIns
    };

    for (const [id, value] of Object.entries(statElements)) {
      const element = document.getElementById(id);
      if (element) {
        this.animateValue(element, parseInt(element.textContent) || 0, value, 1000);
      }
    }
  }

  async updateRecentActivity() {
    try {
      const response = await fetch('/api/attendance?limit=5');
      const data = await response.json();
      
      if (data.success) {
        this.renderRecentActivity(data.data);
      }
    } catch (error) {
      console.error('Error updating recent activity:', error);
    }
  }

  renderRecentActivity(activities) {
    const tbody = document.querySelector('#recent-activity tbody');
    if (!tbody) return;

    tbody.innerHTML = activities.map(activity => `
      <tr>
        <td>${activity.Employee.name}</td>
        <td>
          <span class="badge ${activity.type === 'checkin' ? 'badge-success' : 'badge-danger'}">
            ${activity.type === 'checkin' ? 'Entrada' : 'Salida'}
          </span>
        </td>
        <td>${new Date(activity.timestamp).toLocaleTimeString()}</td>
        <td>${activity.locationAddress || 'N/A'}</td>
        <td>
          <span class="badge ${this.getStatusBadgeClass(activity.status)}">
            ${this.getStatusText(activity.status)}
          </span>
        </td>
      </tr>
    `).join('');
  }

  getStatusBadgeClass(status) {
    const statusMap = {
      'on_time': 'badge-success',
      'late': 'badge-warning',
      'early': 'badge-info',
      'outside_geofence': 'badge-danger'
    };
    return statusMap[status] || 'badge-secondary';
  }

  getStatusText(status) {
    const statusMap = {
      'on_time': 'A tiempo',
      'late': 'Tarde',
      'early': 'Temprano',
      'outside_geofence': 'Fuera de zona'
    };
    return statusMap[status] || status;
  }

  animateValue(element, start, end, duration) {
    let startTimestamp = null;
    const step = (timestamp) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const value = Math.floor(progress * (end - start) + start);
      element.textContent = value.toLocaleString();
      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    };
    window.requestAnimationFrame(step);
  }

  showNotification(message, type = 'info') {
    // Remover notificaciones existentes
    const existingNotifications = document.querySelectorAll('.notification');
    existingNotifications.forEach(notification => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    });

    const notification = document.createElement('div');
    notification.className = `notification alert alert-${type}`;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 1050;
      min-width: 300px;
      max-width: 500px;
      animation: slideIn 0.3s ease;
    `;

    notification.innerHTML = `
      <div class="d-flex justify-content-between align-items-center">
        <span>${message}</span>
        <button type="button" class="btn-close" onclick="this.parentElement.parentElement.remove()"></button>
      </div>
    `;

    document.body.appendChild(notification);

    // Auto-remove after 5 seconds
    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, 5000);
  }

  showAlert(message, level = 'warning') {
    this.showNotification(message, level);
    
    // Para alertas críticas, mostrar modal
    if (level === 'error' || level === 'critical') {
      this.showModal('Alerta del Sistema', message, level);
    }
  }

  showModal(title, message, type = 'info') {
    const modal = document.createElement('div');
    modal.className = 'modal fade show';
    modal.style.cssText = `
      display: block;
      background: rgba(0,0,0,0.5);
    `;

    modal.innerHTML = `
      <div class="modal-dialog">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">${title}</h5>
            <button type="button" class="btn-close" onclick="this.closest('.modal').remove()"></button>
          </div>
          <div class="modal-body">
            <div class="alert alert-${type}">
              ${message}
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-primary" onclick="this.closest('.modal').remove()">Entendido</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
  }

  // Métodos para gestión de empleados
  async createEmployee(formData) {
    try {
      const response = await fetch('/admin/api/employees', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(formData)
      });

      const result = await response.json();
      
      if (result.success) {
        this.showNotification('Empleado creado exitosamente', 'success');
        return result.employee;
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      this.showNotification(`Error: ${error.message}`, 'error');
      throw error;
    }
  }

  // Métodos para exportación de datos
  exportData(format = 'csv', filters = {}) {
    const params = new URLSearchParams({
      format,
      ...filters
    });
    window.open(`/admin/attendance/export?${params}`, '_blank');
  }

  // Utilidades
  formatDate(date) {
    return new Date(date).toLocaleDateString('es-MX');
  }

  formatTime(date) {
    return new Date(date).toLocaleTimeString('es-MX');
  }

  formatDateTime(date) {
    return new Date(date).toLocaleString('es-MX');
  }

  debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  // Health check
  async checkHealth() {
    try {
      const response = await fetch('/api/health');
      const data = await response.json();
      return data.success;
    } catch (error) {
      console.error('Health check failed:', error);
      return false;
    }
  }
}

// Inicializar la aplicación cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', function() {
  window.adminApp = new AdminApp();

  // Inicializar componentes específicos de cada página
  if (typeof initPage !== 'undefined') {
    initPage();
  }
});

// Funciones globales para uso en las vistas
function confirmAction(message) {
  return confirm(message || '¿Estás seguro de que quieres realizar esta acción?');
}

function toggleElement(id) {
  const element = document.getElementById(id);
  if (element) {
    element.style.display = element.style.display === 'none' ? 'block' : 'none';
  }
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    if (window.adminApp) {
      window.adminApp.showNotification('Texto copiado al portapapeles', 'success');
    }
  }).catch(() => {
    if (window.adminApp) {
      window.adminApp.showNotification('Error al copiar el texto', 'error');
    }
  });
}

// Funciones para manejo de formularios
function handleFormSubmit(formId, successCallback) {
  const form = document.getElementById(formId);
  if (form) {
    form.addEventListener('submit', async function(e) {
      e.preventDefault();
      
      const formData = new FormData(this);
      const data = Object.fromEntries(formData);
      
      try {
        const response = await fetch(this.action, {
          method: this.method,
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success) {
          if (typeof successCallback === 'function') {
            successCallback(result);
          }
          if (window.adminApp) {
            window.adminApp.showNotification('Operación completada exitosamente', 'success');
          }
        } else {
          throw new Error(result.error);
        }
      } catch (error) {
        if (window.adminApp) {
          window.adminApp.showNotification(`Error: ${error.message}`, 'error');
        }
      }
    });
  }
}

// CSS para animaciones
const style = document.createElement('style');
style.textContent = `
  @keyframes slideIn {
    from {
      transform: translateX(100%);
      opacity: 0;
    }
    to {
      transform: translateX(0);
      opacity: 1;
    }
  }

  .tooltip {
    position: absolute;
    background: #333;
    color: white;
    padding: 0.5rem;
    border-radius: 4px;
    font-size: 0.875rem;
    z-index: 1000;
    max-width: 200px;
    word-wrap: break-word;
  }

  .btn-close {
    background: none;
    border: none;
    font-size: 1.25rem;
    opacity: 0.7;
    cursor: pointer;
  }

  .btn-close:hover {
    opacity: 1;
  }
`;
document.head.appendChild(style);