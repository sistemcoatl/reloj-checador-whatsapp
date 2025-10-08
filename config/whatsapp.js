module.exports = {
  // Configuración de WhatsApp Web
  clientConfig: {
    authStrategy: 'local',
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
  },
  
  // Configuración de sesión
  sessionConfig: {
    sessionPath: process.env.WHATSAPP_SESSION_PATH || './whatsapp-sessions',
    backupPath: './whatsapp-backups'
  },
  
  // Configuración de mensajes
  messages: {
    welcome: `🤖 *SISTEMA DE ASISTENCIA*\n\nComandos disponibles:\n• *entrada* - Registrar entrada\n• *salida* - Registrar salida\n• *estado* - Ver tu estado\n• *ayuda* - Mostrar ayuda`,
    help: `🤖 *COMANDOS DISPONIBLES:*\n\n*entrada* - Registrar entrada\n*salida* - Registrar salida\n*estado* - Ver tu estado hoy\n*ayuda* - Mostrar esta ayuda`,
    unauthorized: '❌ No estás registrado en el sistema. Contacta al administrador.',
    inactive: '❌ Tu cuenta está desactivada. Contacta al administrador.',
    unknown: '❌ Comando no reconocido. Usa *ayuda* para ver opciones.'
  },
  
  // Configuración de reintentos
  retryConfig: {
    maxRetries: 3,
    retryDelay: 5000
  }
};