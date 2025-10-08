const express = require('express');
const router = express.Router();
const { Employee, Attendance } = require('../models');
const crypto = require('crypto');

// Verificar firma webhook
const verifyWebhook = (req, res, next) => {
  const signature = req.headers['x-webhook-signature'];
  const payload = JSON.stringify(req.body);
  
  const expectedSignature = crypto
    .createHmac('sha256', process.env.WEBHOOK_SECRET || 'default-secret')
    .update(payload)
    .digest('hex');

  if (signature !== expectedSignature) {
    return res.status(401).json({ 
      success: false, 
      error: 'Invalid signature' 
    });
  }
  
  next();
};

// Webhook para recibir notificaciones externas
router.post('/notifications', verifyWebhook, async (req, res) => {
  try {
    const { event, data } = req.body;

    console.log(`📨 Webhook recibido: ${event}`, data);

    switch (event) {
      case 'employee.created':
        await handleEmployeeCreated(data);
        break;
      case 'employee.updated':
        await handleEmployeeUpdated(data);
        break;
      case 'attendance.recorded':
        await handleAttendanceRecorded(data);
        break;
      case 'system.alert':
        await handleSystemAlert(data);
        break;
      default:
        console.log('Unknown webhook event:', event);
    }

    res.json({ 
      success: true, 
      received: true,
      event: event
    });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Webhook para integración con otros sistemas
router.post('/integrations/:service', verifyWebhook, async (req, res) => {
  try {
    const { service } = req.params;
    const payload = req.body;

    console.log(`🔗 Integración recibida para: ${service}`, payload);

    switch (service) {
      case 'hr-system':
        await handleHRSystemIntegration(payload);
        break;
      case 'payroll':
        await handlePayrollIntegration(payload);
        break;
      case 'biometric':
        await handleBiometricIntegration(payload);
        break;
      default:
        return res.status(400).json({ 
          success: false, 
          error: 'Unsupported service' 
        });
    }

    res.json({ 
      success: true, 
      processed: true,
      service: service
    });
  } catch (error) {
    console.error('Integration webhook error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Funciones manejadoras de webhooks
async function handleEmployeeCreated(data) {
  try {
    const employee = await Employee.create({
      name: data.name,
      phone: data.phone,
      employeeId: data.employeeId,
      department: data.department,
      position: data.position,
      active: data.active !== false,
      checkInTime: data.checkInTime || '09:00',
      checkOutTime: data.checkOutTime || '18:00'
    });

    console.log('Employee created via webhook:', employee.employeeId);
  } catch (error) {
    console.error('Error creating employee via webhook:', error);
  }
}

async function handleEmployeeUpdated(data) {
  try {
    const employee = await Employee.findOne({ 
      where: { employeeId: data.employeeId } 
    });
    
    if (employee) {
      await employee.update(data);
      console.log('Employee updated via webhook:', data.employeeId);
    }
  } catch (error) {
    console.error('Error updating employee via webhook:', error);
  }
}

async function handleAttendanceRecorded(data) {
  try {
    const attendance = await Attendance.create({
      employeeId: data.employeeId,
      type: data.type,
      timestamp: data.timestamp,
      latitude: data.latitude,
      longitude: data.longitude,
      locationAddress: data.locationAddress,
      status: data.status || 'on_time',
      notes: data.notes
    });

    // Emitir evento en tiempo real si está disponible
    if (require('socket.io').getIO) {
      const io = require('socket.io').getIO();
      io.emit('attendanceUpdated', { 
        action: 'webhook', 
        attendance 
      });
    }

    console.log('Attendance recorded via webhook:', attendance.id);
  } catch (error) {
    console.error('Error recording attendance via webhook:', error);
  }
}

async function handleSystemAlert(data) {
  // Enviar notificación a administradores
  if (require('socket.io').getIO) {
    const io = require('socket.io').getIO();
    io.emit('systemAlert', data);
  }
  
  console.log('System alert via webhook:', data.message);
}

async function handleHRSystemIntegration(payload) {
  // Sincronizar empleados con sistema de RH
  if (payload.employees) {
    for (const empData of payload.employees) {
      try {
        await Employee.upsert(empData);
      } catch (error) {
        console.error('Error syncing employee:', error);
      }
    }
  }
}

async function handlePayrollIntegration(payload) {
  // Enviar datos de asistencia para nómina
  const { startDate, endDate } = payload;
  
  const attendance = await Attendance.findAll({
    where: {
      timestamp: {
        [require('sequelize').Op.between]: [new Date(startDate), new Date(endDate)]
      }
    },
    include: [Employee],
    order: [['timestamp', 'ASC']]
  });

  // Aquí enviaríamos los datos al sistema de nómina
  console.log('Payroll data prepared for period:', startDate, 'to', endDate);
  console.log('Total records:', attendance.length);
}

async function handleBiometricIntegration(payload) {
  // Integración con dispositivos biométricos
  const { employeeId, timestamp, type } = payload;
  
  const attendance = await Attendance.create({
    employeeId,
    type: type === 'IN' ? 'checkin' : 'checkout',
    timestamp: new Date(timestamp),
    locationAddress: 'Biometric Device',
    status: 'on_time',
    notes: 'Registro biométrico'
  });

  // Emitir evento en tiempo real
  if (require('socket.io').getIO) {
    const io = require('socket.io').getIO();
    io.emit('attendanceUpdated', { 
      action: 'biometric', 
      attendance 
    });
  }
}

// Endpoint simple para verificar webhooks
router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Webhook endpoint is working',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;