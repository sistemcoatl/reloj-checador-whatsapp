const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Employee = sequelize.define('Employee', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  phone: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      notEmpty: true,
      is: /^521\d{10}$/ // Formato mexicano: 521 + 10 dígitos
    }
  },
  employeeId: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      notEmpty: true
    }
  },
  department: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  position: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  checkInTime: {
    type: DataTypes.TIME,
    defaultValue: '09:00',
    validate: {
      is: /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/ // Formato HH:MM
    }
  },
  checkOutTime: {
    type: DataTypes.TIME,
    defaultValue: '18:00',
    validate: {
      is: /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/ // Formato HH:MM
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
  geofenceRadius: {
    type: DataTypes.INTEGER,
    defaultValue: 100, // metros
    validate: {
      min: 50,
      max: 1000
    }
  }
}, {
  tableName: 'employees',
  timestamps: true,
  indexes: [
    {
      fields: ['phone']
    },
    {
      fields: ['employeeId']
    },
    {
      fields: ['department']
    }
  ]
});

// Método de instancia para verificar si el empleado tiene check-in hoy
Employee.prototype.hasCheckedInToday = async function() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const checkIn = await this.constructor.associations.Attendance.target.findOne({
    where: {
      employeeId: this.employeeId,
      type: 'checkin',
      timestamp: {
        [sequelize.Sequelize.Op.gte]: today
      }
    }
  });
  
  return !!checkIn;
};

// Método de instancia para verificar si el empleado tiene check-out hoy
Employee.prototype.hasCheckedOutToday = async function() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const checkOut = await this.constructor.associations.Attendance.target.findOne({
    where: {
      employeeId: this.employeeId,
      type: 'checkout',
      timestamp: {
        [sequelize.Sequelize.Op.gte]: today
      }
    }
  });
  
  return !!checkOut;
};

module.exports = Employee;