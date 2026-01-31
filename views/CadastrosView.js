// View Cadastros
import Tabs from '../components/Tabs.js';



function renderDespesasFixas(content, store, app) {
  content.innerHTML = `
    <h3 class="font-bold text-lg mb-2">Despesas Fixas</h3>
    <form id="form-add-recurring" class="flex flex-wrap gap-2 items-end mb-4">
      <input id="rec-desc" class="p-2 border rounded w-40" placeholder="Descrição" required>
      <input id="rec-amount" class="p-2 border rounded w-28" placeholder="Valor" type="number" step="0.01" required>
      <input id="rec-day" class="p-2 border rounded w-20" placeholder="Dia" type="number" min="1" max="31" required>
      <select id="rec-category" class="p-2 border rounded w-40" required></select>
      <button type="submit" class="bg-emerald-600 text-white px-4 py-2 rounded">Adicionar</button>
    </form>
    <div id="config-recurring-list" class="space-y-2"></div>
  `;
  // Popular select de categorias
  const catSelect = content.querySelector('#rec-category');
  if (catSelect) {
    catSelect.innerHTML = '<option value="" disabled selected>Categoria</option>' +
      store.categories.filter(c => c.type === 'fixed' || c.type === 'variable').map(c => `<option value="${c.name}">${c.name}</option>`).join('');
  }
  // Renderizar lista de despesas fixas do mês atual
  const recList = content.querySelector('#config-recurring-list');
  if (recList) {
    if (!store.recurrences || store.recurrences.length === 0) {
      recList.innerHTML = `<p class="text-slate-400 text-sm italic">Nenhuma despesa fixa cadastrada. Adicione aluguel, luz, internet, etc.</p>`;
    } else {
      recList.innerHTML = store.recurrences.map(r => `
        <div class="flex justify-between items-center p-3 bg-white border border-slate-100 rounded-lg">
          <div>
            <p class="font-bold text-slate-800">${r.desc}</p>
            <p class="text-xs text-slate-500">Todo dia ${r.day} • ${app.fmt(r.amount)} • <span class="uppercase font-bold text-[10px] bg-slate-100 px-1 rounded">${r.category}</span></p>
          </div>
          <button onclick="Store.deleteRecurring(${r.id})" class="text-rose-400 hover:text-rose-600 transition" title="Parar Recorrência"><i class="fas fa-trash"></i></button>
        </div>
      `).join('');
    }
  }
  // Handler para submit
  content.querySelector('#form-add-recurring').onsubmit = async (e) => {
    e.preventDefault();
    await app.addRecurring();
    CadastrosView.forceRerender(store, app);
  };
}



function renderCategorias(content, store, app) {
  content.innerHTML = `
    <h3 class="font-bold text-lg mb-2">Categorias</h3>
    <form id="form-add-category" class="flex flex-wrap gap-2 items-end mb-4">
      <input id="cat-manage-name" class="p-2 border rounded w-40" placeholder="Nome da categoria" required>
      <select id="cat-manage-type" class="p-2 border rounded w-32">
        <option value="fixed">Despesa Fixa</option>
        <option value="variable">Despesa Variável</option>
        <option value="investment">Investimento</option>
        <option value="asset">Bens/Patrimônio</option>
      </select>
      <input id="cat-manage-color" class="p-2 border rounded w-24" type="color" value="#3b82f6" title="Cor">
      <input id="cat-manage-budget" class="p-2 border rounded w-24" type="number" placeholder="Teto (opcional)">
      <label class="flex items-center gap-2 text-xs font-bold text-slate-600">
        <input id="cat-manage-essential" type="checkbox" class="accent-emerald-600" checked>
        Categoria Essencial?
      </label>
      <button type="submit" class="bg-emerald-600 text-white px-4 py-2 rounded">Adicionar</button>
    </form>
    <div id="config-cat-list" class="space-y-2"></div>
  `;
  // Renderizar lista de categorias
  const catList = content.querySelector('#config-cat-list');
  if (catList) {
    const translateType = {
      'fixed': 'Despesa Fixa',
      'variable': 'Despesa Variável',
      'investment': 'Investimento',
      'asset': 'Bens/Patrimônio'
    };
    catList.innerHTML = store.categories.map(c => `
      <div class="flex items-center justify-between p-3 border-b border-slate-100 last:border-0 hover:bg-slate-50">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-lg shadow-sm flex items-center justify-center text-white" style="background-color: ${c.color}">
            <i class="fas ${c.icon || 'fa-tag'}"></i>
          </div>
          <div>
            <p class="font-bold text-slate-800 text-sm">${c.name}</p>
            <p class="text-[10px] text-slate-500 uppercase font-bold">${translateType[c.type] || c.type}</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
             <div class="flex flex-col items-end mr-2">
                <span class="text-[9px] font-bold text-slate-400 uppercase">Teto</span>
                <input type="number" value="${c.budget_limit || ''}" placeholder="∞" 
                    class="w-20 p-1 text-xs border border-slate-200 rounded focus:border-indigo-500 text-right font-bold text-slate-700" 
                    onchange="Store.updateCategoryBudget('${c.name}', this.value)" title="Definir Teto de Gastos (0 = Sem Limite)">
             </div>
            <button onclick="Store.deleteCategory('${c.name}').then(() => CadastrosView.forceRerender(Store, App))" class="text-rose-400 hover:text-rose-600 transition w-8">
                <i class="fas fa-trash"></i>
            </button>
        </div>
      </div>
    `).join('');
  }
  // Handler para submit
  content.querySelector('#form-add-category').onsubmit = async (e) => {
    e.preventDefault();
    await app.addCategoryFromConfig();
    CadastrosView.forceRerender(store, app);
  };
}


export default class CadastrosView {
  static render(container, {store, app}) {
    container.innerHTML = `<div id="cadastros-tabs"></div>`;
    const tabs = new Tabs({
      despesasFixas: {
        label: 'Despesas Fixas',
        render: (content) => renderDespesasFixas(content, store, app)
      },
      categorias: {
        label: 'Categorias',
        render: (content) => renderCategorias(content, store, app)
      }
    }, 'cadastros-tabs');
    // Expor para atualização forçada
    CadastrosView._tabs = tabs;
    tabs.render();
  }

  // Força re-render das abas (usado após add/remove)
  static forceRerender(store, app) {
    if (CadastrosView._tabs) {
      CadastrosView._tabs.tabs.despesasFixas.render = (content) => renderDespesasFixas(content, store, app);
      CadastrosView._tabs.tabs.categorias.render = (content) => renderCategorias(content, store, app);
      CadastrosView._tabs.render();
    }
  }
}
