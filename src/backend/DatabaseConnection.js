// [FILEPATH:src/backend/DatabaseConnection.js]
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const { app } = require('electron');
const schema = require('./schema');

class DatabaseConnection {
    constructor() {
        this.db = null;
        // Usa userData para persistência correta no Electron
        this.dbPath = path.join(app.getPath('userData'), 'contabil_v3.db');
    }

    connect() {
        return new Promise((resolve, reject) => {
            this.db = new sqlite3.Database(this.dbPath, (err) => {
                if (err) {
                    console.error('Erro ao conectar no DB v3:', err);
                    reject(err);
                } else {
                    console.log('Conectado ao DB v3 em:', this.dbPath);
                    this.initSchema().then(resolve).catch(reject);
                }
            });
        });
    }

    initSchema() {
        return new Promise((resolve, reject) => {
            // Executa o schema (Criação de tabelas e Views)
            this.db.exec(schema, (err) => {
                if (err) {
                    console.error('Erro ao inicializar schema v3:', err);
                    reject(err);
                } else {
                    console.log('Schema v3 e Views de Compatibilidade carregados.');
                    resolve();
                }
            });
        });
    }

    // Método genérico para queries (substituirá o uso direto no futuro)
    run(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.run(sql, params, function (err) {
                if (err) reject(err);
                else resolve({ id: this.lastID, changes: this.changes });
            });
        });
    }

    get(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.get(sql, params, (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });
    }

    all(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    }
}

module.exports = new DatabaseConnection();