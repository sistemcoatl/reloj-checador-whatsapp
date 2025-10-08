const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const bodyParser = require('body-parser');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

// Importar configuraciones y servicios
const database = require('./config/database');
const whatsappService = require('./services/whatsappService');
const autoBootService = require('./services/autoBootService');

// Importar rutas
const adminRoutes = require('./routes/admin');
const apiRoutes = require('./routes/api');
const webhookRoutes = require('./routes/webhook');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Configuración de seguridad
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "ws:", "wss:"]
    }
  }
}));
app.use(cors());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 100 // límite de 100 requests por ventana
});
app.use(limiter);

// Configuración de vistas
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middlewares
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Compartir io con las rutas
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Rutas
app.use('/admin', adminRoutes);
app.use('/api', apiRoutes);
app.use('/webhook', webhookRoutes);

// Ruta principal
app.get('/', (req, res) => {
  res.redirect('/admin/dashboard');
});

// Ruta de health check para servidores
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// Manejo de errores 404
app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Página No Encontrada',
    error: 'La página que buscas no existe.'
  });
});

// Manejo de errores global
app.use((error, req, res, next) => {
  console.error('Error global:', error);
  res.status(500).render('error', {
    title: 'Error del Servidor',
    error: process.env.NODE_ENV === 'development' ? error.message : 'Ha ocurrido un error inesperado.'
  });
});

// Inicialización
const initApp = async () => {
  try {
    // Sincronizar base de datos
    const { sequelize } = require('./models');
    await sequelize.sync({ force: false });
    console.log('✅ Base de datos sincronizada');
    
    // Iniciar servicios
    await whatsappService.initialize();
    await autoBootService.start();
    
    const PORT = process.env.PORT || 3000;
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Servidor ejecutándose en puerto ${PORT}`);
      console.log(`📊 Panel de administración: http://localhost:${PORT}/admin`);
      console.log(`❤️  Health check: http://localhost:${PORT}/health`);
    });
  } catch (error) {
    console.error('❌ Error al iniciar la aplicación:', error);
    process.exit(1);
  }
};

// Manejo de cierre graceful
process.on('SIGINT', async () => {
  console.log('🛑 Cerrando aplicación...');
  await whatsappService.destroy();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('🛑 Cerrando aplicación (SIGTERM)...');
  await whatsappService.destroy();
  process.exit(0);
});

initApp();