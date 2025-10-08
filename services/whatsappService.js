const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { Employee, Attendance } = require('../models');
const locationService = require('./locationService');
const config = require('../config/whatsapp');

class WhatsAppService {
  constructor() {
    this.client = null;
    this.isReady = false;
    this.qrCode = null;
  }

  initialize() {
    return new Promise((resolve, reject) => {
      this.client = new Client({
        authStrategy: new LocalAuth({
          clientId: "reloj-checador-client"
        }),
        puppeteer: {
          headless: true,
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu',
            '--single-process'
          ]
        },
        webVersionCache: {
          type: 'remote',
          remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2412.54.html'
        }
      });

      this.client.on('qr', (qr) => {
        console.log('📱 Escanea este código QR con WhatsApp:');
        this.qrCode = qr;
        qrcode.generate(qr, { small: true });
        
        // Emitir evento para interfaces web si es necesario
        if (process.env.NODE_ENV === 'development') {
          console.log('QR Code generated, you can implement web interface here');
        }
      });

      this.client.on('ready', () => {
        console.log('✅ WhatsApp conectado correctamente');
        this.isReady = true;
        this.qrCode = null;
        resolve();
      });

      this.client.on('authenticated', () => {
        console.log('✅ WhatsApp autenticado');
        this.qrCode = null;
      });

      this.client.on('auth_failure', (error) => {
        console.error('❌ Error de autenticación WhatsApp:', error);
        this.qrCode = null;
        reject(error);
      });

      this.client.on('disconnected', (reason) => {
        console.log('❌ WhatsApp desconectado:', reason);
        this.isReady = false;
        this.initialize().catch(console.error);
      });

      this.client.on('message', async (message) => {
        await this.handleMessage(message);
      });

      this.client.initialize().catch(reject);
    });
  }

  async handleMessage(message) {
    try {
      // Ignorar mensajes de grupos y estados
      if (message.from === 'status@broadcast' || message.isGroupMsg) {
        return;
      }

      const phone = message.from.replace('@c.us', '');
      const body = message.body.toLowerCase().trim();

      console.log(`📨 Mensaje recibido de ${phone}: ${body}`);

      // Buscar empleado por teléfono
      const employee = await Employee.findOne({ where: { phone } });
      
      if (!employee) {
        await message.reply(config.messages.unauthorized);
        return;
      }

      if (!employee.active) {
        await message.reply(config.messages.inactive);
        return;
      }

      // Procesar comandos
      if (body === 'entrada' || body === 'checkin' || body === 'in') {
        await this.processCheckIn(employee, message);
      } else if (body === 'salida' || body === 'checkout' || body === 'out') {
        await this.processCheckOut(employee, message);
      } else if (body === 'estado' || body === 'status') {
        await this.sendStatus(employee, message);
      } else if (body === 'ayuda' || body === 'help') {
        await this.sendHelp(message);
      } else {
        await message.reply(config.messages.unknown);
      }
    } catch (error) {
      console.error('Error procesando mensaje:', error);
      try {
        await message.reply('❌ Error procesando tu solicitud. Intenta nuevamente.');
      } catch (replyError) {
        console.error('Error enviando mensaje de error:', replyError);
      }
    }
  }

  async processCheckIn(employee, message) {
    try {
      const location = await locationService.getLocation(message);
      const now = new Date();
      
      // Verificar geolocalización si está configurada
      let isInGeofence = true;
      if (employee.latitude && employee.longitude && location.latitude && location.longitude) {
        isInGeofence = await locationService.checkGeofence(
          employee.latitude, 
          employee.longitude, 
          location.latitude, 
          location.longitude, 
          employee.geofenceRadius
        );
      }

      let status = 'on_time';
      const checkInTime = new Date();
      checkInTime.setHours(parseInt(employee.checkInTime.split(':')[0]));
      checkInTime.setMinutes(parseInt(employee.checkInTime.split(':')[1]));

      if (now > checkInTime) {
        status = 'late';
      }

      if (!isInGeofence) {
        status = 'outside_geofence';
      }

      // Verificar si ya tiene un check-in hoy
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const existingCheckIn = await Attendance.findOne({
        where: {
          employeeId: employee.employeeId,
          type: 'checkin',
          timestamp: {
            [require('sequelize').Op.gte]: today
          }
        }
      });

      if (existingCheckIn) {
        await message.reply('❌ Ya tienes un registro de entrada hoy.');
        return;
      }

      // Registrar asistencia
      const attendance = await Attendance.create({
        employeeId: employee.employeeId,
        type: 'checkin',
        timestamp: now,
        latitude: location.latitude,
        longitude: location.longitude,
        locationAddress: location.address,
        status: status,
        messageId: message.id._serialized
      });

      let response = `✅ Check-in registrado:\n`;
      response += `⏰ Hora: ${now.toLocaleString('es-MX')}\n`;
      response += `📍 Ubicación: ${location.address || 'No disponible'}\n`;
      
      if (status === 'late') {
        response += `⚠️ Llegaste tarde\n`;
      } else if (status === 'outside_geofence') {
        response += `🚫 Fuera del área permitida\n`;
      } else {
        response += `🎉 ¡Bienvenido! Tienes tiempo\n`;
      }

      await message.reply(response);
      
      // Emitir evento para actualizar dashboard en tiempo real
      if (require('socket.io').getIO) {
        const io = require('socket.io').getIO();
        io.emit('attendanceUpdated', {
          action: 'checkin',
          attendance: {
            ...attendance.toJSON(),
            Employee: employee
          }
        });
      }
    } catch (error) {
      console.error('Error en processCheckIn:', error);
      await message.reply('❌ Error registrando tu entrada. Intenta nuevamente.');
    }
  }

  async processCheckOut(employee, message) {
    try {
      const location = await locationService.getLocation(message);
      const now = new Date();

      // Verificar si tiene check-in hoy
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const hasCheckIn = await Attendance.findOne({
        where: {
          employeeId: employee.employeeId,
          type: 'checkin',
          timestamp: {
            [require('sequelize').Op.gte]: today
          }
        }
      });

      if (!hasCheckIn) {
        await message.reply('❌ No tienes un registro de entrada hoy. Registra tu entrada primero.');
        return;
      }

      // Verificar si ya tiene check-out hoy
      const existingCheckOut = await Attendance.findOne({
        where: {
          employeeId: employee.employeeId,
          type: 'checkout',
          timestamp: {
            [require('sequelize').Op.gte]: today
          }
        }
      });

      if (existingCheckOut) {
        await message.reply('❌ Ya tienes un registro de salida hoy.');
        return;
      }

      // Registrar salida
      const attendance = await Attendance.create({
        employeeId: employee.employeeId,
        type: 'checkout',
        timestamp: now,
        latitude: location.latitude,
        longitude: location.longitude,
        locationAddress: location.address,
        status: 'on_time',
        messageId: message.id._serialized
      });

      const response = `👋 Check-out registrado:\n`;
      response += `⏰ Hora: ${now.toLocaleString('es-MX')}\n`;
      response += `📍 Ubicación: ${location.address || 'No disponible'}\n`;
      response += `¡Hasta mañana!`;

      await message.reply(response);
      
      // Emitir evento para actualizar dashboard en tiempo real
      if (require('socket.io').getIO) {
        const io = require('socket.io').getIO();
        io.emit('attendanceUpdated', {
          action: 'checkout',
          attendance: {
            ...attendance.toJSON(),
            Employee: employee
          }
        });
      }
    } catch (error) {
      console.error('Error en processCheckOut:', error);
      await message.reply('❌ Error registrando tu salida. Intenta nuevamente.');
    }
  }

  async sendStatus(employee, message) {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const todayRecords = await Attendance.findAll({
        where: {
          employeeId: employee.employeeId,
          timestamp: {
            [require('sequelize').Op.gte]: today
          }
        },
        order: [['timestamp', 'ASC']]
      });

      let response = `📊 Tu estado hoy:\n`;
      
      if (todayRecords.length === 0) {
        response += `No hay registros hoy\n`;
      } else {
        todayRecords.forEach(record => {
          const type = record.type === 'checkin' ? '🟢 Entrada' : '🔴 Salida';
          const time = record.timestamp.toLocaleTimeString('es-MX');
          response += `${type}: ${time}\n`;
        });
      }

      response += `\nTu horario: ${employee.checkInTime} - ${employee.checkOutTime}`;
      await message.reply(response);
    } catch (error) {
      console.error('Error en sendStatus:', error);
      await message.reply('❌ Error obteniendo tu estado. Intenta nuevamente.');
    }
  }

  async sendHelp(message) {
    try {
      await message.reply(config.messages.help);
    } catch (error) {
      console.error('Error en sendHelp:', error);
    }
  }

  async sendMessage(phone, message) {
    if (!this.isReady || !this.client) {
      throw new Error('WhatsApp no está conectado');
    }

    try {
      const chatId = `${phone}@c.us`;
      await this.client.sendMessage(chatId, message);
      return true;
    } catch (error) {
      console.error(`Error enviando mensaje a ${phone}:`, error);
      throw error;
    }
  }

  async destroy() {
    if (this.client) {
      await this.client.destroy();
      this.isReady = false;
    }
  }

  getStatus() {
    return {
      isReady: this.isReady,
      isConnected: !!this.client,
      qrCode: this.qrCode
    };
  }
}

module.exports = new WhatsAppService();