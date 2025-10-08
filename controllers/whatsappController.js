const whatsappService = require('../services/whatsappService');
const { Employee, Attendance } = require('../models');

exports.getWhatsAppStatus = async (req, res) => {
  try {
    const status = {
      isReady: whatsappService.isReady,
      isConnected: whatsappService.client ? true : false,
      qrCode: null
    };

    res.json({ success: true, status });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.sendBroadcast = async (req, res) => {
  try {
    const { message, employeeIds } = req.body;
    
    if (!whatsappService.isReady) {
      return res.status(400).json({ 
        success: false, 
        error: 'WhatsApp no está conectado' 
      });
    }

    let employees;
    if (employeeIds && employeeIds.length > 0) {
      employees = await Employee.findAll({
        where: { 
          id: employeeIds,
          active: true 
        }
      });
    } else {
      employees = await Employee.findAll({
        where: { active: true }
      });
    }

    const results = [];
    for (const employee of employees) {
      try {
        await whatsappService.sendMessage(employee.phone, message);
        results.push({
          employee: employee.name,
          phone: employee.phone,
          status: 'success'
        });
      } catch (error) {
        results.push({
          employee: employee.name,
          phone: employee.phone,
          status: 'error',
          error: error.message
        });
      }
    }

    res.json({ 
      success: true, 
      message: 'Mensajes enviados',
      results 
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.sendTestMessage = async (req, res) => {
  try {
    const { phone, message } = req.body;
    
    if (!whatsappService.isReady) {
      return res.status(400).json({ 
        success: false, 
        error: 'WhatsApp no está conectado' 
      });
    }

    await whatsappService.sendMessage(phone, message || '🤖 Mensaje de prueba del sistema de asistencia');

    res.json({ 
      success: true, 
      message: 'Mensaje de prueba enviado' 
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.getChatHistory = async (req, res) => {
  try {
    // Esta función sería para obtener historial de chats (requiere configuración adicional)
    res.json({ 
      success: true, 
      message: 'Funcionalidad en desarrollo' 
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};