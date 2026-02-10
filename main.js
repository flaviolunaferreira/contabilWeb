// [FILEPATH:main.js]
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

// Imports do Backend V3
const dbV3 = require('./src/backend/DatabaseConnection');
const Migrator = require('./src/backend/Migrator');
const registerHandlers = require('./src/backend/ipcHandlers');
const BackupService = require('./src/backend/services/BackupService');

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
    icon: path.join(__dirname, 'assets/icon.png')
  });

  win.loadFile('index.html');
  // win.webContents.openDevTools(); // Descomente para debug
}

app.whenReady().then(async () => {
  try {
    console.log("=== INICIALIZANDO CONTABILWEB V3 ===");
    
    // 1. Conectar ao Banco V3 (Cria schema se não existir)
    await dbV3.connect();

    // 2. Rodar Migração (Se existir banco legado e v3 estiver vazio)
    await Migrator.run();

    // 3. Registrar Handlers IPC (API Nova e Shim Legado)
    registerHandlers();

    // 4. Backup Automático Diário
    await BackupService.criarBackup('auto');

    // 5. Criar Janela
    createWindow();

    console.log("=== SISTEMA PRONTO ===");

  } catch (error) {
    console.error("ERRO FATAL NA INICIALIZAÇÃO:", error);
    process.exit(1);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});