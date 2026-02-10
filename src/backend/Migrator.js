// [FILEPATH:src/backend/Migrator.js]
const fs = require('fs');
const dbV3 = require('./DatabaseConnection');
const schema = require('./schema'); // Importa o schema para garantir tabelas

class Migrator {
    
    async run(jsonPath) {
        if (!fs.existsSync(jsonPath)) {
            return { sucesso: false, erro: 'Arquivo JSON não encontrado.' };
        }

        console.log(`[MIGRATOR] Iniciando importação segura de: ${jsonPath}`);

        let data;
        try {
            const raw = fs.readFileSync(jsonPath, 'utf-8');
            data = JSON.parse(raw);
        } catch (e) {
            return { sucesso: false, erro: 'JSON inválido ou corrompido.' };
        }

        // Detecta listas
        const transactions = data.t || data.transactions || [];
        const categories = data.cat || data.categories || [];
        const cards = data.c || data.cards || [];
        const recurring = data.r || data.recurrences || [];

        try {
            // 1. GARANTIR ESTRUTURA
            // Roda o schema para recriar tabelas se não existirem
            await dbV3.initSchema(); 
            
            await dbV3.run("BEGIN TRANSACTION");

            // 2. DESATIVAR TRAVAS DE SEGURANÇA (Para evitar erro de FK)
            await dbV3.run("PRAGMA foreign_keys = OFF");

            // 3. LIMPEZA COMPLETA
            console.log("[MIGRATOR] Limpando dados antigos...");
            const tables = ['transacoes', 'recorrencias', 'orcamentos', 'metas', 'cartoes', 'categorias'];
            for(const t of tables) await dbV3.run(`DELETE FROM ${t}`);
            await dbV3.run("DELETE FROM sqlite_sequence WHERE name IN ('transacoes','recorrencias','cartoes','categorias')");

            // 4. IMPORTAR CATEGORIAS
            const catMap = new Map();
            for (const c of categories) {
                let tipo = 'despesa';
                let fluxo = 'variavel';
                if (c.type === 'income') { tipo = 'receita'; fluxo = 'variavel'; }
                else if (c.type === 'fixed') { tipo = 'despesa'; fluxo = 'fixo'; }
                else if (c.type === 'investment' || c.type === 'asset') { tipo = 'investimento'; fluxo = 'variavel'; }

                const res = await dbV3.run(
                    `INSERT INTO categorias (nome, tipo, fluxo_caixa, teto_orcamento, essencial, cor_hex, icon) 
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [c.name, tipo, fluxo, c.budget_limit || 0, c.is_essential ? 1 : 0, c.color || '#94a3b8', c.icon || 'fa-tag']
                );
                catMap.set(c.name, res.id);
            }

            // 5. IMPORTAR CARTÕES
            for (const c of cards) {
                const limite = (c.limit !== undefined) ? c.limit : (c.limit_val || 0);
                await dbV3.run(
                    `INSERT INTO cartoes (id, nome, limite_total, dia_fechamento, dia_vencimento) 
                     VALUES (?, ?, ?, ?, ?)`,
                    [c.id, c.name, limite, c.closing, c.due]
                );
            }

            // 6. IMPORTAR TRANSAÇÕES
            for (const t of transactions) {
                const tipo = t.type === 'income' ? 'receita' : 'despesa';
                
                // Mapeamento Flexível de Métodos
                let metodo = 'dinheiro';
                if (t.method === 'credit') metodo = 'credito';
                else if (t.method === 'debit') metodo = 'debito';
                else if (t.method === 'pix') metodo = 'pix';
                else if (t.method === 'money') metodo = 'dinheiro'; // Correção crítica
                
                const status = t.status === 'paid' ? 'pago' : 'pendente';
                const catId = t.category ? catMap.get(t.category) : null;
                const dataEfetiva = t.effective_date || t.date;

                await dbV3.run(
                    `INSERT INTO transacoes (
                        descricao, valor, data_compra, data_efetiva, tipo, metodo, status, 
                        cartao_id, categoria_id, categoria_nome_snapshot, 
                        auditado, id_parcelamento, taxa_juros_impl
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        t.desc, t.amount, t.date, dataEfetiva, tipo, metodo, status,
                        t.cardId || null, catId, t.category, 
                        t.checked ? 1 : 0, t.installment_group_id || null, t.interest_rate || null
                    ]
                );
            }

            // 7. IMPORTAR RECORRÊNCIAS
            for (const r of recurring) {
                const catId = r.category ? catMap.get(r.category) : null;
                await dbV3.run(
                    `INSERT INTO recorrencias (descricao, valor, dia_geracao, categoria_id, ultima_geracao, ativo)
                     VALUES (?, ?, ?, ?, ?, ?)`,
                    [r.desc, r.amount, r.day, catId, r.last_generation_date, 1]
                );
            }

            await dbV3.run("COMMIT");
            
            // Reativa Travas de Segurança
            await dbV3.run("PRAGMA foreign_keys = ON");
            
            console.log(`[MIGRATOR] Sucesso! ${transactions.length} transações importadas.`);
            return { sucesso: true, qtdTransacoes: transactions.length };

        } catch (error) {
            await dbV3.run("ROLLBACK");
            console.error("[MIGRATOR] Erro SQL:", error);
            // Reativa FKs mesmo em caso de erro
            await dbV3.run("PRAGMA foreign_keys = ON");
            return { sucesso: false, erro: error.message };
        }
    }
}

module.exports = new Migrator();