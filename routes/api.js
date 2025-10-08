const express = require('express');
const router = express.Router();
const { Employee, Attendance, Settings } = require('../models');
const { Op } = require('sequelize');

// Middleware para API
const apiAuth = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  
  // En producción, validar contra base de datos o variable de entorno
  if (process.env.NODE_ENV === 'production') {
    if (!apiKey || apiKey !== process.env.API_KEY) {
      return res.status(401).json({ 
        success: false, 
        error: 'Unauthorized: Invalid API Key' 
      });
    }
  }
  
  next();
};

// Health check mejorado
router.get('/health', async (req, res) => {
  try {
    // Verificar base de datos
    await Employee.findOne({ limit: 1 });
    
    const health = {
      success: true,
      data: {
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development',
        memory: process.memoryUsage(),
        database: 'Connected'
      }
    };
    
    res.json(health);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Service Unhealthy',
      details: error.message
    });
  }
});

// Rutas de empleados
router.get('/employees', apiAuth, async (req, res) => {
  try {
    const { active, department } = req.query;
    const where = {};
    
    if (active !== undefined) {
      where.active = active === 'true';
    }
    
    if (department) {
      where.department = department;
    }

    const employees = await Employee.findAll({
      where,
      attributes: { 
        exclude: ['createdAt', 'updatedAt'] 
      },
      order: [['name', 'ASC']]
    });
    
    res.json({ 
      success: true, 
      data: employees,
      count: employees.length
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

router.get('/employees/:id', apiAuth, async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id, {
      attributes: { exclude: ['createdAt', 'updatedAt'] }
    });
    
    if (employee) {
      res.json({ success: true, data: employee });
    } else {
      res.status(404).json({ 
        success: false, 
        error: 'Employee not found' 
      });
    }
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

router.post('/employees', apiAuth, async (req, res) => {
  try {
    const employee = await Employee.create(req.body);
    res.status(201).json({ 
      success: true, 
      data: employee 
    });
  } catch (error) {
    res.status(400).json({ 
      success: false, 
      error: error.message 
    });
  }
});

router.put('/employees/:id', apiAuth, async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id);
    if (employee) {
      await employee.update(req.body);
      res.json({ success: true, data: employee });
    } else {
      res.status(404).json({ 
        success: false, 
        error: 'Employee not found' 
      });
    }
  } catch (error) {
    res.status(400).json({ 
      success: false, 
      error: error.message 
    });
  }
});

router.delete('/employees/:id', apiAuth, async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id);
    if (employee) {
      await employee.destroy();
      res.json({ 
        success: true, 
        message: 'Employee deleted successfully' 
      });
    } else {
      res.status(404).json({ 
        success: false, 
        error: 'Employee not found' 
      });
    }
  } catch (error) {
    res.status(400).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Rutas de asistencia
router.get('/attendance', apiAuth, async (req, res) => {
  try {
    const { 
      startDate, 
      endDate, 
      employeeId, 
      type, 
      page = 1, 
      limit = 100 
    } = req.query;
    
    const where = {};
    const offset = (page - 1) * limit;

    if (startDate && endDate) {
      where.timestamp = {
        [Op.between]: [new Date(startDate), new Date(endDate)]
      };
    }

    if (employeeId) {
      where.employeeId = employeeId;
    }

    if (type) {
      where.type = type;
    }

    const { count, rows: attendance } = await Attendance.findAndCountAll({
      where,
      include: [{
        model: Employee,
        attributes: ['name', 'department', 'position']
      }],
      order: [['timestamp', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    res.json({
      success: true,
      data: attendance,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Estadísticas
router.get('/stats', apiAuth, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const where = {};
    if (startDate && endDate) {
      where.timestamp = {
        [Op.between]: [new Date(startDate), new Date(endDate)]
      };
    }

    const totalEmployees = await Employee.count();
    const activeEmployees = await Employee.count({ where: { active: true } });
    
    const attendanceStats = await Attendance.findAll({
      where,
      attributes: [
        'type',
        'status',
        [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']
      ],
      group: ['type', 'status'],
      raw: true
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const todayAttendance = await Attendance.count({
      where: {
        timestamp: { [Op.gte]: today }
      }
    });

    // Empleados sin check-in hoy
    const employeesWithoutCheckIn = await Employee.findAll({
      where: { active: true },
      include: [{
        model: Attendance,
        as: 'todayCheckIn',
        required: false,
        where: {
          timestamp: { [Op.gte]: today }
        }
      }]
    });

    const pendingCheckIns = employeesWithoutCheckIn.filter(emp => 
      !emp.todayCheckIn || emp.todayCheckIn.length === 0
    ).length;

    res.json({
      success: true,
      data: {
        employees: {
          total: totalEmployees,
          active: activeEmployees,
          pendingCheckIns: pendingCheckIns
        },
        attendance: {
          today: todayAttendance,
          breakdown: attendanceStats
        }
      }
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Registro manual de asistencia vía API
router.post('/attendance', apiAuth, async (req, res) => {
  try {
    const { employeeId, type, timestamp, latitude, longitude, notes } = req.body;
    
    const employee = await Employee.findOne({ 
      where: { employeeId } 
    });
    
    if (!employee) {
      return res.status(404).json({ 
        success: false, 
        error: 'Employee not found' 
      });
    }

    const attendance = await Attendance.create({
      employeeId,
      type,
      timestamp: timestamp || new Date(),
      latitude: latitude || employee.latitude,
      longitude: longitude || employee.longitude,
      locationAddress: 'API Registration',
      status: 'on_time',
      notes: notes || 'Registro via API'
    });

    // Emitir evento en tiempo real si está disponible
    if (req.io) {
      req.io.emit('attendanceUpdated', { 
        action: 'api', 
        attendance: {
          ...attendance.toJSON(),
          Employee: employee
        }
      });
    }

    res.json({ 
      success: true, 
      data: attendance 
    });
  } catch (error) {
    res.status(400).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Configuración
router.get('/settings', apiAuth, async (req, res) => {
  try {
    const settings = await Settings.findAll({
      where: { isPublic: true },
      attributes: ['key', 'value', 'type']
    });

    const config = {};
    settings.forEach(setting => {
      config[setting.key] = Settings.parseValue(setting.value, setting.type);
    });

    res.json({ 
      success: true, 
      data: config 
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

module.exports = router;