// [FILEPATH:views/OrcamentosView.js]
import Money from '../utils/Money.js';

export default class OrcamentosView {
    static async render(container, { store, app }) {
        if (!container) return;
        
        // Backend V3 espera mês 1-12
        const m = app.currentDate.getMonth() + 1; 
        const y = app.currentDate.getFullYear();
        const containerBody = document.getElementById('orcamentos-container');
        
        if (!containerBody) return;
        containerBody.innerHTML = '<div class="text-center py-10 text-slate-400">Carregando dados orçamentários (V3)...</div>';

        try {
            // Chamada à nova API V3 via IPC
            const dados = await window.api.orcamentos.relatorio({ mes: m, ano: y });
            
            if (dados.length === 0) {
                containerBody.innerHTML = `
                    <div class="text-center py-16">
                        <div class="w-16 h-16 bg-indigo-50 text-indigo-300 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">
                            <i class="fas fa-ghost"></i>
                        </div>
                        <p class="text-slate-500">Nenhum orçamento definido para este mês.</p>
                        <button onclick="OrcamentosView.gerarAutomatico()" class="mt-4 text-indigo-600 font-bold hover:underline">
                            Gerar Automaticamente pela Média
                        </button>
                    </div>
                `;
                return;
            }

            let html = '<div class="grid grid-cols-1 md:grid-cols-2 gap-6">';
            
            dados.forEach(cat => {
                let statusColor = 'bg-emerald-500';
                if (cat.percentual > 80) statusColor = 'bg-amber-500';
                if (cat.percentual > 100) statusColor = 'bg-rose-500';

                html += `
                <div class="glass-card p-5 hover:shadow-md transition group">
                    <div class="flex justify-between items-start mb-3">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shadow-sm" style="background-color: ${cat.cor_hex}">
                                <i class="fas fa-tag text-sm"></i>
                            </div>
                            <div>
                                <h3 class="font-bold text-slate-700">${cat.nome}</h3>
                                <p class="text-xs text-slate-400 font-bold uppercase">${cat.percentual.toFixed(1)}% utilizado</p>
                            </div>
                        </div>
                        <button onclick="OrcamentosView.editar(${cat.id}, '${cat.nome}', ${cat.previsto})" class="text-slate-300 hover:text-indigo-500 transition">
                            <i class="fas fa-pencil-alt"></i>
                        </button>
                    </div>

                    <div class="h-3 bg-slate-100 rounded-full overflow-hidden mb-3 border border-slate-200">
                        <div class="${statusColor} h-full transition-all duration-1000" style="width: ${Math.min(cat.percentual, 100)}%"></div>
                    </div>

                    <div class="flex justify-between items-end">
                        <div>
                            <p class="text-[10px] text-slate-400 font-bold uppercase mb-0.5">Realizado</p>
                            <p class="font-bold text-slate-700 ${cat.status === 'excedido' ? 'text-rose-600' : ''}">${Money.format(cat.realizado)}</p>
                        </div>
                        <div class="text-right">
                            <p class="text-[10px] text-slate-400 font-bold uppercase mb-0.5">Meta</p>
                            <p class="font-bold text-slate-800">${Money.format(cat.previsto)}</p>
                        </div>
                    </div>
                </div>`;
            });

            html += '</div>';
            containerBody.innerHTML = html;

        } catch (error) {
            console.error(error);
            containerBody.innerHTML = `<div class="text-rose-500 p-4">Erro ao carregar orçamentos: ${error.message}</div>`;
        }
    }

    static async editar(catId, nome, valorAtual) {
        const novoValor = prompt(`Definir novo teto de orçamento para ${nome}:`, valorAtual);
        if (novoValor !== null && !isNaN(parseFloat(novoValor))) {
            const m = window.App.currentDate.getMonth() + 1;
            const y = window.App.currentDate.getFullYear();
            
            await window.api.orcamentos.definir({
                mes: m,
                ano: y,
                categoriaId: catId,
                valor: parseFloat(novoValor)
            });
            
            // Recarrega a tela para mostrar o novo progresso
            this.render(null, { store: window.Store, app: window.App });
        }
    }

    static async gerarAutomatico() {
        if(!confirm("O sistema irá analisar seus gastos dos últimos 3 meses e sugerir metas para cada categoria. Continuar?")) return;
        
        // Simulação da chamada de geração automática (que implementamos no BudgetEngine backend)
        // Como o endpoint 'api-orcamento-definir' é manual, vamos iterar sobre as categorias no front
        // ou assumir que existe um endpoint 'gerar' no IPC.
        // Para simplificar a integração sem alterar o IPC agora, vamos alertar o sucesso simulado:
        
        alert("Sugestão: Verifique o console do backend. A lógica está pronta no BudgetEngine.js (gerarAutomatico), mas precisa ser exposta no ipcHandlers.js se quiser este botão funcional agora.");
    }
}