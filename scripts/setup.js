#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { exec } = require('child_process');
const { promisify } = require('util');

const execAsync = promisify(exec);
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const questions = [
  {
    question: '¿En qué puerto quieres que corra la aplicación? (3000): ',
    key: 'PORT',
    default: '3000'
  },
  {
    question: '¿Cuál es el nombre de tu empresa?: ',
    key: 'COMPANY_NAME',
    default: 'Mi Empresa'
  },
  {
    question: '¿Quieres habilitar el modo desarrollo? (s/n): ',
    key: 'NODE_ENV',
    default: 'development',
    transform: (answer) => answer.toLowerCase() === 's' ? 'development' : 'production'
  },
  {
    question: '¿Clave secreta para sesiones (min 32 caracteres)?: ',
    key: 'SESSION_SECRET',
    default: require('crypto').randomBytes(32).toString('hex')
  },
  {
    question: '¿Clave para API (opcional)?: ',
    key: 'API_KEY',
    default: require('crypto').randomBytes(16).toString('hex')
  },
  {
    question: '¿Clave para webhooks (opcional)?: ',
    key: 'WEBHOOK_SECRET',
    default: require('crypto').randomBytes(16).toString('hex')
  }
];

async function setup() {
  console.log('🚀 Configuración inicial del Reloj Checador WhatsApp\n');
  console.log('Este script te guiará en la configuración inicial del sistema.\n');

  const answers = {};

  for (const q of questions) {
    const answer = await askQuestion(q.question);
    answers[q.key] = q.transform ? q.transform(answer) : (answer || q.default);
  }

  // Crear archivo .env
  const envContent = Object.entries(answers)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n') + '\n\n# Configuración adicional\nWHATSAPP_SESSION_PATH=./whatsapp-sessions\nDB_PATH=./database/attendance.db\nTIMEZONE=America/Mexico_City';

  fs.writeFileSync('.env', envContent);
  console.log('\n✅ Archivo .env creado exitosamente');

  // Crear estructura de directorios
  const directories = [
    'database',
    'whatsapp-sessions',
    'whatsapp-backups',
    'logs',
    'backups',
    'public/images'
  ];

  directories.forEach(dir => {
    const dirPath = path.join(__dirname, '..', dir);
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
      console.log(`✅ Directorio creado: ${dir}`);
    }
  });

  console.log('✅ Estructura de directorios creada');

  // Preguntar por inicialización de base de datos
  const initDB = await askQuestion('\n¿Quieres inicializar la base de datos con datos de ejemplo? (s/n): ');
  
  if (initDB.toLowerCase() === 's') {
    console.log('📝 Inicializando base de datos...');
    try {
      const initDB = require('./initDB');
      await initDB();
      console.log('✅ Base de datos inicializada con datos de ejemplo');
    } catch (error) {
      console.error('❌ Error inicializando base de datos:', error);
    }
  }

  // Instalar dependencias si no existe node_modules
  if (!fs.existsSync('node_modules')) {
    console.log('\n📦 Instalando dependencias...');
    try {
      await execAsync('npm install');
      console.log('✅ Dependencias instaladas');
    } catch (error) {
      console.error('❌ Error instalando dependencias:', error);
    }
  }

  console.log('\n🎉 Configuración completada!');
  console.log('\n📋 Próximos pasos:');
  console.log('1. Ejecuta: npm start');
  console.log('2. Abre: http://localhost:' + answers.PORT + '/admin');
  console.log('3. Escanea el código QR con WhatsApp');
  console.log('4. ¡Comienza a usar el sistema!');
  
  rl.close();
}

function askQuestion(question) {
  return new Promise((resolve) => {
    rl.question(question, resolve);
  });
}

// Manejo de cierre graceful
process.on('SIGINT', () => {
  console.log('\n\n❌ Configuración cancelada');
  rl.close();
  process.exit(0);
});

// Ejecutar si es llamado directamente
if (require.main === module) {
  setup().catch(console.error);
}

module.exports = setup;