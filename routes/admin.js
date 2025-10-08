const express = require('express');
const router = express.Router();
const { Employee, Attendance, Settings } = require('../models');
const { Op } = require('sequelize');
const moment = require('moment');

// Middleware de autenticación básico
const authenticate = (req, res, next) => {
  // En una aplicación real, aquí implementarías JWT o sesiones
  // Por ahora, acceso libre para el demo
  next();
};

// Dashboard
router.get('/dashboard', authenticate, async (req, res) => {
  try {
    const totalEmployees = await Employee.count();
    const activeEmployees = await Employee.count({ where: { active: true } });
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const todayCheckIns = await Attendance.count({
      where: {
        type: 'checkin',
        timestamp: { [Op.gte]: today }
      }
    });

    const todayCheckOuts = await Attendance.count({
      where: {
        type: 'checkout',
        timestamp: { [Op.gte]: today }
      }
    });

    // Empleados sin check-in hoy
    const employeesWithoutCheckIn = await Employee.findAll({
      where: { active: true },
      include: [{
        model: Attendance,
        as: 'todayCheckIn',
        required: false
      }]
    });

    const pendingCheckIns = employeesWithoutCheckIn.filter(emp => 
      !emp.todayCheckIn || emp.todayCheckIn.length === 0
    ).length;

    // Actividad reciente
    const recentActivities = await Attendance.findAll({
      include: [{
        model: Employee,
        attributes: ['name', 'department', 'employeeId']
      }],
      order: [['timestamp', 'DESC']],
      limit: 10
    });

    // Estadísticas semanales
    const weekStart = new Date(today);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    
    const weeklyStats = await Attendance.findAll({
      where: {
        timestamp: { [Op.gte]: weekStart }
      },
      attributes: [
        'type',
        [require('sequelize').fn('DATE', require('sequelize').col('timestamp')), 'date'],
        [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']
      ],
      group: ['type', 'date'],
      raw: true
    });

    res.render('dashboard', {
      title: 'Dashboard',
      totalEmployees,
      activeEmployees,
      todayCheckIns,
      todayCheckOuts,
      pendingCheckIns,
      recentActivities,
      weeklyStats,
      moment
    });
  } catch (error) {
    console.error('Error loading dashboard:', error);
    res.status(500).render('error', { 
      title: 'Error',
      error: 'Error loading dashboard' 
    });
  }
});

// Gestión de empleados
router.get('/employees', authenticate, async (req, res) => {
  try {
    const { department, status } = req.query;
    const where = {};
    
    if (department && department !== 'all') {
      where.department = department;
    }
    
    if (status && status !== 'all') {
      where.active = status === 'active';
    }

    const employees = await Employee.findAll({
      where,
      order: [['name', 'ASC']]
    });

    const departments = await Employee.findAll({
      attributes: ['department'],
      group: ['department'],
      raw: true
    });

    res.render('employees', {
      title: 'Gestión de Empleados',
      employees,
      departments: departments.map(d => d.department),
      filters: { department, status }
    });
  } catch (error) {
    console.error('Error loading employees:', error);
    res.status(500).render('error', { 
      title: 'Error',
      error: 'Error loading employees' 
    });
  }
});

// Detalle de empleado
router.get('/employees/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    
    const employee = await Employee.findByPk(id);
    if (!employee) {
      return res.status(404).render('error', { 
        title: 'Error',
        error: 'Empleado no encontrado' 
      });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const monthlyAttendance = await Attendance.findAll({
      where: {
        employeeId: employee.employeeId,
        timestamp: {
          [Op.gte]: new Date(today.getFullYear(), today.getMonth(), 1)
        }
      },
      order: [['timestamp', 'DESC']]
    });

    const stats = {
      totalThisMonth: monthlyAttendance.length,
      checkIns: monthlyAttendance.filter(a => a.type === 'checkin').length,
      checkOuts: monthlyAttendance.filter(a => a.type === 'checkout').length,
      lateArrivals: monthlyAttendance.filter(a => a.status === 'late').length
    };

    res.render('employee-detail', {
      title: `Detalle - ${employee.name}`,
      employee,
      monthlyAttendance,
      stats,
      moment
    });
  } catch (error) {
    console.error('Error loading employee detail:', error);
    res.status(500).render('error', { 
      title: 'Error',
      error: 'Error loading employee details' 
    });
  }
});

