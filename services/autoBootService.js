const cron = require('node-cron');
const { Op } = require('sequelize');
const { Employee, Attendance } = require('../models');
const whatsappService = require('./whatsappService');
const moment = require('moment');

class AutoBootService {
  constructor() {
    this.tasks = [];
    this.isRunning = false;
  }

  start() {
    if (this.isRunning) {
      console.log('⚠️ Los servicios automáticos ya están en ejecución');
      return;
    }

    console.log('🚀 Iniciando servicios automáticos...');

    try {
      // Recordatorio de entrada (5 minutos antes de la hora de entrada)
      this.tasks.push(cron.schedule('*/5 8-9 * * 1-5', async () => {
        await this.sendCheckInReminders();
      }, {
        timezone: process.env.TIMEZONE || 'America/Mexico_City'
      }));

      // Recordatorio de salida (5 minutos antes de la hora de salida)
      this.tasks.push(cron.schedule('*/5 17-18 * * 1-5', async () => {
        await this.sendCheckOutReminders();
      }, {
        timezone: process.env.TIMEZONE || 'America/Mexico_City'
      }));

      // Reporte diario (6:00 PM)
      this.tasks.push(cron.schedule('0 18 * * 1-5', async () => {
        await this.sendDailyReport();
      }, {
        timezone: process.env.TIMEZONE || 'America/Mexico_City'
      }));

      // Limpieza de registros antiguos (medianoche, solo los domingos)
      this.tasks.push(cron.schedule('0 0 * * 0', async () => {
        await this.cleanOldRecords();
      }, {
        timezone: process.env.TIMEZONE || 'America/Mexico_City'
      }));

      // Health check cada hora
      this.tasks.push(cron.schedule('0 * * * *', async () => {
        await this.healthCheck();
      }));

      this.isRunning = true;
      console.log(`✅ ${this.tasks.length} tareas programadas iniciadas`);
    } catch (error) {
      console.error('❌ Error iniciando servicios automáticos:', error);
    }
  }

  async sendCheckInReminders() {
    if (!whatsappService.isReady) {
      console.log('⚠️ WhatsApp no está listo, omitiendo recordatorios de entrada');
      return;
    }

    try {
      const employees = await Employee.findAll({ 
        where: { active: true } 
      });

      const now = new Date();
      const currentTime = now.getHours() * 60 + now.getMinutes(); // Tiempo en minutos desde medianoche

      for (const employee of employees) {
        try {
          // Convertir hora de entrada a minutos
          const [hours, minutes] = employee.checkInTime.split(':').map(Number);
          const checkInTime = hours * 60 + minutes;
          
          // Enviar recordatorio 5 minutos antes
          if (currentTime >= (checkInTime - 5) && currentTime < checkInTime) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            
            const hasCheckedIn = await Attendance.findOne({
              where: {
                employeeId: employee.employeeId,
                type: 'checkin',
                timestamp: {
                  [Op.gte]: today
                }
              }
            });

            if (!hasCheckedIn) {
              const message = `⏰ Recordatorio: Tu entrada es a las ${employee.checkInTime}. Envía *entrada* para registrar.`;
              await this.sendMessage(employee.phone, message);
              console.log(`📨 Recordatorio enviado a ${employee.name}`);
            }
          }
        } catch (error) {
          console.error(`Error enviando recordatorio a ${employee.name}:`, error);
        }
      }
    } catch (error) {
      console.error('Error enviando recordatorios de entrada:', error);
    }
  }

  async sendCheckOutReminders() {
    if (!whatsappService.isReady) {
      console.log('⚠️ WhatsApp no está listo, omitiendo recordatorios de salida');
      return;
    }

    try {
      const employees = await Employee.findAll({ 
        where: { active: true } 
      });

      const now = new Date();
      const currentTime = now.getHours() * 60 + now.getMinutes();

      for (const employee of employees) {
        try {
          // Convertir hora de salida a minutos
          const [hours, minutes] = employee.checkOutTime.split(':').map(Number);
          const checkOutTime = hours * 60 + minutes;
          
          // Enviar recordatorio 5 minutos antes
          if (currentTime >= (checkOutTime - 5) && currentTime < checkOutTime) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            
            const hasCheckedOut = await Attendance.findOne({
              where: {
                employeeId: employee.employeeId,
                type: 'checkout',
                timestamp: {
                  [Op.gte]: today
                }
              }
            });

            if (!hasCheckedOut) {
              const message = `⏰ Recordatorio: Tu salida es a las ${employee.checkOutTime}. Envía *salida* para registrar.`;
              await this.sendMessage(employee.phone, message);
              console.log(`📨 Recordatorio enviado a ${employee.name}`);
            }
          }
        } catch (error) {
          console.error(`Error enviando recordatorio a ${employee.name}:`, error);
        }
      }
    } catch (error) {
      console.error('Error enviando recordatorios de salida:', error);
    }
  }

  async sendDailyReport() {
    if (!whatsappService.isReady) {
      console.log('⚠️ WhatsApp no está listo, omitiendo reporte diario');
      return;
    }

    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Obtener estadísticas del día
      const totalEmployees = await Employee.count({ where: { active: true } });
      const employeesWithCheckIn = await Attendance.count({
        where: {
          type: 'checkin',
          timestamp: { [Op.gte]: today }
        },
        distinct: true,
        col: 'employeeId'
      });

      const employeesWithCheckOut = await Attendance.count({
        where: {
          type: 'checkout',
          timestamp: { [Op.gte]: today }
        },
        distinct: true,
        col: 'employeeId'
      });

      const lateArrivals = await Attendance.count({
        where: {
          type: 'checkin',
          status: 'late',
          timestamp: { [Op.gte]: today }
        }
      });

      // Aquí podrías enviar el reporte a un número de administrador
      // Por ahora solo lo logueamos
      console.log('📊 Reporte Diario:');
      console.log(`   - Total empleados activos: ${totalEmployees}`);
      console.log(`   - Empleados con entrada: ${employeesWithCheckIn}`);
      console.log(`   - Empleados con salida: ${employeesWithCheckOut}`);
      console.log(`   - Llegadas tardías: ${lateArrivals}`);
      
    } catch (error) {
      console.error('Error generando reporte diario:', error);
    }
  }

  async cleanOldRecords() {
    try {
      const sixtyDaysAgo = new Date();
      sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

      const deletedCount = await Attendance.destroy({
        where: {
          timestamp: {
            [Op.lt]: sixtyDaysAgo
          }
        }
      });

      console.log(`🧹 ${deletedCount} registros antiguos limpiados (mayores a 60 días)`);
    } catch (error) {
      console.error('Error limpiando registros antiguos:', error);
    }
  }

  async healthCheck() {
    try {
      const health = {
        timestamp: new Date().toISOString(),
        whatsapp: whatsappService.getStatus(),
        database: 'OK', // Podrías agregar un ping a la BD
        tasks: this.tasks.length,
        memory: process.memoryUsage(),
        uptime: process.uptime()
      };

      console.log('❤️ Health Check:', health);
    } catch (error) {
      console.error('Error en health check:', error);
    }
  }

  async sendMessage(phone, message) {
    try {
      await whatsappService.sendMessage(phone, message);
    } catch (error) {
      console.error(`Error enviando mensaje a ${phone}:`, error);
    }
  }

  stop() {
    this.tasks.forEach(task => task.stop());
    this.isRunning = false;
    console.log('🛑 Servicios automáticos detenidos');
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      tasks: this.tasks.length,
      nextReminders: 'Calculando...' // Podrías implementar esto
    };
  }
}

module.exports = new AutoBootService();