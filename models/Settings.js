const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Settings = sequelize.define('Settings', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  key: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  value: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  type: {
    type: DataTypes.ENUM('string', 'number', 'boolean', 'json', 'array'),
    defaultValue: 'string',
    validate: {
      isIn: [['string', 'number', 'boolean', 'json', 'array']]
    }
  },
  category: {
    type: DataTypes.STRING,
    defaultValue: 'general'
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  isPublic: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  }
}, {
  tableName: 'settings',
  timestamps: true,
  indexes: [
    {
      fields: ['key']
    },
    {
      fields: ['category']
    }
  ]
});

// Métodos estáticos para manejar configuraciones
Settings.get = async function(key, defaultValue = null) {
  const setting = await this.findOne({ where: { key } });
  if (!setting) return defaultValue;

  switch (setting.type) {
    case 'number':
      return Number(setting.value);
    case 'boolean':
      return setting.value === 'true';
    case 'json':
      try {
        return JSON.parse(setting.value);
      } catch {
        return defaultValue;
      }
    case 'array':
      return setting.value.split(',').map(item => item.trim());
    default:
      return setting.value;
  }
};

Settings.set = async function(key, value, options = {}) {
  const existing = await this.findOne({ where: { key } });
  
  let type = 'string';
  let processedValue = value;

  if (typeof value === 'number') {
    type = 'number';
    processedValue = value.toString();
  } else if (typeof value === 'boolean') {
    type = 'boolean';
    processedValue = value.toString();
  } else if (typeof value === 'object') {
    type = 'json';
    processedValue = JSON.stringify(value);
  } else if (Array.isArray(value)) {
    type = 'array';
    processedValue = value.join(',');
  }

  if (existing) {
    return await existing.update({
      value: processedValue,
      type,
      ...options
    });
  } else {
    return await this.create({
      key,
      value: processedValue,
      type,
      ...options
    });
  }
};

// Método para inicializar configuraciones por defecto
Settings.initializeDefaults = async function() {
  const defaults = [
    {
      key: 'company.name',
      value: 'Mi Empresa',
      type: 'string',
      category: 'general',
      description: 'Nombre de la empresa',
      isPublic: true
    },
    {
      key: 'company.work_start',
      value: '09:00',
      type: 'string',
      category: 'general',
      description: 'Hora de inicio de trabajo',
      isPublic: true
    },
    {
      key: 'company.work_end',
      value: '18:00',
      type: 'string',
      category: 'general',
      description: 'Hora de fin de trabajo',
      isPublic: true
    },
    {
      key: 'geolocation.default_radius',
      value: '100',
      type: 'number',
      category: 'geolocation',
      description: 'Radio de geocerca por defecto en metros',
      isPublic: false
    },
    {
      key: 'notifications.enabled',
      value: 'true',
      type: 'boolean',
      category: 'notifications',
      description: 'Habilitar notificaciones',
      isPublic: false
    }
  ];

  for (const defaultSetting of defaults) {
    const existing = await this.findOne({ where: { key: defaultSetting.key } });
    if (!existing) {
      await this.create(defaultSetting);
    }
  }
};

module.exports = Settings;