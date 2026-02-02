const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const sqlite3 = require('sqlite3').verbose()
const fs = require('fs')

// Dados do BD
const dbPath = path.join(app.getPath('userData'), 'contabilWeb.db')
const db = new sqlite3.Database(dbPath)

function initDB() {
  db.serialize(() => {
    db.get("PRAGMA foreign_keys = ON"); // Garante integridade referencial
    db.get('PRAGMA user_version', (err, row) => {
      let version = row ? row.user_version : 0;
      
      // v1: Tabelas Base
      if (version < 1) {
        db.run(`CREATE TABLE IF NOT EXISTS transactions (id INTEGER PRIMARY KEY, desc TEXT, amount REAL, date TEXT, method TEXT, status TEXT, type TEXT, cardId INTEGER, use5thDay INTEGER, category TEXT, checked INTEGER, interest_rate REAL, recurrence_id INTEGER, installment_group_id TEXT)`);
        db.run(`CREATE TABLE IF NOT EXISTS cards (id INTEGER PRIMARY KEY, name TEXT, limit_val REAL, closing INTEGER, due INTEGER)`);
        db.run(`CREATE TABLE IF NOT EXISTS recurring_expenses (id INTEGER PRIMARY KEY AUTOINCREMENT, desc TEXT, amount REAL, day INTEGER, category TEXT, active INTEGER DEFAULT 1, last_generation_date TEXT)`);
        db.run(`CREATE TABLE IF NOT EXISTS category_meta (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, type TEXT, color TEXT, icon TEXT, budget_limit REAL DEFAULT 0)`);
        db.run('PRAGMA user_version = 1');
      }
      // v2: Colunas Faltantes (Recorrência e Parcelas)
      if (version < 2) {
        try { db.run("ALTER TABLE transactions ADD COLUMN installment_group_id TEXT", () => {}); } catch(e){}
        try { db.run("ALTER TABLE recurring_expenses ADD COLUMN last_generation_date TEXT", () => {}); } catch(e){}
        db.run('PRAGMA user_version = 2');
      }
      // v3: Orçamento
      if (version < 3) {
        try { db.run("ALTER TABLE category_meta ADD COLUMN budget_limit REAL DEFAULT 0", () => {}); } catch(e){}
        db.run('PRAGMA user_version = 3');
      }
      // v4: (Pulo de versão para garantir sincronia)
      if (version < 5) {
        try { db.run("ALTER TABLE category_meta ADD COLUMN is_essential INTEGER DEFAULT 1", () => {}); } catch(e){}
        db.run('PRAGMA user_version = 5');
      }
      // v6: Datas Efetivas e Purchase ID (FASE 2 - Integridade de Dados)
      if (version < 6) {
        try { db.run("ALTER TABLE transactions ADD COLUMN effective_date TEXT", () => {}); } catch(e){}
        try { db.run("ALTER TABLE transactions ADD COLUMN purchase_id TEXT", () => {}); } catch(e){}
        db.run('PRAGMA user_version = 6');
      }
    });
  });
}

initDB();

// --- IPC HANDLERS (Comunicação Front-Back) ---
ipcMain.handle('db-get-all-transactions', async () => new Promise((resolve, reject) => db.all("SELECT * FROM transactions", (err, rows) => err ? reject(err) : resolve(rows.map(r => ({ ...r, use5thDay: !!r.use5thDay, checked: !!r.checked }))))));
ipcMain.handle('db-get-all-categories', async () => new Promise((resolve, reject) => db.all("SELECT * FROM category_meta ORDER BY name", (err, rows) => err ? reject(err) : resolve(rows))));
ipcMain.handle('db-get-all-cards', async () => new Promise((resolve, reject) => db.all("SELECT id, name, limit_val as 'limit', closing, due FROM cards", (err, rows) => err ? reject(err) : resolve(rows))));
ipcMain.handle('db-get-recurring', async () => new Promise((resolve, reject) => db.all("SELECT * FROM recurring_expenses WHERE active = 1", (err, rows) => err ? reject(err) : resolve(rows))));

// ADICIONAR CATEGORIA (Corrigido para incluir is_essential)
ipcMain.handle('db-add-category', async (event, catObj) => {
    const name = typeof catObj === 'string' ? catObj : catObj.name;
    const type = catObj.type || 'variable';
    const color = catObj.color || '#94a3b8';
    const icon = catObj.icon || 'fa-tag';
    const budget = catObj.budget_limit || 0;
    const isEssential = (catObj.is_essential === 1 || catObj.is_essential === true || catObj.is_essential === '1') ? 1 : 0;
    return new Promise((resolve, reject) => {
        db.run("INSERT OR IGNORE INTO category_meta (name, type, color, icon, budget_limit, is_essential) VALUES (?, ?, ?, ?, ?, ?)", 
            [name, type, color, icon, budget, isEssential], 
            (err) => err ? reject(err) : resolve(true)
        )
    })
})

