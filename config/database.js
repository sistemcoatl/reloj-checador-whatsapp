const { Sequelize } = require('sequelize');
const path = require('path');

// Para compatibilidad con servidores cloud
const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'database', 'attendance.db');

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: dbPath,
  logging: process.env.NODE_ENV === 'development' ? console.log : false,
  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000
  },
  retry: {
    max: 3
  }
});

// Test de conexión
sequelize.authenticate()
  .then(() => console.log('✅ Conexión a BD establecida'))
  .catch(err => console.error('❌ Error de conexión a BD:', err));

module.exports = sequelize;