#!/usr/bin/env node

const { Employee, Attendance, Settings, sequelize } = require('../models');
const moment = require('moment');

async function initializeDatabase() {
  try {
    console.log('🔄 Inicializando base de datos...');

    // Sincronizar modelos con la base de datos
    await sequelize.sync({ force: false });
    console.log('✅ Modelos sincronizados con la base de datos.');

    // Inicializar configuraciones por defecto
    await Settings.initializeDefaults();
    console.log('✅ Configuraciones por defecto inicializadas.');

    // Verificar si ya existen datos de ejemplo
    const employeeCount = await Employee.count();
    
    if (employeeCount === 0) {
      console.log('📝 Insertando datos de ejemplo...');
      
      // Crear empleados de ejemplo
      await Employee.bulkCreate([
        {
          name: 'Juan Pérez García',
          phone: '5215512345678',
          employeeId: 'EMP001',
          department: 'Ventas',
          position: 'Ejecutivo de Ventas',
          checkInTime: '09:00',
          checkOutTime: '18:00',
          latitude: 19.4326,
          longitude: -99.1332,
          geofenceRadius: 500
        },
        {
          name: 'María García López',
          phone: '5215512345679',
          employeeId: 'EMP002',
          department: 'TI',
          position: 'Desarrolladora Full Stack',
          checkInTime: '08:30',
          checkOutTime: '17:30',
          latitude: 19.4326,
          longitude: -99.1332,
          geofenceRadius: 500
        },
        {
          name: 'Carlos Rodríguez Martínez',
          phone: '5215512345680',
          employeeId: 'EMP003',
          department: 'Recursos Humanos',
          position: 'Especialista en RH',
          checkInTime: '08:00',
          checkOutTime: '17:00',
          latitude: 19.4326,
          longitude: -99.1332,
          geofenceRadius: 500
        }
      ]);
      
      console.log('✅ Datos de ejemplo insertados.');

      // Crear algunos registros de asistencia de ejemplo
      console.log('📝 Creando registros de asistencia de ejemplo...');
      
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      await Attendance.bulkCreate([
        {
          employeeId: 'EMP001',
          type: 'checkin',
          timestamp: new Date(yesterday.setHours(8, 55, 0)),
          latitude: 19.4326,
          longitude: -99.1332,
          locationAddress: 'Oficina Central, Ciudad de México',
          status: 'on_time'
        },
        {
          employeeId: 'EMP001',
          type: 'checkout',
          timestamp: new Date(yesterday.setHours(18, 5, 0)),
          latitude: 19.4326,
          longitude: -99.1332,
          locationAddress: 'Oficina Central, Ciudad de México',
          status: 'on_time'
        },
        {
          employeeId: 'EMP002',
          type: 'checkin',
          timestamp: new Date(yesterday.setHours(8, 25, 0)),
          latitude: 19.4326,
          longitude: -99.1332,
          locationAddress: 'Oficina Central, Ciudad de México',
          status: 'on_time'
        },
        {
          employeeId: 'EMP002',
          type: 'checkout',
          timestamp: new Date(yesterday.setHours(17, 35, 0)),
          latitude: 19.4326,
          longitude: -99.1332,
          locationAddress: 'Oficina Central, Ciudad de México',
          status: 'on_time'
        }
      ]);

      console.log('✅ Registros de asistencia de ejemplo creados.');
    } else {
      console.log('ℹ️  La base de datos ya contiene datos. No se insertaron datos de ejemplo.');
    }

    // Mostrar estadísticas
    const totalEmployees = await Employee.count();
    const totalAttendance = await Attendance.count();
    
    console.log('\n📊 Estadísticas de la base de datos:');
    console.log(`   - Empleados: ${totalEmployees}`);
    console.log(`   - Registros de asistencia: ${totalAttendance}`);
    
    console.log('\n🎉 Base de datos inicializada correctamente!');
    console.log('\n📍 Próximos pasos:');
    console.log('   1. Ejecuta: npm start');
    console.log('   2. Abre: http://localhost:3000/admin');
    console.log('   3. Escanea el código QR con WhatsApp');
    console.log('   4. ¡Comienza a usar el sistema!');

  } catch (error) {
    console.error('❌ Error inicializando la base de datos:', error);
    process.exit(1);
  }
}

// Ejecutar si es llamado directamente
if (require.main === module) {
  initializeDatabase();
}

module.exports = initializeDatabase;