ipcMain.handle('db-update-category', async (event, cat) => {
    return new Promise((resolve, reject) => {
        // Garante que is_essential seja sempre 0 ou 1
        const isEssential = (cat.is_essential === 1 || cat.is_essential === true || cat.is_essential === '1') ? 1 : 0;
        db.run("UPDATE category_meta SET type=?, color=?, icon=?, budget_limit=?, is_essential=? WHERE name=?", 
            [cat.type, cat.color, cat.icon, cat.budget_limit || 0, isEssential, cat.name], 
            (err) => err ? reject(err) : resolve(true)
        )
    })
})

ipcMain.handle('db-delete-category', async (event, name) => new Promise((resolve, reject) => db.run("DELETE FROM category_meta WHERE name = ?", [name], (err) => err ? reject(err) : resolve(true))));

ipcMain.handle('db-save-transaction', async (event, t) => {
  return new Promise((resolve, reject) => {
    const query = `INSERT INTO transactions (id, desc, amount, date, method, status, type, cardId, use5thDay, category, checked, interest_rate, recurrence_id, installment_group_id, effective_date, purchase_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET desc=excluded.desc, amount=excluded.amount, date=excluded.date, method=excluded.method, status=excluded.status, type=excluded.type, cardId=excluded.cardId, use5thDay=excluded.use5thDay, category=excluded.category, checked=excluded.checked, interest_rate=excluded.interest_rate, recurrence_id=excluded.recurrence_id, installment_group_id=excluded.installment_group_id, effective_date=excluded.effective_date, purchase_id=excluded.purchase_id`
    db.run(query, [t.id, t.desc, t.amount, t.date, t.method, t.status, t.type, t.cardId, t.use5thDay?1:0, t.category, t.checked?1:0, t.interest_rate||null, t.recurrence_id||null, t.installment_group_id||null, t.effective_date||null, t.purchase_id||null], function(err) { err ? reject(err) : resolve(this.lastID || t.id); })
  })
})

ipcMain.handle('db-save-recurring', async (event, r) => new Promise((resolve, reject) => db.run(`INSERT INTO recurring_expenses (id, desc, amount, day, category, active, last_generation_date) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET desc=excluded.desc, amount=excluded.amount, day=excluded.day, category=excluded.category, active=excluded.active, last_generation_date=excluded.last_generation_date`, [r.id, r.desc, r.amount, r.day, r.category, r.active!==undefined?r.active:1, r.last_generation_date||null], function(err) { err ? reject(err) : resolve(this.lastID || r.id); })));
ipcMain.handle('db-delete-recurring', async (event, id) => new Promise((resolve, reject) => db.run("DELETE FROM recurring_expenses WHERE id = ?", [id], (err) => err ? reject(err) : resolve(true))));
ipcMain.handle('db-delete-transaction', async (event, id) => new Promise((resolve, reject) => db.run("DELETE FROM transactions WHERE id = ?", [id], (err) => err ? reject(err) : resolve(true))));
ipcMain.handle('db-save-card', async (event, c) => new Promise((resolve, reject) => db.run(`INSERT INTO cards (id, name, limit_val, closing, due) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, limit_val=excluded.limit_val, closing=excluded.closing, due=excluded.due`, [c.id, c.name, c.limit, c.closing, c.due], (err) => err ? reject(err) : resolve(true))));
ipcMain.handle('db-delete-card', async (event, id) => new Promise((resolve, reject) => db.run("DELETE FROM cards WHERE id = ?", [id], (err) => err ? reject(err) : resolve(true))));

// BACKUP AUTOMÁTICO (FASE 5)
ipcMain.handle('sys-save-backup', async (event, data) => {
  try {
    const backupDir = path.join(app.getPath('userData'), 'backups');
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir);
    const filePath = path.join(backupDir, `backup_auto.json`);
    fs.writeFileSync(filePath, data);
    return true;
  } catch (e) { console.error("Backup Error:", e); return false; }
});

// APAGAR TUDO (Reset Completo)
ipcMain.handle('db-nuke', async () => {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      db.run("DELETE FROM transactions");
      db.run("DELETE FROM cards");
      db.run("DELETE FROM category_meta");
      db.run("DELETE FROM recurring_expenses");
      db.run("DELETE FROM sqlite_sequence");
      resolve(true);
    })
  })
})

ipcMain.handle('db-seed', async () => resolve(true));

function createWindow () {
  const win = new BrowserWindow({ width: 1200, height: 800, webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.js') } });
  win.maximize();
  win.loadFile('index.html');
  win.setMenuBarVisibility(false);
}
app.whenReady().then(() => { createWindow(); app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() }) })
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })