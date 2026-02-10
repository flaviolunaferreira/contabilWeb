// [FILEPATH:src/backend/services/AuditService.js]
const db = require('../DatabaseConnection');

class AuditService {
    /**
     * Regista uma ação no log de auditoria.
     * @param {string} entidade - Ex: 'transacao', 'orcamento'
     * @param {number|string} entidadeId - ID do registo afetado
     * @param {string} acao - 'CREATE', 'UPDATE', 'DELETE'
     * @param {object} detalhes - Objeto com o diff ou snapshot dos dados
     */
    async log(entidade, entidadeId, acao, detalhes = {}) {
        try {
            const jsonDetalhes = JSON.stringify(detalhes);
            await db.run(
                `INSERT INTO audit_log (entidade, entidade_id, acao, detalhes) VALUES (?, ?, ?, ?)`,
                [entidade, entidadeId, acao, jsonDetalhes]
            );
            console.log(`[AUDIT] ${acao} em ${entidade} #${entidadeId}`);
        } catch (error) {
            console.error('[AUDIT ERROR] Falha ao gravar log:', error);
        }
    }

    /**
     * Recupera o histórico de logs.
     * @param {number} limite - Quantidade máxima de registos (padrão 100)
     */
    async getLogs(limite = 100) {
        return await db.all(`SELECT * FROM audit_log ORDER BY timestamp DESC LIMIT ?`, [limite]);
    }

    /**
     * Verifica integridade básica (ex: transações órfãs de categoria).
     * Retorna um relatório de inconsistências.
     */
    async verificarIntegridade() {
        const orfas = await db.all(`
            SELECT t.id, t.descricao 
            FROM transacoes t 
            LEFT JOIN categorias c ON t.categoria_id = c.id 
            WHERE t.categoria_id IS NOT NULL AND c.id IS NULL
        `);
        
        return {
            transacoes_orfas: orfas,
            status: orfas.length === 0 ? 'OK' : 'ATENCAO'
        };
    }
}

module.exports = new AuditService();