const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Attendance = sequelize.define('Attendance', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  employeeId: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  type: {
    type: DataTypes.ENUM('checkin', 'checkout'),
    allowNull: false,
    validate: {
      isIn: [['checkin', 'checkout']]
    }
  },
  timestamp: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    validate: {
      isDate: true
    }
  },
  latitude: {
    type: DataTypes.FLOAT,
    allowNull: true,
    validate: {
      min: -90,
      max: 90
    }
  },
  longitude: {
    type: DataTypes.FLOAT,
    allowNull: true,
    validate: {
      min: -180,
      max: 180
    }
  },
  locationAddress: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('on_time', 'late', 'early', 'outside_geofence'),
    defaultValue: 'on_time',
    validate: {
      isIn: [['on_time', 'late', 'early', 'outside_geofence']]
    }
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  messageId: {
    type: DataTypes.STRING,
    allowNull: true
  }
}, {
  tableName: 'attendance',
  timestamps: true,
  indexes: [
    {
      fields: ['employeeId', 'timestamp']
    },
    {
      fields: ['timestamp']
    },
    {
      fields: ['type']
    },
    {
      fields: ['status']
    }
  ]
});

// Hook para validar datos antes de guardar
Attendance.beforeSave((attendance, options) => {
  if (attendance.timestamp > new Date()) {
    throw new Error('La fecha no puede ser en el futuro');
  }
});

// Método de instancia para formatear la fecha
Attendance.prototype.getFormattedTime = function() {
  return this.timestamp.toLocaleString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
};

// Método de instancia para obtener el tipo en español
Attendance.prototype.getTypeInSpanish = function() {
  return this.type === 'checkin' ? 'Entrada' : 'Salida';
};

// Método de instancia para obtener el estado en español
Attendance.prototype.getStatusInSpanish = function() {
  const statusMap = {
    'on_time': 'A tiempo',
    'late': 'Tarde',
    'early': 'Temprano',
    'outside_geofence': 'Fuera de zona'
  };
  return statusMap[this.status] || this.status;
};

module.exports = Attendance;