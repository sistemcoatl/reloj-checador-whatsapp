const sequelize = require('../config/database');
const Employee = require('./Employee');
const Attendance = require('./Attendance');
const Settings = require('./Settings');

// Definir asociaciones
Employee.hasMany(Attendance, {
  foreignKey: 'employeeId',
  sourceKey: 'employeeId',
  as: 'attendances'
});

Attendance.belongsTo(Employee, {
  foreignKey: 'employeeId',
  targetKey: 'employeeId',
  as: 'Employee'
});

// Asociación para obtener el check-in de hoy
Employee.hasOne(Attendance, {
  foreignKey: 'employeeId',
  sourceKey: 'employeeId',
  as: 'todayCheckIn',
  scope: {
    type: 'checkin',
    timestamp: {
      [sequelize.Sequelize.Op.gte]: new Date(new Date().setHours(0, 0, 0, 0))
    }
  }
});

const db = {
  sequelize,
  Sequelize: sequelize.Sequelize,
  Employee,
  Attendance,
  Settings
};

// Método de inicialización
db.initialize = async () => {
  try {
    await sequelize.authenticate();
    console.log('✅ Conexión a la base de datos establecida correctamente.');
    
    // Sincronizar modelos
    await sequelize.sync({ force: false });
    console.log('✅ Modelos sincronizados con la base de datos.');
    
    return db;
  } catch (error) {
    console.error('❌ Error inicializando la base de datos:', error);
    throw error;
  }
};

module.exports = db;