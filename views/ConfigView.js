// [FILEPATH:views/ConfigView.js]
export default class ConfigView {
    static render(container, { store, app }) {
        if (!container) return;

        container.innerHTML = `
        <header class="mb-8">
            <h2 class="text-3xl font-black text-slate-800 tracking-tight">Configurações</h2>
            <p class="text-slate-500 font-medium mt-1">Gerencie categorias e restaure seus dados.</p>
        </header>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
            
            <div class="glass-card p-6">
                <h3 class="font-bold text-slate-700 mb-4 flex items-center gap-2">
                    <i class="fas fa-tags text-indigo-500"></i> Gerenciar Categorias
                </h3>
                <div class="space-y-4 mb-6 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Nova Categoria</label>
                        <input type="text" id="cat-manage-name" class="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none">
                    </div>
                    <div class="grid grid-cols-2 gap-2">
                        <select id="cat-manage-type" class="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm">
                            <option value="variable">Despesa Variável</option>
                            <option value="fixed">Despesa Fixa</option>
                            <option value="income">Receita</option>
                        </select>
                        <input type="color" id="cat-manage-color" value="#6366f1" class="w-full h-10 rounded-lg bg-white p-1 cursor-pointer border border-slate-200">
                    </div>
                    <button onclick="App.addCategoryFromConfig()" class="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-sm transition">Adicionar</button>
                </div>
                <div class="max-h-60 overflow-y-auto custom-scroll pr-2">
                    <table class="w-full text-left text-sm"><tbody id="cat-manage-list" class="divide-y divide-slate-100"></tbody></table>
                </div>
            </div>

            <div class="space-y-6">
                
                <div class="glass-card p-6 border-l-4 border-emerald-500 bg-emerald-50/30">
                    <h3 class="font-bold text-slate-700 mb-2 flex items-center gap-2">
                        <i class="fas fa-file-upload text-emerald-500"></i> Restaurar Backup JSON
                    </h3>
                    <p class="text-sm text-slate-600 mb-4 text-justify">
                        Use esta opção para carregar seu arquivo <b>backup_contabil...json</b>. O sistema irá apagar os dados atuais e carregar os do arquivo.
                    </p>
                    <button id="btn-importar" onclick="ConfigView.importarManual()" class="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-200">
                        <i class="fas fa-folder-open"></i> Selecionar JSON e Importar
                    </button>
                </div>

                <div class="glass-card p-6">
                    <h3 class="font-bold text-slate-700 mb-2 flex items-center gap-2"><i class="fas fa-database text-amber-500"></i> Backup V3</h3>
                    <p class="text-xs text-slate-500 mb-2">Salva o banco de dados atual (SQLite).</p>
                    <button onclick="ConfigView.fazerBackupV3()" class="w-full py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-lg text-sm">Criar Backup Agora</button>
                </div>
            </div>
        </div>`;
        this.updateCatListOnly(store);
    }

    static updateCatListOnly(store) {
        const tbody = document.getElementById('cat-manage-list');
        if (!tbody) return;
        tbody.innerHTML = store.categories.map(c => `
            <tr>
                <td class="py-2"><div class="flex items-center gap-2"><div class="w-3 h-3 rounded-full" style="background:${c.color}"></div><span class="font-bold text-slate-700">${c.name}</span></div></td>
                <td class="py-2 text-right"><button onclick="ConfigView.deleteCategory('${c.name}')" class="text-slate-300 hover:text-rose-500"><i class="fas fa-trash"></i></button></td>
            </tr>`).join('');
    }
    
    static async deleteCategory(name) {
        if (confirm(`Excluir "${name}"?`)) { await window.Store.deleteCategory(name); this.updateCatListOnly(window.Store); }
    }

    static async fazerBackupV3() {
        try {
            const res = await window.api.backup.criar('manual');
            if(res.sucesso) alert(`Backup salvo em:\n${res.caminho}`);
        } catch(e) { alert('Erro: ' + e.message); }
    }

    static async importarManual() {
        // Verifica a API
        if (!window.api || !window.api.sistema) {
            return alert("Erro Crítico: API de sistema não carregada. Reinicie o aplicativo.");
        }

        try {
            const path = await window.api.sistema.selecionarArquivo();
            if (!path) return; // Cancelado

            if (!confirm(`Confirmar importação de:\n${path}\n\nIsso irá substituir TODOS os dados atuais.`)) return;

            const btn = document.getElementById('btn-importar');
            if (btn) {
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Importando...';
                btn.disabled = true;
            }

            const resultado = await window.api.sistema.migrarManual(path);
            
            if (resultado.sucesso) {
                alert(`Sucesso! ${resultado.qtdTransacoes} transações importadas.\nO sistema será recarregado.`);
                window.location.reload();
            } else {
                alert(`Erro na importação: ${resultado.erro}`);
                if (btn) {
                    btn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Tentar Novamente';
                    btn.disabled = false;
                }
            }

        } catch (e) {
            alert("Erro fatal: " + e.message);
            const btn = document.getElementById('btn-importar');
            if (btn) {
                btn.innerHTML = 'Erro (Tentar Novamente)';
                btn.disabled = false;
            }
        }
    }
}