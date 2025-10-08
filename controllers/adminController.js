const { Employee, Attendance, Settings } = require('../models');
const { Op } = require('sequelize');
const moment = require('moment');

exports.getDashboard = async (req, res) => {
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

    // Obtener empleados con entrada pendiente
    const employeesWithPendingCheckIn = await Employee.findAll({
      where: { active: true },
      include: [{
        model: Attendance,
        as: 'todayCheckIn',
        required: false,
        where: {
          type: 'checkin',
          timestamp: { [Op.gte]: today }
        }
      }]
    });

    const pendingCheckIns = employeesWithPendingCheckIn.filter(emp => !emp.todayCheckIn || emp.todayCheckIn.length === 0).length;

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
    
    const weeklyData = await Attendance.findAll({
      where: {
        timestamp: { [Op.gte]: weekStart }
      },
      attributes: [
        'type',
        [sequelize.fn('DATE', sequelize.col('timestamp')), 'date'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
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
      weeklyData,
      moment
    });
  } catch (error) {
    console.error('Error loading dashboard:', error);
    res.status(500).render('error', { error: 'Error loading dashboard' });
  }
};

exports.getEmployees = async (req, res) => {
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
    res.status(500).render('error', { error: 'Error loading employees' });
  }
};

exports.getEmployeeDetail = async (req, res) => {
  try {
    const { id } = req.params;
    
    const employee = await Employee.findByPk(id);
    if (!employee) {
      return res.status(404).render('error', { error: 'Empleado no encontrado' });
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
    res.status(500).render('error', { error: 'Error loading employee details' });
  }
};

exports.createEmployee = async (req, res) => {
  try {
    const employee = await Employee.create(req.body);
    req.io.emit('employeeUpdated', { action: 'created', employee });
    res.json({ success: true, employee });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

exports.updateEmployee = async (req, res) => {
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
};

exports.deleteEmployee = async (req, res) => {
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
};

exports.bulkAction = async (req, res) => {
  try {
    const { action, employeeIds } = req.body;
    
    if (action === 'activate') {
      await Employee.update({ active: true }, { 
        where: { id: employeeIds } 
      });
    } else if (action === 'deactivate') {
      await Employee.update({ active: false }, { 
        where: { id: employeeIds } 
      });
    } else if (action === 'delete') {
      await Employee.destroy({ 
        where: { id: employeeIds } 
      });
    }

    req.io.emit('employeeUpdated', { action: 'bulkUpdate' });
    res.json({ success: true, message: 'Bulk action completed' });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};