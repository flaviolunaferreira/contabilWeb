import Tabs from '../components/Tabs.js';

// --- GERADORES DE HTML (Para atualizar sem destruir o form) ---

function generateRecurringListHTML(store, app) {
    if (!store.recurrences || store.recurrences.length === 0) {
        return `<p class="text-slate-400 text-sm italic p-2">Nenhuma despesa fixa cadastrada.</p>`;
    }
    return store.recurrences.map(r => `
        <div class="flex justify-between items-center p-3 bg-white border border-slate-100 rounded-lg hover:shadow-sm transition">
          <div>
            <p class="font-bold text-slate-800">${r.desc.replace(/'/g, "&#39;")}</p>
            <p class="text-xs text-slate-500">Todo dia ${r.day} • ${app.fmt(r.amount)} • <span class="uppercase font-bold text-[10px] bg-slate-100 px-1 rounded">${r.category.replace(/'/g, "&#39;")}</span></p>
          </div>
          <button onclick="Store.deleteRecurring(${r.id}).then(() => CadastrosView.updateRecurringListOnly(Store, App))" class="text-rose-400 hover:text-rose-600 transition w-8 h-8 flex items-center justify-center rounded-full hover:bg-rose-50">
             <i class="fas fa-trash"></i>
          </button>
        </div>
    `).join('');
}

function generateCategoryListHTML(store) {
    const translateType = { 'fixed': 'Desp. Fixa', 'variable': 'Desp. Variável', 'investment': 'Investimento', 'asset': 'Bens', 'income': 'Receita' };
    
    if(!store.categories || store.categories.length === 0) return '<p class="text-slate-400 p-4 text-sm">Nenhuma categoria.</p>';

    return store.categories.map(c => `
      <div class="flex items-center justify-between p-3 border-b border-slate-100 last:border-0 hover:bg-slate-50 group">
        <div class="flex items-center gap-3 cursor-pointer flex-1" onclick="App.filterByCategory('${c.name.replace(/'/g, "\\'")}')" title="Ver lançamentos desta categoria">
          <div class="w-8 h-8 rounded-lg shadow-sm flex items-center justify-center text-white transition-transform group-hover:scale-110" style="background-color: ${c.color}">
            <i class="fas ${c.icon || 'fa-tag'}"></i>
          </div>
          <div>
            <p class="font-bold text-slate-800 text-sm group-hover:text-indigo-600 transition-colors">${c.name.replace(/'/g, "&#39;")}</p>
            <p class="text-[10px] text-slate-500 uppercase font-bold">
                ${translateType[c.type] || c.type} 
                ${(c.is_essential === 0 || c.is_essential === false) ? '<span class="text-rose-400 ml-1">(Não Essencial)</span>' : ''}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2">
             ${c.type !== 'income' ? `
             <div class="flex flex-col items-end mr-2">
                <span class="text-[9px] font-bold text-slate-400 uppercase">Teto</span>
                <input type="number" value="${c.budget_limit || ''}" placeholder="∞" 
                    class="w-20 p-1 text-xs border border-slate-200 rounded focus:border-indigo-500 text-right font-bold text-slate-700" 
                    onchange="Store.updateCategoryBudget('${c.name.replace(/'/g, "\\'")}', this.value)" title="Definir Teto">
             </div>` : ''}
            <button onclick="App.prepareEditCategory('${c.name.replace(/'/g, "\\'")}')" class="text-amber-400 hover:text-amber-600 transition w-8 h-8 flex items-center justify-center rounded-full hover:bg-amber-50" title="Editar">
               <i class="fas fa-edit"></i>
            </button>
            <button onclick="Store.deleteCategory('${c.name.replace(/'/g, "\\'")}').then(() => CadastrosView.updateCatListOnly(Store))" class="text-rose-400 hover:text-rose-600 transition w-8 h-8 flex items-center justify-center rounded-full hover:bg-rose-50" title="Excluir">
               <i class="fas fa-trash"></i>
            </button>
        </div>
      </div>
    `).join('');
}

// --- RENDERIZADORES DAS ABAS ---