// Registros de asistencia
router.get('/attendance', authenticate, async (req, res) => {
  try {
    const { date, employee, type, page = 1 } = req.query;
    const limit = 50;
    const offset = (page - 1) * limit;
    
    const where = {};
    
    if (date) {
      const startDate = new Date(date);
      const endDate = new Date(date);
      endDate.setDate(endDate.getDate() + 1);
      
      where.timestamp = {
        [Op.gte]: startDate,
        [Op.lt]: endDate
      };
    }
    
    if (employee && employee !== 'all') {
      where.employeeId = employee;
    }
    
    if (type && type !== 'all') {
      where.type = type;
    }

    const { count, rows: attendance } = await Attendance.findAndCountAll({
      where,
      include: [{
        model: Employee,
        attributes: ['name', 'department', 'employeeId']
      }],
      order: [['timestamp', 'DESC']],
      limit,
      offset
    });

    const employees = await Employee.findAll({
      where: { active: true },
      order: [['name', 'ASC']]
    });

    const totalPages = Math.ceil(count / limit);

    res.render('attendance', {
      title: 'Registros de Asistencia',
      attendance,
      employees,
      filters: { date, employee, type, page: parseInt(page) },
      pagination: {
        current: parseInt(page),
        total: totalPages,
        hasPrev: page > 1,
        hasNext: page < totalPages
      },
      count,
      moment
    });
  } catch (error) {
    console.error('Error loading attendance:', error);
    res.status(500).render('error', { 
      title: 'Error',
      error: 'Error loading attendance records' 
    });
  }
});

// Estadísticas de asistencia
router.get('/attendance/stats', authenticate, async (req, res) => {
  try {
    const { startDate, endDate, department } = req.query;
    
    const where = {};
    
    if (startDate && endDate) {
      where.timestamp = {
        [Op.between]: [new Date(startDate), new Date(endDate)]
      };
    }
    
    const include = [{
      model: Employee,
      attributes: ['name', 'department']
    }];
    
    if (department && department !== 'all') {
      include[0].where = { department };
    }

    const attendance = await Attendance.findAll({
      where,
      include,
      order: [['timestamp', 'DESC']]
    });

    // Calcular estadísticas
    const stats = {
      totalRecords: attendance.length,
      checkIns: attendance.filter(a => a.type === 'checkin').length,
      checkOuts: attendance.filter(a => a.type === 'checkout').length,
      onTime: attendance.filter(a => a.status === 'on_time').length,
      late: attendance.filter(a => a.status === 'late').length,
      outsideGeofence: attendance.filter(a => a.status === 'outside_geofence').length
    };

    // Agrupar por empleado
    const employeeStats = {};
    attendance.forEach(record => {
      const empId = record.Employee.employeeId;
      if (!employeeStats[empId]) {
        employeeStats[empId] = {
          employee: record.Employee.name,
          department: record.Employee.department,
          checkIns: 0,
          checkOuts: 0,
          late: 0
        };
      }
      
      if (record.type === 'checkin') {
        employeeStats[empId].checkIns++;
        if (record.status === 'late') {
          employeeStats[empId].late++;
        }
      } else if (record.type === 'checkout') {
        employeeStats[empId].checkOuts++;
      }
    });

    res.render('attendance-stats', {
      title: 'Estadísticas de Asistencia',
      stats,
      employeeStats: Object.values(employeeStats),
      filters: { startDate, endDate, department },
      moment
    });
  } catch (error) {
    console.error('Error loading attendance stats:', error);
    res.status(500).render('error', { 
      title: 'Error',
      error: 'Error loading attendance statistics' 
    });
  }
});

// Configuración
router.get('/settings', authenticate, async (req, res) => {
  try {
    const settings = await Settings.findAll();
    const settingsObj = {};
    
    settings.forEach(setting => {
      settingsObj[setting.key] = setting.value;
    });

    res.render('settings', {
      title: 'Configuración',
      settings: settingsObj
    });
  } catch (error) {
    console.error('Error loading settings:', error);
    res.status(500).render('error', { 
      title: 'Error',
      error: 'Error loading settings' 
    });
  }
});

// API para empleados
router.post('/api/employees', authenticate, async (req, res) => {
  try {
    const employee = await Employee.create(req.body);
    req.io.emit('employeeUpdated', { action: 'created', employee });
    res.json({ success: true, employee });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/api/employees/:id', authenticate, async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id);
    if (employee) {
      await employee.update(req.body);
      req.io.emit('employeeUpdated', { action: 'updated', employee });
      res.json({ success: true, employee });
    } else {
      res.status(404).json({ success: false, error: 'Employee not found' });
    }
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/api/employees/:id', authenticate, async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id);
    if (employee) {
      await employee.destroy();
      req.io.emit('employeeUpdated', { action: 'deleted', employee });
      res.json({ success: true, message: 'Employee deleted successfully' });
    } else {
      res.status(404).json({ success: false, error: 'Employee not found' });
    }
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// API para registro manual de asistencia
router.post('/api/attendance/manual', authenticate, async (req, res) => {
  try {
    const { employeeId, type, timestamp, notes } = req.body;
    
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
      notes: notes || 'Registro manual',
      status: 'on_time',
      latitude: employee.latitude,
      longitude: employee.longitude,
      locationAddress: 'Registro manual'
    });

    req.io.emit('attendanceUpdated', { 
      action: 'manual', 
      attendance: {
        ...attendance.toJSON(),
        Employee: employee
      }
    });

    res.json({ success: true, attendance });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

module.exports = router;