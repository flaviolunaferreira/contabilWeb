// [FILEPATH:src/backend/services/CashFlowEngine.js]
const db = require('../DatabaseConnection');

class CashFlowEngine {

    /**
     * Calcula o fluxo de caixa diário para os próximos X meses.
     */
    async calcularFluxoFuturo(meses = 6) {
        // 1. Obter Saldo Atual Real (Património Líquido atual)
        const saldoAtualRes = await db.get(`
            SELECT 
                (SELECT COALESCE(SUM(valor),0) FROM transacoes WHERE tipo='receita' AND status='pago') -
                (SELECT COALESCE(SUM(valor),0) FROM transacoes WHERE tipo='despesa' AND status='pago') 
            as saldo
        `);
        let saldoAcumulado = saldoAtualRes ? saldoAtualRes.saldo : 0;

        // 2. Obter Transações Pendentes (Futuras já lançadas)
        const pendentes = await db.all(`
            SELECT data_efetiva, valor, tipo, descricao 
            FROM transacoes 
            WHERE status = 'pendente' 
            AND data_efetiva >= date('now')
            ORDER BY data_efetiva ASC
        `);

        // 3. Projetar Recorrências (que ainda não viraram transações)
        // Nota: Isto é uma simulação em memória, não grava no banco
        const recorrencias = await db.all("SELECT * FROM recorrencias WHERE ativo = 1");
        const projecoesRecorrencia = [];
        
        const hoje = new Date();
        const dataLimite = new Date();
        dataLimite.setMonth(dataLimite.getMonth() + meses);

        for (const rec of recorrencias) {
            let dataBase = new Date(hoje.getFullYear(), hoje.getMonth(), rec.dia_geracao);
            
            // Se o dia já passou neste mês, começa do próximo
            if (dataBase < hoje) {
                dataBase.setMonth(dataBase.getMonth() + 1);
            }

            while (dataBase <= dataLimite) {
                // Formata YYYY-MM-DD
                const dataIso = dataBase.toISOString().split('T')[0];
                
                projecoesRecorrencia.push({
                    data_efetiva: dataIso,
                    valor: rec.valor,
                    tipo: 'despesa', // Assumindo despesa por padrão para recorrência simples
                    descricao: `${rec.descricao} (Proj)`,
                    origem: 'recorrencia'
                });

                // Avança 1 mês
                dataBase.setMonth(dataBase.getMonth() + 1);
            }
        }

        // 4. Fundir e Ordenar
        const todosEventos = [...pendentes, ...projecoesRecorrencia];
        todosEventos.sort((a, b) => new Date(a.data_efetiva) - new Date(b.data_efetiva));

        // 5. Calcular Evolução do Saldo
        const fluxoDiario = [];
        for (const ev of todosEventos) {
            const val = ev.tipo === 'receita' ? ev.valor : -ev.valor;
            saldoAcumulado += val;
            
            fluxoDiario.push({
                data: ev.data_efetiva,
                descricao: ev.descricao,
                valor_evento: val,
                saldo_projetado: saldoAcumulado,
                origem: ev.origem || 'transacao_pendente'
            });
        }

        return fluxoDiario;
    }

    /**
     * Calcula a Reserva de Oportunidade (quanto posso gastar hoje sem ficar no vermelho no futuro).
     */
    async calcularReservaOportunidade() {
        const fluxo = await this.calcularFluxoFuturo(12); // Projeção de 1 ano
        if (fluxo.length === 0) return 0;

        // Encontra o menor saldo projetado em todo o período
        const menorSaldoFuturo = Math.min(...fluxo.map(f => f.saldo_projetado));
        
        // Se o menor saldo for positivo, essa é a folga. Se for negativo, não há reserva (déficit).
        return menorSaldoFuturo > 0 ? menorSaldoFuturo : 0;
    }
}

module.exports = new CashFlowEngine();