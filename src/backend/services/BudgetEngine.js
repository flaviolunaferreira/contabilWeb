// [FILEPATH:src/backend/services/BudgetEngine.js]
const db = require('../DatabaseConnection');

class BudgetEngine {
    
    /**
     * Define ou atualiza um orçamento para uma categoria num mês específico.
     */
    async definirOrcamento(mes, ano, categoriaId, valor) {
        // Upsert (Inserir ou Atualizar)
        await db.run(`
            INSERT INTO orcamentos (mes, ano, categoria_id, valor_previsto)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(mes, ano, categoria_id) 
            DO UPDATE SET valor_previsto = excluded.valor_previsto
        `, [mes, ano, categoriaId, valor]);
    }

    /**
     * Retorna o relatório Previsto vs Realizado.
     */
    async obterRelatorio(mes, ano) {
        // Formata mês para string 'MM' e ano 'YYYY' para comparar com SQLite strftime se necessário,
        // mas aqui usamos as views/tabelas v3 onde data_efetiva é YYYY-MM-DD.
        
        const mesStr = String(mes).padStart(2, '0');
        const anoStr = String(ano);
        const dataInicio = `${anoStr}-${mesStr}-01`;
        const dataFim = `${anoStr}-${mesStr}-31`; // SQLite trata dias inválidos como fim do mês na comparação de string

        const sql = `
            SELECT 
                c.id, 
                c.nome, 
                c.cor_hex,
                COALESCE(o.valor_previsto, 0) as previsto,
                COALESCE(SUM(t.valor), 0) as realizado
            FROM categorias c
            LEFT JOIN orcamentos o ON c.id = o.categoria_id AND o.mes = ? AND o.ano = ?
            LEFT JOIN transacoes t ON c.id = t.categoria_id 
                AND t.data_efetiva >= ? 
                AND t.data_efetiva <= ?
                AND t.tipo = 'despesa'
            WHERE c.tipo = 'despesa' OR c.fluxo_caixa = 'variavel'
            GROUP BY c.id, c.nome
            ORDER BY realizado DESC
        `;

        const dados = await db.all(sql, [mes, ano, dataInicio, dataFim]);
        
        // Processamento adicional (status)
        return dados.map(d => ({
            ...d,
            percentual: d.previsto > 0 ? (d.realizado / d.previsto) * 100 : 0,
            saldo: d.previsto - d.realizado,
            status: d.realizado > d.previsto ? 'excedido' : 'ok'
        }));
    }

    /**
     * Cria orçamento baseado na média dos últimos 3 meses.
     */
    async gerarAutomatico(mesAlvo, anoAlvo) {
        // Lógica simplificada: média de gastos dos últimos 3 meses
        const categorias = await db.all("SELECT id FROM categorias WHERE tipo = 'despesa'");
        
        for (const cat of categorias) {
            const media = await db.get(`
                SELECT AVG(valor) as val FROM transacoes 
                WHERE categoria_id = ? 
                AND tipo = 'despesa'
                AND data_efetiva >= date('now', '-3 months')
            `, [cat.id]);
            
            if (media && media.val > 0) {
                await this.definirOrcamento(mesAlvo, anoAlvo, cat.id, Math.ceil(media.val));
            }
        }
    }
}

module.exports = new BudgetEngine();