function renderDespesasFixas(content, store, app) {
  content.innerHTML = `
    <h3 class="font-bold text-lg mb-2">Despesas Fixas (Recorrências)</h3>
    <form id="form-add-recurring" class="flex flex-wrap gap-2 items-end mb-4">
      <input id="rec-desc" class="p-2 border rounded w-40" placeholder="Descrição" required autocomplete="off">
      <input id="rec-amount" class="p-2 border rounded w-28" placeholder="Valor" type="number" step="0.01" required>
      <input id="rec-day" class="p-2 border rounded w-20" placeholder="Dia" type="number" min="1" max="31" required>
      <select id="rec-category" class="p-2 border rounded w-40" required></select>
      <button type="submit" id="btn-add-rec" class="bg-slate-300 text-white px-4 py-2 rounded transition" disabled>Adicionar</button>
    </form>
    <div id="config-recurring-list" class="space-y-2 max-h-[400px] overflow-y-auto custom-scroll"></div>
  `;
  
  // Popula Select
  const catSelect = content.querySelector('#rec-category');
  if (catSelect) {
    catSelect.innerHTML = '<option value="" disabled selected>Categoria</option>' +
      store.categories.filter(c => c.type !== 'income').map(c => `<option value="${c.name}">${c.name}</option>`).join('');
  }
  
  // Renderiza Lista Inicial
  const recList = content.querySelector('#config-recurring-list');
  if (recList) recList.innerHTML = generateRecurringListHTML(store, app);
  
  // Validação Local do Botão (Sem depender de script.js)
  const inputs = [content.querySelector('#rec-desc'), content.querySelector('#rec-amount')];
  const btn = content.querySelector('#btn-add-rec');
  
  const validateRec = () => {
      const isValid = inputs.every(i => i.value.trim() !== '');
      if(isValid) {
          btn.disabled = false;
          btn.classList.remove('bg-slate-300');
          btn.classList.add('bg-emerald-600', 'hover:bg-emerald-700');
      } else {
          btn.disabled = true;
          btn.classList.add('bg-slate-300');
          btn.classList.remove('bg-emerald-600', 'hover:bg-emerald-700');
      }
  };
  inputs.forEach(i => i.addEventListener('input', validateRec));

  // Submit
  content.querySelector('#form-add-recurring').onsubmit = async (e) => {
    e.preventDefault();
    await app.addRecurring();
  };
}

function renderCategorias(content, store, app) {
  content.innerHTML = `
    <h3 class="font-bold text-lg mb-2">Gerenciar Categorias</h3>
    <form id="form-add-category" class="flex flex-wrap gap-2 items-end mb-4">
      <input id="cat-manage-name" class="p-2 border rounded w-40" placeholder="Nome da categoria" autocomplete="off">
      <select id="cat-manage-type" class="p-2 border rounded w-36">
        <option value="variable">Despesa Variável</option>
        <option value="fixed">Despesa Fixa</option>
        <option value="income" class="font-bold text-emerald-600">Receita / Renda</option> 
        <option value="investment">Investimento</option>
        <option value="asset">Bens/Patrimônio</option>
      </select>
      <input id="cat-manage-color" class="p-2 border rounded w-16 h-10" type="color" value="#3b82f6" title="Cor">
      <input id="cat-manage-budget" class="p-2 border rounded w-24" type="number" placeholder="Teto (R$)">
      <label class="flex items-center gap-2 text-xs font-bold text-slate-600 ml-2">
        <input id="cat-manage-essential" type="checkbox" class="accent-emerald-600 w-4 h-4" checked>
        Essencial?
      </label>
      <button type="submit" id="btn-add-cat" class="bg-slate-300 text-white px-4 py-2 rounded ml-auto transition" disabled>Salvar</button>
    </form>
    <div id="config-cat-list" class="space-y-2 max-h-[400px] overflow-y-auto custom-scroll"></div>
  `;

  const listContainer = content.querySelector('#config-cat-list');
  if(listContainer) listContainer.innerHTML = generateCategoryListHTML(store);

  const inputName = content.querySelector('#cat-manage-name');
  const btn = content.querySelector('#btn-add-cat');
  
  if(inputName && btn) {
      inputName.addEventListener('input', () => {
          if(inputName.value.trim().length > 0) {
              btn.disabled = false;
              btn.classList.remove('bg-slate-300');
              btn.classList.add('bg-emerald-600', 'hover:bg-emerald-700');
          } else {
              btn.disabled = true;
              btn.classList.add('bg-slate-300');
              btn.classList.remove('bg-emerald-600', 'hover:bg-emerald-700');
          }
      });
  }

  content.querySelector('#form-add-category').onsubmit = async (e) => {
    e.preventDefault();
    await app.addCategoryFromConfig();
  };
}

// --- CLASSE PRINCIPAL ---

export default class CadastrosView {
  static render(container, {store, app}) {
    container.innerHTML = `<div id="cadastros-tabs"></div>`;
    const tabs = new Tabs({
      despesasFixas: { label: 'Despesas Fixas', render: (content) => renderDespesasFixas(content, store, app) },
      categorias: { label: 'Categorias', render: (content) => renderCategorias(content, store, app) }
    }, 'cadastros-tabs');
    
    CadastrosView._tabs = tabs;
    tabs.render();
  }

  // Atualiza só lista de Categorias
  static updateCatListOnly(store) {
      const el = document.getElementById('config-cat-list');
      if(el) el.innerHTML = generateCategoryListHTML(store);
  }

  // Atualiza só lista de Recorrências (O FIX QUE FALTAVA)
  static updateRecurringListOnly(store, app) {
      const el = document.getElementById('config-recurring-list');
      if(el) el.innerHTML = generateRecurringListHTML(store, app);
  }

  // Fallback antigo (usar com moderação)
  static forceRerender(store, app) {
    if (CadastrosView._tabs) {
      CadastrosView._tabs.tabs.despesasFixas.render = (content) => renderDespesasFixas(content, store, app);
      CadastrosView._tabs.tabs.categorias.render = (content) => renderCategorias(content, store, app);
      CadastrosView._tabs.render();
    }
  }
}