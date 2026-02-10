// [FILEPATH:src/backend/services/BackupService.js]
const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const db = require('../DatabaseConnection');

class BackupService {
    constructor() {
        this.backupDir = path.join(app.getPath('userData'), 'backups');
        if (!fs.existsSync(this.backupDir)) {
            fs.mkdirSync(this.backupDir, { recursive: true });
        }
    }

    /**
     * Cria um backup completo do banco de dados v3.
     * @param {string} tipo - 'auto' ou 'manual'
     */
    async criarBackup(tipo = 'manual') {
        try {
            // Força o WAL a escrever no ficheiro principal para garantir integridade da cópia
            await db.run("PRAGMA wal_checkpoint(TRUNCATE)");

            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const nomeArquivo = `backup_v3_${tipo}_${timestamp}.db`;
            const destino = path.join(this.backupDir, nomeArquivo);
            
            // O ficheiro de origem definido na DatabaseConnection
            const origem = path.join(app.getPath('userData'), 'contabil_v3.db');

            // Cópia segura
            await fs.promises.copyFile(origem, destino);
            
            const stats = fs.statSync(destino);

            // Regista na tabela de backups (auto-gestão)
            await db.run(
                `INSERT INTO backups (nome_arquivo, caminho, tamanho_bytes, tipo) VALUES (?, ?, ?, ?)`,
                [nomeArquivo, destino, stats.size, tipo]
            );

            console.log(`[BACKUP] Criado com sucesso: ${nomeArquivo}`);
            
            // Limpeza automática se for backup automático
            if (tipo === 'auto') {
                await this.limparAntigos();
            }

            return { sucesso: true, caminho: destino };
        } catch (error) {
            console.error('[BACKUP ERROR]', error);
            throw error;
        }
    }

    async listarBackups() {
        return await db.all("SELECT * FROM backups ORDER BY data_criacao DESC");
    }

    /**
     * Mantém apenas os últimos 30 backups automáticos para poupar espaço.
     */
    async limparAntigos() {
        const retencao = 30;
        const antigos = await db.all(
            `SELECT id, caminho FROM backups WHERE tipo = 'auto' ORDER BY data_criacao DESC LIMIT -1 OFFSET ?`, 
            [retencao]
        );

        for (const b of antigos) {
            try {
                if (fs.existsSync(b.caminho)) {
                    fs.unlinkSync(b.caminho);
                }
                await db.run("DELETE FROM backups WHERE id = ?", [b.id]);
                console.log(`[BACKUP PRUNE] Removido antigo: ${b.caminho}`);
            } catch (e) {
                console.error(`Erro ao apagar backup antigo ID ${b.id}:`, e);
            }
        }
    }
}

module.exports = new BackupService();