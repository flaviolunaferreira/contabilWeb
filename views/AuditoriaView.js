// [FILEPATH:views/AuditoriaView.js]
export default class AuditoriaView {
    static async render(container, { store, app }) {
        if (!container) return;
        
        const tbody = document.getElementById('audit-log-table');
        if (!tbody) return;

        tbody.innerHTML = '<tr><td colspan="4" class="p-4 text-center text-slate-400">Carregando logs de auditoria...</td></tr>';

        try {
            // Chama a API V3 (AuditService)
            const logs = await window.api.audit.listar(100);
            
            if (!logs || logs.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" class="p-8 text-center text-slate-400 italic">Nenhum registro de auditoria encontrado ainda.</td></tr>';
                return;
            }

            tbody.innerHTML = logs.map(log => {
                const data = new Date(log.timestamp).toLocaleString('pt-BR');
                let acaoClass = 'text-slate-600';
                
                if (log.acao === 'CREATE') acaoClass = 'text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded';
                if (log.acao === 'DELETE') acaoClass = 'text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded';
                if (log.acao === 'UPDATE') acaoClass = 'text-amber-600 font-bold bg-amber-50 px-2 py-0.5 rounded';

                // Formatação simples do JSON de detalhes
                let detalhesStr = log.detalhes;
                try {
                    const obj = JSON.parse(log.detalhes);
                    // Cria badges para cada campo alterado
                    detalhesStr = Object.entries(obj)
                        .map(([k, v]) => `<span class="inline-block text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded mr-1 border border-slate-200"><b>${k}:</b> ${v}</span>`)
                        .join('');
                } catch (e) {
                    // Se não for JSON, mostra texto puro truncado
                    if (detalhesStr && detalhesStr.length > 50) detalhesStr = detalhesStr.substring(0, 50) + '...';
                }

                return `
                <tr class="border-b border-slate-50 hover:bg-slate-50 transition">
                    <td class="p-3 text-xs text-slate-500 font-mono whitespace-nowrap">${data}</td>
                    <td class="p-3 text-xs"><span class="${acaoClass}">${log.acao}</span></td>
                    <td class="p-3 text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-2">
                        ${log.entidade} <span class="text-slate-400 font-normal">#${log.entidade_id}</span>
                    </td>
                    <td class="p-3 text-xs text-slate-600 leading-relaxed">${detalhesStr || '-'}</td>
                </tr>`;
            }).join('');

        } catch (error) {
            console.error(error);
            tbody.innerHTML = `<tr><td colspan="4" class="p-4 text-center text-rose-500 bg-rose-50 rounded-lg">Erro ao carregar auditoria: ${error.message}</td></tr>`;
        }
    }

    static async verificarIntegridade() {
        const btn = document.querySelector('button[onclick="AuditoriaView.verificarIntegridade()"]');
        const originalText = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Verificando...';
        btn.disabled = true;

        try {
            const resultado = await window.api.audit.integridade();
            
            if (resultado.status === 'OK') {
                alert("✅ Integridade do Banco de Dados V3: 100% OK.\n\nNão foram encontradas transações órfãs ou dados corrompidos na migração.");
            } else {
                alert(`⚠️ Atenção! Encontradas inconsistências:\n\nTransações Órfãs: ${resultado.transacoes_orfas.length}\n\nIsso significa que existem transações apontando para categorias que não existem mais. O sistema de auditoria registrou isso.`);
            }
        } catch (e) {
            alert("Erro ao verificar integridade: " + e.message);
        } finally {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    }
}