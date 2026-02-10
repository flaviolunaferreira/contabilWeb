// [FILEPATH:src/backend/ipcHandlers.js]
const { ipcMain, dialog } = require('electron');
const db = require('./DatabaseConnection');
const Migrator = require('./Migrator');
const AuditService = require('./services/AuditService');
const BackupService = require('./services/BackupService');
const BudgetEngine = require('./services/BudgetEngine');
const CashFlowEngine = require('./services/CashFlowEngine');

module.exports = function registerHandlers() {
    
    // --- API V3 ---
    ipcMain.handle('api-audit-listar', async (e, limit) => await AuditService.getLogs(limit));
    ipcMain.handle('api-audit-integridade', async () => await AuditService.verificarIntegridade());
    ipcMain.handle('api-backup-criar', async (e, tipo) => await BackupService.criarBackup(tipo));
    ipcMain.handle('api-backup-listar', async () => await BackupService.listarBackups());
    
    ipcMain.handle('api-orcamento-relatorio', async (e, { mes, ano }) => await BudgetEngine.obterRelatorio(mes, ano));
    ipcMain.handle('api-orcamento-definir', async (e, { mes, ano, categoriaId, valor }) => {
        await BudgetEngine.definirOrcamento(mes, ano, categoriaId, valor);
        await AuditService.log('orcamento', `${mes}/${ano}-${categoriaId}`, 'UPDATE', { valor });
        return true;
    });

    ipcMain.handle('api-fluxo-futuro', async (e, meses) => await CashFlowEngine.calcularFluxoFuturo(meses));

    // --- IMPORTAÇÃO JSON (CORRIGIDO) ---
    ipcMain.handle('api-sistema-selecionar-arquivo', async () => {
        const result = await dialog.showOpenDialog({
            properties: ['openFile'],
            filters: [{ name: 'Backup JSON', extensions: ['json'] }]
        });
        if (result.canceled || result.filePaths.length === 0) return null;
        return result.filePaths[0];
    });

    ipcMain.handle('api-sistema-migrar-manual', async (e, path) => {
        try {
            return await Migrator.run(path);
        } catch (err) {
            return { sucesso: false, erro: err.message };
        }
    });

    // --- LEGACY SHIM (PARA MANTER A UI FUNCIONANDO) ---
    ipcMain.handle('legacy-get-transactions', async () => await db.all("SELECT * FROM transactions ORDER BY date DESC, id DESC"));
    ipcMain.handle('legacy-get-cards', async () => await db.all("SELECT * FROM cards"));
    ipcMain.handle('legacy-get-categories', async () => await db.all("SELECT * FROM category_meta"));
    ipcMain.handle('legacy-get-recurring', async () => await db.all("SELECT * FROM recurring_expenses"));

    // Legacy Writes (Mapeando volta para V3)
    ipcMain.handle('legacy-save-transaction', async (e, t) => {
        const tipo = t.type === 'income' ? 'receita' : 'despesa';
        const metodo = t.method === 'credit' ? 'credito' : (t.method === 'debit' ? 'debito' : 'dinheiro');
        const status = t.status === 'paid' ? 'pago' : 'pendente';
        
        let catId = null;
        if (t.category) {
            const cat = await db.get("SELECT id FROM categorias WHERE nome = ?", [t.category]);
            if (cat) catId = cat.id;
        }
        
        const dataEfetiva = t.effective_date || t.date;

        if (t.id) {
            await db.run(`UPDATE transacoes SET descricao=?, valor=?, data_compra=?, data_efetiva=?, tipo=?, metodo=?, status=?, cartao_id=?, categoria_id=?, categoria_nome_snapshot=?, auditado=?, id_parcelamento=?, taxa_juros_impl=? WHERE id=?`,
                [t.desc, t.amount, t.date, dataEfetiva, tipo, metodo, status, t.cardId, catId, t.category, t.checked?1:0, t.installment_group_id, t.interest_rate, t.id]);
        } else {
            await db.run(`INSERT INTO transacoes (descricao, valor, data_compra, data_efetiva, tipo, metodo, status, cartao_id, categoria_id, categoria_nome_snapshot, auditado, id_parcelamento, taxa_juros_impl) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [t.desc, t.amount, t.date, dataEfetiva, tipo, metodo, status, t.cardId, catId, t.category, t.checked?1:0, t.installment_group_id, t.interest_rate]);
        }
        return true;
    });

    ipcMain.handle('legacy-delete-transaction', async (e, id) => {
        await db.run("DELETE FROM transacoes WHERE id = ?", [id]);
        return true;
    });

    ipcMain.handle('legacy-add-category', async (e, c) => {
        const existe = await db.get("SELECT id FROM categorias WHERE nome = ?", [c.name]);
        const tipo = c.type === 'income' ? 'receita' : 'despesa';
        const fluxo = c.type === 'fixed' ? 'fixo' : 'variavel';
        if(existe) {
             await db.run(`UPDATE categorias SET tipo=?, fluxo_caixa=?, teto_orcamento=?, essencial=?, cor_hex=?, icon=? WHERE id=?`,
                [tipo, fluxo, c.budget_limit||0, c.is_essential?1:0, c.color||'#ccc', c.icon||'fa-tag', existe.id]);
        } else {
             await db.run(`INSERT INTO categorias (nome, tipo, fluxo_caixa, teto_orcamento, essencial, cor_hex, icon) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [c.name, tipo, fluxo, c.budget_limit||0, c.is_essential?1:0, c.color||'#ccc', c.icon||'fa-tag']);
        }
        return true;
    });

    ipcMain.handle('legacy-delete-category', async (e, name) => {
        await db.run("DELETE FROM categorias WHERE nome = ?", [name]);
        return true;
    });

    ipcMain.handle('legacy-save-card', async (e, c) => {
        if(c.id) await db.run("UPDATE cartoes SET nome=?, limite_total=?, dia_fechamento=?, dia_vencimento=? WHERE id=?", [c.name, c.limit, c.closing, c.due, c.id]);
        else await db.run("INSERT INTO cartoes (nome, limite_total, dia_fechamento, dia_vencimento) VALUES (?, ?, ?, ?)", [c.name, c.limit, c.closing, c.due]);
        return true;
    });

    ipcMain.handle('legacy-delete-card', async (e, id) => {
        await db.run("DELETE FROM cartoes WHERE id = ?", [id]);
        return true;
    });

    ipcMain.handle('legacy-save-recurring', async (e, r) => {
        let catId = null;
        if (r.category) {
            const cat = await db.get("SELECT id FROM categorias WHERE nome = ?", [r.category]);
            if (cat) catId = cat.id;
        }
        let exists = false;
        if (r.id) {
            const check = await db.get("SELECT id FROM recorrencias WHERE id = ?", [r.id]);
            if (check) exists = true;
        }
        if(exists) await db.run(`UPDATE recorrencias SET descricao=?, valor=?, dia_geracao=?, categoria_id=?, ultima_geracao=? WHERE id=?`, [r.desc, r.amount, r.day, catId, r.last_generation_date, r.id]);
        else await db.run(`INSERT INTO recorrencias (descricao, valor, dia_geracao, categoria_id, ultima_geracao) VALUES (?, ?, ?, ?, ?)`, [r.desc, r.amount, r.day, catId, r.last_generation_date]);
        return true;
    });

    ipcMain.handle('legacy-delete-recurring', async (e, id) => {
        await db.run("DELETE FROM recorrencias WHERE id = ?", [id]);
        return true;
    });
};