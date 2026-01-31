// Expor App e Store globalmente para onclicks funcionar
// Inicialização Automática
window.onload = () => {
    App.init();

    // Configuração dos Botões de Inclusão (Formulários)
    setupInclusionButton(
        '.glass-card.p-8.border-emerald-100',
        '.glass-card.p-8.border-emerald-100 button',
        ['rec-desc', 'rec-amount', 'rec-day', 'rec-category']
    );
    setupInclusionButton(
        '.glass-card.p-8.border-indigo-100',
        '.glass-card.p-8.border-indigo-100 button',
        ['cat-manage-name', 'cat-manage-type', 'cat-manage-budget', 'cat-manage-color']
    );
    setupInclusionButton(
        '#modal-transaction',
        '#btn-save-transaction',
        ['t-desc', 't-amount', 't-date', 't-category']
    );
};

// --- LINHAS OBRIGATÓRIAS NO FINAL DO ARQUIVO ---
// (as linhas de exposição global foram movidas para o final do arquivo)
// --- HELPERS E CALC ---
function addMonthsPreservingDay(startDate, monthsToAdd) {
    const targetDate = new Date(startDate);
    const originalDay = startDate.getDate();
    targetDate.setDate(1);
    targetDate.setMonth(targetDate.getMonth() + monthsToAdd);
    const year = targetDate.getFullYear();
    const month = targetDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    targetDate.setDate(Math.min(originalDay, daysInMonth));
    return targetDate;
}

function calculate5thBusinessDay(year, month) {
    let count = 0, day = 1;
    while(count < 5) {
        let d = new Date(year, month, day);
        if(d.getDay() !== 0 && d.getDay() !== 6) count++;
        if(count < 5) day++;
    }
    return day;
}

// --- STORE ---
const Store = {
    transactions: [],
    cards: [],
    recurrences: [],
    // Lista base de objetos. Se DB vazio, salva estes.
    categories: [
        {name: 'Alimentação', type: 'fixed', color: '#f59e0b', icon: 'fa-utensils', budget_limit: 0},
        {name: 'Moradia', type: 'fixed', color: '#3b82f6', icon: 'fa-home', budget_limit: 0},
        {name: 'Transporte', type: 'variable', color: '#6366f1', icon: 'fa-car', budget_limit: 0},
        {name: 'Saúde', type: 'fixed', color: '#ef4444', icon: 'fa-heartbeat', budget_limit: 0},
        {name: 'Educação', type: 'fixed', color: '#8b5cf6', icon: 'fa-graduation-cap', budget_limit: 0},
        {name: 'Lazer', type: 'variable', color: '#ec4899', icon: 'fa-cocktail', budget_limit: 0},
        {name: 'Vestuário', type: 'variable', color: '#14b8a6', icon: 'fa-tshirt', budget_limit: 0},
        {name: 'Investimentos', type: 'investment', color: '#10b981', icon: 'fa-chart-line', budget_limit: 0},
        {name: 'Outros', type: 'variable', color: '#64748b', icon: 'fa-box', budget_limit: 0}
    ],
    async init() {
        try {
            // Carrega dados do SQL via Preload
            this.transactions = await window.DB.getAllTransactions() || [];
            this.cards = await window.DB.getAllCards() || [];
            this.recurrences = await window.DB.getRecurring() || [];
            const dbCats = await window.DB.getAllCategories() || [];
            if (dbCats && dbCats.length > 0) {
                this.categories = dbCats;
            } else {
                for(const c of this.categories) await window.DB.addCategory(c);
            }
            this.categories.sort((a,b) => a.name.localeCompare(b.name));
            await this.checkRecurringGenerator();
        } catch(e) {
            console.error("Erro ao carregar DB", e);
            alert("Erro ao carregar banco de dados!");
        }
    },
    async checkRecurringGenerator() {
        if(!this.recurrences || !this.recurrences.length) return;
        const now = new Date();
        let updatedRecurrences = [];
        for(const rule of this.recurrences) {
            let lastGen = rule.last_generation_date ? new Date(rule.last_generation_date) : null;
            let startDate = lastGen ? new Date(lastGen) : new Date(now.getFullYear(), now.getMonth(), 1);
            if (!lastGen) startDate.setMonth(startDate.getMonth() - 1); // Garante pelo menos o mês anterior
            startDate.setDate(1);
            let current = new Date(startDate);
            current.setHours(0,0,0,0);
            const end = new Date(now.getFullYear(), now.getMonth(), 1);
            end.setHours(0,0,0,0);
            let generated = false;
            while(current <= end) {
                const year = current.getFullYear();
                const month = current.getMonth();
                let day = Math.min(rule.day, new Date(year, month+1, 0).getDate());
                const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
                const exists = this.transactions.some(t => t.recurrence_id === rule.id && t.date === dateStr);
                if(!exists) {
                    await window.DB.saveTransaction({
                        id: Math.floor(Date.now() + Math.random() * 1000),
                        desc: rule.desc,
                        amount: rule.amount,
                        date: dateStr,
                        method: 'debit',
                        status: 'pending',
                        type: 'expense',
                        cardId: null,
                        use5thDay: false,
                        category: rule.category,
                        checked: false,
                        recurrence_id: rule.id
                    });
                    generated = true;
                }
                current.setMonth(current.getMonth() + 1);
            }
            if (generated) {
                // Atualiza last_generation_date para o mês atual
                await window.DB.saveRecurring({ ...rule, last_generation_date: `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01` });
            }
        }
        this.transactions = await window.DB.getAllTransactions();
    },
    async saveRecurring(r) {
        await window.DB.saveRecurring(r);
        await this.init();
    },
    async deleteRecurring(id) {
        if(confirm('Deseja parar esta recorrência? As transações geradas não serão apagadas.')) {
            await window.DB.deleteRecurring(id);
            await this.init();
        }
    },
    getCategory(name) {
        return this.categories.find(c => c.name === name) || {name: name, type: 'variable', color: '#94a3b8', icon: 'fa-tag'};
    },
    async saveTransaction(t) {
        // Parcelamento: se for criação de múltiplas parcelas, gere um UUID para installment_group_id
        if (t.installment_group_id === undefined && t.repeatCount && t.repeatCount > 1) {
            const uuid = 'IG-' + Date.now() + '-' + Math.floor(Math.random()*10000);
            t.installment_group_id = uuid;
        }
        await window.DB.saveTransaction(t);
        await this.init();
    },
    async deleteTransaction(id) {
        await window.DB.deleteTransaction(id);
        await this.init();
    },
    async saveCard(c) {
        await window.DB.saveCard(c);
        await this.init();
    },
    async deleteCard(id) {
        await window.DB.deleteCard(id);
        await this.init();
    },
    async addCategory(catObj) {
        if(typeof catObj === 'string') {
            catObj = { name: catObj.trim(), type: 'variable', color: '#64748b', icon: 'fa-tag', budget_limit: 0 };
        }
        if (catObj.name && !this.categories.some(c => c.name === catObj.name)) {
            await window.DB.addCategory(catObj);
            await this.init();
            return true;
        }
        return false;
    },
    async updateCategoryBudget(name, amount) {
        const cat = this.categories.find(c => c.name === name);
        if(cat) {
            cat.budget_limit = parseFloat(amount) || 0;
            await window.DB.updateCategory(cat);
        }
    },
    async deleteCategory(name) {
        if(confirm(`Tem certeza que deseja remover a categoria "${name}"? Os lançamentos ficarão sem metadados.`)) {
            await window.DB.deleteCategory(name);
            await this.init();
        }
    }
};

// --- MODAL ---
const Modal = {
    selectedType: null,
    open(type, editId = null) {
        document.getElementById('modal-overlay').classList.remove('hidden');
        document.querySelectorAll('.modal-content').forEach(el => el.classList.add('hidden'));
        document.getElementById(`modal-${type}`).classList.remove('hidden');
        
        if(type === 'transaction') {
            // Garantir que todos os campos estejam habilitados (Reseta estados travados anteriores)
            const modal = document.getElementById('modal-transaction');
            const inputs = modal.querySelectorAll('input, select, textarea');
            inputs.forEach(el => {
                el.disabled = false;
                el.readOnly = false;
                el.removeAttribute('disabled');
                el.removeAttribute('readonly');
            });
            
            // Garantir botão salvar
            const btnSave = document.getElementById('btn-save-transaction');
            if(btnSave) {
                btnSave.disabled = false;
                btnSave.innerText = 'Salvar';
            }

            const sel = document.getElementById('t-card-id');
            sel.innerHTML = Store.cards.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
            
            this.populateCategorySuggestions();
            
            if (editId) {
                const t = Store.transactions.find(x => x.id === editId);
                document.getElementById('modal-title').innerText = "Editar Transação";
                document.getElementById('t-id').value = t.id;
                document.getElementById('t-desc').value = t.desc.replace(/\s\(\d+\/\d+\)$/, '');
                document.getElementById('t-amount').value = t.amount;
                document.getElementById('t-date').value = t.date;
                document.getElementById('t-method').value = t.method;
                
                if(t.cardId) document.getElementById('t-card-id').value = t.cardId;
                
                // Categoria agora é string, mas verificamos se existe no Store
                if(t.category) document.getElementById('t-category').value = t.category;
                
                const radios = document.getElementsByName('t-status');
                for(let r of radios) r.checked = (r.value === t.status);
                
                document.getElementById('t-dia-util').checked = t.use5thDay || false;
                this.setType(t.type); 
                this.toggleCardSelect();
                document.getElementById('recurrence-wrapper').classList.add('hidden');
            } else {
                document.getElementById('modal-title').innerText = "Nova Transação";
                document.getElementById('t-id').value = "";
                document.getElementById('t-desc').value = "";
                document.getElementById('t-amount').value = "";
                // --- CORREÇÃO DE ESTADO ---
                const btnSave = document.getElementById('btn-save-transaction');
                if(btnSave) {
                    btnSave.disabled = false;
                    btnSave.innerText = 'Salvar'; // Garante texto correto
                }
                // Data local YYYY-MM-DD
                const today = new Date();
                const year = today.getFullYear();
                const month = String(today.getMonth() + 1).padStart(2, '0');
                const day = String(today.getDate()).padStart(2, '0');
                document.getElementById('t-date').value = `${year}-${month}-${day}`;
                document.getElementById('t-repeat').value = "1";
                document.getElementById('t-dia-util').checked = false;
                document.getElementById('t-category').value = "";
                
                // Reset Completo de Estado
                document.getElementById('t-method').value = "money";
                document.querySelector('input[name="t-status"][value="paid"]').checked = true;
                this.toggleCardSelect(); // Garante resets visuais (like pointer-events)
                
                this.setType('expense');
                document.getElementById('recurrence-wrapper').classList.remove('hidden');
            }
        }
    },
    close() { document.getElementById('modal-overlay').classList.add('hidden'); },
    setType(t) {
        this.selectedType = t;
        const bin = document.getElementById('btn-type-in');
        const bout = document.getElementById('btn-type-out');
        const logic5 = document.getElementById('logic-dia-util');

        if(t === 'income') {
            bin.className = 'p-3 rounded-xl font-bold text-sm bg-emerald-100 text-emerald-700 ring-2 ring-emerald-500 transition';
            bout.className = 'p-3 rounded-xl font-bold text-sm bg-slate-100 text-slate-400 transition';
            logic5.classList.remove('hidden');
        } else {
            bout.className = 'p-3 rounded-xl font-bold text-sm bg-rose-100 text-rose-700 ring-2 ring-rose-500 transition';
            bin.className = 'p-3 rounded-xl font-bold text-sm bg-slate-100 text-slate-400 transition';
            logic5.classList.add('hidden');
        }
    },
    toggleCardSelect() {
        const method = document.getElementById('t-method').value;
        const cw = document.getElementById('card-select-wrapper');
        const sw = document.getElementById('status-wrapper');
        if(method === 'credit') {
            cw.classList.remove('hidden');
            sw.classList.add('opacity-50', 'pointer-events-none'); 
        } else {
            cw.classList.add('hidden');
            sw.classList.remove('opacity-50', 'pointer-events-none');
        }
    },
    populateCategorySuggestions() {
        const datalist = document.getElementById('category-suggestions');
        if (datalist) {
            datalist.innerHTML = Store.categories.map(cat => `<option value="${cat.name}">`).join('');
        }
    },
    openCardDetails(cardName, transactions, total, paid, pending, categoryFilter) {
        document.getElementById('modal-overlay').classList.remove('hidden');
        document.querySelectorAll('.modal-content').forEach(el => el.classList.add('hidden'));
        document.getElementById('modal-card-details').classList.remove('hidden');
        
        document.getElementById('card-details-title').innerText = cardName;
        document.getElementById('card-details-filter').innerText = categoryFilter ? `Categoria: ${categoryFilter}` : 'Todas as categorias';
        document.getElementById('card-details-total').innerText = App.fmt(total);
        document.getElementById('card-details-paid').innerText = App.fmt(paid);
        document.getElementById('card-details-pending').innerText = App.fmt(pending);
        
        // Calcular total conferido
        const checked = transactions.filter(t => t.checked).reduce((sum, t) => sum + t.amount, 0);
        document.getElementById('card-details-checked').innerText = App.fmt(checked);
        
        // Habilitar/desabilitar botão de pagar fatura
        const btnPayInvoice = document.getElementById('btn-pay-invoice');
        const hasPending = transactions.some(t => t.status === 'pending');
        if (btnPayInvoice) {
            btnPayInvoice.disabled = !hasPending;
            if (!hasPending) {
                btnPayInvoice.title = 'Nenhuma despesa pendente para pagar';
            } else {
                btnPayInvoice.title = 'Pagar todas as despesas pendentes';
            }
        }
        
        const tbody = document.getElementById('card-details-table');
        if (transactions.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="p-8 text-center text-slate-400 italic">Nenhuma despesa encontrada para os filtros selecionados</td></tr>';
        } else {
            tbody.innerHTML = transactions.map(t => {
                const stClass = t.status === 'paid' ? 'status-paid' : 'status-pending';
                const isChecked = t.checked ? 'checked' : '';
                const catObj = Store.getCategory(t.category);
                return `<tr>
                    <td class="p-3 font-mono text-[10px] text-slate-400 text-center">#${t.id}</td>
                    <td class="p-3 text-center">
                        <input type="checkbox" ${isChecked} onchange="App.toggleChecked(${t.id})" class="w-5 h-5 accent-[#006739] cursor-pointer" title="Marcar como conferido">
                    </td>
                    <td class="p-3 text-slate-700 font-medium text-sm">${t.effectiveDate.toLocaleDateString('pt-BR')}</td>
                    <td class="p-3 font-bold text-slate-900">${t.desc}${t.displayNote?`<div class="text-[9px] italic text-slate-500 mt-0.5">${t.displayNote}</div>`:''}</td>
                    <td class="p-3">
                        ${(() => {
                            if(!t.category) return '<span class="text-slate-400 text-xs">-</span>';
                            const c = Store.getCategory(t.category);
                            return `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase" style="background-color: ${c.color}20; color: ${c.color}"><i class="fas ${c.icon||'fa-tag'}"></i> ${t.category}</span>`;
                        })()}
                    </td>
                    <td class="p-3"><span class="status-pill ${stClass} text-[9px] py-1 px-2">${t.status==='paid'?'Pago':'Pendente'}</span></td>
                    <td class="p-3 text-right font-black text-slate-900 text-base">${App.fmt(t.amount)}</td>
                    <td class="p-3 text-center">
                        <div class="flex justify-center gap-2">
                            <button onclick="Modal.close(); Modal.open('transaction', ${t.id})" class="text-amber-500 hover:text-amber-700 transition" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button onclick="App.deleteTransactionFromCard(${t.id})" class="text-rose-500 hover:text-rose-700 transition" title="Apagar">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
        }
    }
};

// --- BOTÃO DE INCLUSÃO PADRÃO ---
function setupInclusionButton(formSelector, buttonSelector, requiredFields) {
    const form = document.querySelector(formSelector);
    const button = document.querySelector(buttonSelector);
    if (!form || !button) return;

    function resetFormState() {
        // Limpa campos
        requiredFields.forEach(id => {
            const el = form.querySelector('#' + id);
            if (el) {
                if (el.type === 'checkbox' || el.type === 'radio') {
                    el.checked = false;
                } else {
                    el.value = '';
                }
                el.disabled = false;
                el.readOnly = false;
            }
        });
        // Habilita todos os inputs
        form.querySelectorAll('input, select, textarea').forEach(el => {
            el.disabled = false;
            el.readOnly = false;
        });
        button.innerText = 'Novo';
        button.disabled = false;
    }

    // Função para checar estado dos campos
    function updateButtonState() {
        const values = requiredFields.map(id => {
            const el = form.querySelector('#' + id);
            return el && el.value.trim() !== '';
        });
        if (values.every(Boolean)) {
            button.innerText = 'Salvar';
            button.disabled = false;
        } else if (values.some(Boolean)) {
            button.innerText = 'Complete os dados';
            button.disabled = true;
        } else {
            button.innerText = 'Novo';
            button.disabled = false;
        }
    }

    // Listeners para inputs
    requiredFields.forEach(id => {
        const el = form.querySelector('#' + id);
        if (el) {
            el.addEventListener('input', updateButtonState);
        }
    });

    // Ao clicar em salvar, reseta o estado
    button.addEventListener('click', function() {
        if (button.innerText === 'Salvar') {
            setTimeout(() => {
                resetFormState();
                updateButtonState();
            }, 200); // Pequeno delay para garantir que a inclusão ocorra antes do reset
        }
    });

    // Estado inicial
    resetFormState();
    updateButtonState();
}

// --- APP ---
const App = {
    currentDate: new Date(),
    currentView: 'dashboard',
    processedTransactions: [],
    currentCardTransactions: [],
    currentCardId: null,

    async init() { 
        await Store.init(); // Carrega SQL
        this.populateCategoryFilter(); 
        this.render(); 
    },
    
    populateCategoryFilter() {
        const filter = document.getElementById('category-filter');
        if (filter) {
            const currentValue = filter.value;
            filter.innerHTML = '<option value="">Todas Categorias</option>' + 
                Store.categories.map(cat => `<option value="${cat.name}">${cat.name}</option>`).join('');
            if (currentValue) filter.value = currentValue;
        }
    },
    navigate(view) {
        this.currentView = view;
        document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
        document.getElementById(`nav-${view}`).classList.add('active');
        
        // Hide all views
        ['dashboard', 'lancamentos', 'cartoes', 'analise', 'conselheiro', 'cadastros', 'config'].forEach(v => {
            const el = document.getElementById(`view-${v}`);
            if(el) el.classList.add('hidden');
        });

        const target = document.getElementById(`view-${view}`);
        if(target) target.classList.remove('hidden');
        
        if(view === 'conselheiro') this.renderConselheiro();
        if(view === 'cadastros') this.renderCadastros();
        
        this.render();
    },
    changeDate(months) {
        this.currentDate.setMonth(this.currentDate.getMonth() + months);
        this.render();
        if (this.currentView === 'cadastros' && window.CadastrosView && typeof window.CadastrosView.forceRerender === 'function') {
            window.CadastrosView.forceRerender(Store, this);
        }
    },
    
    async addCategoryFromConfig() {
        const name = document.getElementById('cat-manage-name').value;
        const type = document.getElementById('cat-manage-type').value;
        const color = document.getElementById('cat-manage-color').value;
        const budget = parseFloat(document.getElementById('cat-manage-budget').value) || 0;
        
        if(!name) return alert("Digite o nome da categoria!");
        
        const success = await Store.addCategory({ name, type, color, budget_limit: budget });
        if(success) {
            const nameInput = document.getElementById('cat-manage-name');
            const budgetInput = document.getElementById('cat-manage-budget');
            const typeInput = document.getElementById('cat-manage-type');
            const colorInput = document.getElementById('cat-manage-color');
            if (nameInput) {
                nameInput.value = '';
                nameInput.disabled = false;
                nameInput.readOnly = false;
            }
            if (budgetInput) {
                budgetInput.value = '';
                budgetInput.disabled = false;
                budgetInput.readOnly = false;
            }
            if (typeInput) {
                typeInput.disabled = false;
                typeInput.readOnly = false;
            }
            if (colorInput) {
                colorInput.disabled = false;
                colorInput.readOnly = false;
            }
            this.renderCategoryConfigList();
        } else {
            alert("Categoria já existe!");
        }
    },
    
    renderCategoryConfigList() {
        const list = document.getElementById('config-cat-list');
        if(!list) return;
        
        const translateType = {
            'fixed': 'Despesa Fixa',
            'variable': 'Despesa Variável',
            'investment': 'Investimento',
            'asset': 'Bens/Patrimônio'
        };
        
        list.innerHTML = Store.categories.map(c => `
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
                    <button onclick="Store.deleteCategory('${c.name}').then(() => App.renderCategoryConfigList())" class="text-rose-400 hover:text-rose-600 transition w-8">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `).join('');
    },
    
    async saveTransaction() {
        // Bloquear botão imediato
        const btnSave = document.getElementById('btn-save-transaction');
        if (btnSave) {
            btnSave.disabled = true;
            btnSave.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
        }

        try {
            const id = document.getElementById('t-id').value;
            const desc = document.getElementById('t-desc').value;
            const amount = parseFloat(document.getElementById('t-amount').value);
            const dateVal = document.getElementById('t-date').value;
            const method = document.getElementById('t-method').value;
            const cardId = document.getElementById('t-card-id').value;
            const status = document.querySelector('input[name="t-status"]:checked').value;
            const use5thDay = document.getElementById('t-dia-util').checked;
            const repeatCount = parseInt(document.getElementById('t-repeat').value) || 1;
            const category = document.getElementById('t-category').value.trim();
            
            // Juros
            const isFinancing = document.getElementById('t-is-financing')?.checked;
            let interestRate = isFinancing ? parseFloat(document.getElementById('t-interest').value) : null;
            if (interestRate && isNaN(interestRate)) interestRate = null;

            if (!desc || isNaN(amount) || !dateVal || !Modal.selectedType) {
                if (btnSave) {
                    btnSave.disabled = false;
                    btnSave.innerText = 'Salvar';
                }
                return alert("Preencha todos os campos!");
            }

            // Adicionar categoria automaticamente se for nova
            if (category && !Store.categories.some(c => c.name === category)) {
                await Store.addCategory(category);
                this.populateCategoryFilter();
            }

            const baseT = { 
                amount, method, status, type: Modal.selectedType, 
                cardId: method === 'credit' ? cardId : null, 
                use5thDay: Modal.selectedType === 'income' ? use5thDay : false, 
                category: category || null,
                interest_rate: interestRate
            };

            if(id) {
                // Edição
                await Store.saveTransaction({ id: parseInt(id), ...baseT, desc: desc, date: dateVal, checked: false });
                alert("Transação atualizada com sucesso!");
            } else {
                // Nova(s)
                // Cria a data mantendo o dia exato informado no input (Local Time)
                const [y, m, d] = dateVal.split('-').map(Number);
                let startDate = new Date(y, m - 1, d);

                const updates = [];
                for (let i = 0; i < repeatCount; i++) {
                    let nextDate = addMonthsPreservingDay(startDate, i);
                    // Formatação manual YYYY-MM-DD para garantir hora local
                    const ny = nextDate.getFullYear();
                    const nm = String(nextDate.getMonth() + 1).padStart(2, '0');
                    const nd = String(nextDate.getDate()).padStart(2, '0');
                    const isoDate = `${ny}-${nm}-${nd}`;

                    let finalDesc = desc;
                    if (repeatCount > 1) finalDesc = `${desc} (${i + 1}/${repeatCount})`;
                    
                    updates.push(Store.saveTransaction({ ...baseT, desc: finalDesc, date: isoDate, checked: false }));
                }
                await Promise.all(updates);
                alert(`${repeatCount} transação(ões) salva(s) com sucesso!`);
            }
            
            Modal.close();
        } catch (error) {
            console.error(error);
            alert("Erro ao salvar: " + error.message);
        } finally {
            if (btnSave) {
                btnSave.disabled = false;
                btnSave.innerText = 'Salvar';
            }
            
            // Destrava final de segurança
            const modal = document.getElementById('modal-transaction');
            if(modal) {
                 const inputs = modal.querySelectorAll('input, select, textarea');
                 inputs.forEach(el => {
                     el.disabled = false;
                     el.readOnly = false;
                 });
            }

            this.render();
        }
    },
    async addCard() {
        const name = document.getElementById('c-name').value;
        const limit = parseFloat(document.getElementById('c-limit').value);
        const closing = parseInt(document.getElementById('c-closing').value);
        const due = parseInt(document.getElementById('c-due').value);
        if (!name || isNaN(limit)) return alert("Dados inválidos");
        await Store.saveCard({ id: null, name, limit, closing, due });
        Modal.close(); this.render();
    },
    async toggleStatus(id) { 
        const t = Store.transactions.find(t => t.id === id); 
        if(t) { 
            t.status = t.status === 'paid' ? 'pending' : 'paid'; 
            await Store.saveTransaction(t); 
            this.render(); 
        } 
    },
    async deleteTransaction(id) { 
        if(confirm("Remover?")) { 
            await Store.deleteTransaction(id); 
            this.render(); 
        } 
    },
    async deleteCard(id) { 
        if(confirm("Remover cartão?")) { 
            await Store.deleteCard(id); 
            this.render(); 
        } 
    },
    
    async toggleChecked(id) {
        const t = Store.transactions.find(t => t.id === id);
        if(t) {
            t.checked = !t.checked;
            await Store.saveTransaction(t);
            
            // Atualizar total conferido no modal
            const checkedEl = document.getElementById('card-details-checked');
            if(checkedEl && this.currentCardTransactions.length) {
                const checked = this.currentCardTransactions.filter(tr => {
                    const transaction = Store.transactions.find(st => st.id === tr.id);
                    return transaction && transaction.checked;
                }).reduce((sum, tr) => sum + tr.amount, 0);
                checkedEl.innerText = this.fmt(checked);
            }
        }
    },
    
    async checkAllInvoice(checked) {
        if(!this.currentCardTransactions.length) return;
        
        for (const t of this.currentCardTransactions) {
            const transaction = Store.transactions.find(tr => tr.id === t.id);
            if(transaction) {
                transaction.checked = checked;
                await Store.saveTransaction(transaction); // Ineficiente, mas seguro
            }
        }
        
        // Reabrir modal atualizado
        const card = Store.cards.find(c => c.id == this.currentCardId);
        if(card) {
            this.render();
            this.viewCardDetails(this.currentCardId, card.name);
        }
    },
    
    async deleteTransactionFromCard(id) {
        if(confirm('Remover esta despesa?')) {
            await Store.deleteTransaction(id);
            
            // Reabrir modal atualizado
            const card = Store.cards.find(c => c.id == this.currentCardId);
            if(card) {
                this.render();
                this.viewCardDetails(this.currentCardId, card.name);
            }
        }
    },
    
    async payCardInvoice() {
        if(!this.currentCardTransactions.length) {
            alert('Nenhuma despesa para pagar!');
            return;
        }
        
        const pendingCount = this.currentCardTransactions.filter(t => t.status === 'pending').length;
        if(pendingCount === 0) {
            alert('Todas as despesas já estão pagas!');
            return;
        }
        
        if(confirm(`Pagar ${pendingCount} despesa(s) pendente(s)?`)) {
            for (const t of this.currentCardTransactions) {
                const transaction = Store.transactions.find(tr => tr.id === t.id);
                if(transaction && transaction.status === 'pending') {
                    transaction.status = 'paid';
                    await Store.saveTransaction(transaction);
                }
            }
            
            // Reabrir modal atualizado
            const card = Store.cards.find(c => c.id == this.currentCardId);
            if(card) {
                this.render();
                this.viewCardDetails(this.currentCardId, card.name);
            }
        }
    },
    
    viewCardDetails(cardId, cardName) {
        const categoryFilter = document.getElementById('category-filter')?.value || '';
        const m = this.currentDate.getMonth(), y = this.currentDate.getFullYear();
        
        const cardTransactions = this.processedTransactions.filter(t => {
            const matchCard = t.cardId == cardId;
            const matchMonth = t.effectiveDate.getMonth() === m && t.effectiveDate.getFullYear() === y;
            const matchCategory = !categoryFilter || t.category === categoryFilter;
            return matchCard && matchMonth && matchCategory;
        });
        
        cardTransactions.sort((a, b) => a.effectiveDate - b.effectiveDate);
        
        this.currentCardTransactions = cardTransactions;
        this.currentCardId = cardId;
        
        const total = cardTransactions.reduce((sum, t) => sum + t.amount, 0);
        const paid = cardTransactions.filter(t => t.status === 'paid').reduce((sum, t) => sum + t.amount, 0);
        const pending = cardTransactions.filter(t => t.status === 'pending').reduce((sum, t) => sum + t.amount, 0);
        
        Modal.openCardDetails(cardName, cardTransactions, total, paid, pending, categoryFilter);
    },
    
    updateSafe(id, val) {
        const el = document.getElementById(id);
        if (el) el.innerText = val;
    },

    processTransactions() {
        this.processedTransactions = Store.transactions.map(t => {
            let effectiveDate = new Date(t.date + 'T00:00:00');
            let displayNote = '';
            let originLabel = t.method === 'credit' ? 'Cartão' : 'Conta';

            if (t.type === 'income' && t.use5thDay) {
                const day5 = calculate5thBusinessDay(effectiveDate.getFullYear(), effectiveDate.getMonth());
                effectiveDate.setDate(day5);
                displayNote = '5º Dia Útil Calculado';
            }
            if (t.method === 'credit' && t.cardId) {
                const card = Store.cards.find(c => c.id == t.cardId);
                if (card) {
                    const originalDate = new Date(t.date + 'T00:00:00');
                    const originalDay = originalDate.getDate();
                    
                    // Correção Crítica de Data:
                    // 1. Resetar para dia 1 para evitar pular mês incorretamente (ex: 30/Jan -> Fev sem dia 30 -> Março)
                    effectiveDate.setDate(1);

                    // 2. Se a compra foi após o fechamento, joga para a próxima competência
                    if (originalDay >= card.closing) {
                        effectiveDate.setMonth(effectiveDate.getMonth() + 1);
                    }

                    // 3. Se a data de vencimento é menor que a de fechamento (ex: Fecha 28, Vence 05),
                    // significa que o vencimento ocorre no mês seguinte ao da competência da fatura.
                    if (card.due < card.closing) {
                        effectiveDate.setMonth(effectiveDate.getMonth() + 1);
                    }

                    effectiveDate.setDate(card.due);
                    originLabel = card.name;
                    displayNote = `Compra em: ${originalDate.toLocaleDateString('pt-BR')}`;
                }
            }
            return { ...t, effectiveDate, displayNote, originLabel };
        });
    },

    render() {
        this.processTransactions();
        // Atualiza o nome do mês/ano no topo
        const headerDate = document.getElementById('header-date');
        if (headerDate) {
            const m = this.currentDate.toLocaleString('pt-BR', { month: 'long' });
            const y = this.currentDate.getFullYear();
            headerDate.innerText = `${m.charAt(0).toUpperCase() + m.slice(1)} de ${y}`;
        }
        const view = this.currentView;
        const viewMap = {
            dashboard: 'DashboardView',
            lancamentos: 'LancamentosView',
            cartoes: 'CartoesView',
            analise: 'AnaliseView',
            conselheiro: 'ConselheiroView',
            cadastros: 'CadastrosView',
            config: 'ConfigView'
        };
        if (viewMap[view]) {
            import(`./views/${viewMap[view]}.js`).then(module => {
                module.default.render(document.getElementById(`view-${view}`), {
                    store: Store,
                    app: this
                });
            });
        }
    },
    // Métodos migrados para dentro do objeto App
    renderDashboardSummary(data) {
        const grouping = document.getElementById('agrupamentoPeriodo')?.value || 'dia';
        const container = document.getElementById('dashboard-summary-table');
        if (!container) return;

        // 1. Títulos e Headers
        const titles = {
            'dia': 'Extrato de Caixa (Saldo Acumulado)',
            'semana': 'Evolução Semanal (Acumulado)',
            'mes': 'Histórico Mensal',
            'descricao': 'Resumo por Categoria/Descrição'
        };
        this.updateSafe('tituloResumo', titles[grouping] || 'Demonstrativo');
        
        // Ajusta header da coluna de saldo
        const headerSaldo = document.querySelector('#dashboard-summary-table')?.parentElement?.querySelector('thead th:nth-child(5)');
        if(headerSaldo) headerSaldo.innerText = (grouping === 'descricao') ? 'Resultado' : 'Saldo Acumulado';

        // 2. Calcular SALDO ANTERIOR (O "Caixa Inicial" do Extrato)
        // Soma tudo que foi PAGO antes do dia 01 deste mês visualizado
        let runningBalance = 0;
        const isChronological = ['dia', 'semana', 'mes'].includes(grouping);

        if (isChronological) {
            const m = this.currentDate.getMonth();
            const y = this.currentDate.getFullYear();
            const startOfView = new Date(y, m, 1); // Dia 01 do mês atual
            
            // Filtra histórico completo (processedTransactions)
            runningBalance = this.processedTransactions
                .filter(t => t.effectiveDate < startOfView && t.status === 'paid')
                .reduce((acc, t) => acc + (t.type === 'income' ? t.amount : -t.amount), 0);
        }

        // 3. Agrupamento dos dados do Mês Atual
        let groups = {};
        data.forEach(t => {
            let key, sortKey, label;
            
            if (grouping === 'dia') {
                key = t.effectiveDate.getDate();
                sortKey = key;
                label = `Dia ${String(key).padStart(2, '0')}`;
            } else if (grouping === 'semana') {
                // Cálculo de semana simples
                const firstDay = new Date(t.effectiveDate.getFullYear(), t.effectiveDate.getMonth(), 1).getDay();
                const weekNo = Math.ceil((t.effectiveDate.getDate() + firstDay) / 7);
                key = `Semana ${weekNo}`;
                sortKey = weekNo;
                label = key;
            } else if (grouping === 'mes') {
                key = t.effectiveDate.getMonth();
                sortKey = key;
                label = t.effectiveDate.toLocaleString('pt-BR', { month: 'long' });
            } else {
                key = t.desc; 
                sortKey = key;
                label = key;
            }

            if (!groups[key]) groups[key] = { 
                label, count: 0, income: 0, expense: 0, net: 0, 
                paid: 0, pending: 0, sortInfo: sortKey 
            };
            
            groups[key].count++;
            const amt = t.amount;
            
            if (t.type === 'income') {
                groups[key].income += amt;
                groups[key].net += amt;
            } else {
                groups[key].expense += amt;
                groups[key].net -= amt;
            }
            
            if (t.status === 'paid') groups[key].paid += amt;
            else groups[key].pending += amt;
        });

        // 4. Ordenação (Importante para o Extrato ficar na ordem certa)
        let sortedKeys = Object.keys(groups).sort((a,b) => {
            if(grouping === 'descricao') return a.localeCompare(b);
            return groups[a].sortInfo - groups[b].sortInfo;
        });

        // 5. Renderização
        container.innerHTML = sortedKeys.map(k => {
            const g = groups[k];
            
            let displayValue = 0;
            let rowClass = '';

            if (isChronological) {
                // LÓGICA DE EXTRATO: Saldo Anterior + Resultado do Dia
                runningBalance += g.net; 
                displayValue = runningBalance;
                
                // Se o saldo acumulado estiver negativo, pinta de vermelho (mesmo que o dia tenha sido positivo)
                rowClass = displayValue >= 0 ? 'text-[#006739]' : 'text-rose-600';
            } else {
                // Se for por Descrição, mostra só o resultado isolado
                displayValue = g.net;
                rowClass = displayValue >= 0 ? 'text-emerald-600' : 'text-rose-600';
            }

            return `<tr>
                <td class="p-4 font-black text-slate-900 border-b border-slate-100">${g.label}</td>
                <td class="p-4 text-center font-bold text-slate-500 text-sm border-b border-slate-100">${g.count}</td>
                <td class="p-4 text-right font-bold text-emerald-600 text-sm border-b border-slate-100">${this.fmt(g.income)}</td>
                <td class="p-4 text-right font-bold text-rose-600 text-sm border-b border-slate-100">${this.fmt(g.expense)}</td>
                <td class="p-4 text-right font-black text-lg ${rowClass} border-b border-slate-100 bg-slate-50/50">${this.fmt(displayValue)}</td>
                <td class="p-4 text-right text-xs font-bold border-b border-slate-100">
                     <div class="flex flex-col text-[10px] gap-1 opacity-80">
                        <div class="flex justify-between w-full gap-2 items-center"><span class="text-slate-500">Pago:</span> <span class="text-emerald-600">${this.fmt(g.paid)}</span></div>
                        <div class="flex justify-between w-full gap-2 items-center"><span class="text-slate-500">Pend:</span> <span class="text-amber-600">${this.fmt(g.pending)}</span></div>
                     </div>
                </td>
            </tr>`;
        }).join('');
    },
    renderBudgetProgress(monthTrans) {
        const container = document.getElementById('budget-progress-container');
        if(!container) return;
        // Mapeia gastos por categoria (realizado + pendente)
        const catPerf = Store.categories.filter(c => c.budget_limit > 0).map(c => {
            const gastos = monthTrans.filter(t => t.type === 'expense' && t.category === c.name).reduce((a, t) => a + t.amount, 0);
            return {
                name: c.name,
                color: c.color,
                icon: c.icon || 'fa-tag',
                budget: c.budget_limit,
                gasto: gastos,
                desvio: gastos - c.budget_limit
            };
        });
        if(catPerf.length === 0) {
            container.innerHTML = `<div class="col-span-1 md:col-span-3 flex flex-col items-center justify-center text-slate-400 py-6 border-2 border-dashed border-slate-200 rounded-xl">
                <i class="fas fa-bullseye text-3xl mb-2 opacity-30"></i>
                <p class="text-sm font-bold opacity-60">Nenhum teto de gastos definido</p>
                <p class="text-xs italic opacity-50 mt-1 cursor-pointer hover:text-indigo-500 transition" onclick="App.navigate('config')">Vá em Ajustes para definir metas por categoria</p>
            </div>`;
            return;
        }
        // Ordena por maior estouro (desvio negativo) primeiro
        catPerf.sort((a, b) => a.desvio < b.desvio ? 1 : -1);
        let html = `<div class="overflow-x-auto"><table class="min-w-full text-xs text-left">
            <thead>
                <tr class="bg-slate-100 text-slate-600">
                    <th class="p-2">Categoria</th>
                    <th class="p-2">Meta (Budget)</th>
                    <th class="p-2">Realizado + Pendente</th>
                    <th class="p-2">Desvio (R$)</th>
                    <th class="p-2">Status</th>
                </tr>
            </thead>
            <tbody>
        `;
        catPerf.forEach(cat => {
            let status = '';
            let statusClass = '';
            const pct = cat.gasto / cat.budget;
            if (cat.gasto < 0.8 * cat.budget) {
                status = 'OK';
                statusClass = 'bg-emerald-100 text-emerald-700';
            } else if (cat.gasto <= cat.budget) {
                status = 'Atenção';
                statusClass = 'bg-amber-100 text-amber-700';
            } else {
                status = 'Estourado';
                statusClass = 'bg-rose-100 text-rose-700';
            }
            html += `<tr class="border-b border-slate-100">
                <td class="p-2 flex items-center gap-2"><span class="w-5 h-5 rounded flex items-center justify-center text-white text-xs" style="background-color: ${cat.color}"><i class="fas ${cat.icon}"></i></span> <span>${cat.name}</span></td>
                <td class="p-2">${this.fmt(cat.budget)}</td>
                <td class="p-2">${this.fmt(cat.gasto)}</td>
                <td class="p-2 ${cat.desvio > 0 ? 'text-rose-600 font-bold' : ''}">${cat.desvio > 0 ? '-' : ''}${this.fmt(Math.abs(cat.desvio))}</td>
                <td class="p-2"><span class="px-2 py-1 rounded ${statusClass}">${status}</span>
                ${cat.desvio > 0 ? `<button class="ml-2 text-xs underline text-indigo-600 hover:text-indigo-900" onclick="App.filterByCategory('${cat.name}')">Ver Detalhes</button>` : ''}
                </td>
            </tr>`;
        });
        html += `</tbody></table></div>`;

        container.innerHTML = html;
    },


    renderAgenda(data) {
        const el = document.getElementById('dashboard-agenda');
        if(!el) return;
        const upcoming = data.filter(t => t.status === 'pending').sort((a,b) => a.effectiveDate - b.effectiveDate);
        el.innerHTML = upcoming.length ? upcoming.map(t => `<div class="flex justify-between items-center border-b-2 border-slate-100 pb-3"><div class="flex items-center gap-3"><div class="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-purple-600 flex items-center justify-center text-white text-xs font-black flex-col leading-none shadow-lg"><span class="text-lg">${t.effectiveDate.getDate()}</span><span class="text-[9px] opacity-80 mt-0.5">${t.effectiveDate.toLocaleString('pt-BR', {month: 'short'}).toUpperCase()}</span></div><div><p class="text-sm font-black text-slate-900">${t.desc}</p><p class="text-[10px] text-slate-500 uppercase font-bold mt-0.5"><i class="fas fa-credit-card mr-1"></i>${t.originLabel}</p></div></div><span class="font-black text-base ${t.type==='income'?'text-emerald-600':'text-rose-600'}">${this.fmt(t.amount)}</span></div>`).join('') : '<p class="text-sm text-slate-400 italic">Nada pendente.</p>';
    },

    renderChart(monthTrans) {
        const ctx = document.getElementById('mainChart');
        if(!ctx) return;
        if(window.myChart) window.myChart.destroy();
        
        const m = this.currentDate.getMonth(), y = this.currentDate.getFullYear();
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const labels = [];
        const incRealAcum = [];
        const incTotalAcum = [];
        const expRealAcum = [];
        const expTotalAcum = [];
        
        // Calcular saldo inicial (tudo antes do mês atual)
        let incRealInicial = 0, incTotalInicial = 0;
        let expRealInicial = 0, expTotalInicial = 0;
        const startOfMonth = new Date(y, m, 1);
        
        this.processedTransactions.forEach(t => {
            if (t.effectiveDate < startOfMonth) {
                if (t.type === 'income') {
                    incTotalInicial += t.amount;
                    if (t.status === 'paid') incRealInicial += t.amount;
                } else {
                    expTotalInicial += t.amount;
                    if (t.status === 'paid') expRealInicial += t.amount;
                }
            }
        });
        
        let accIncReal = incRealInicial;
        let accIncTotal = incTotalInicial;
        let accExpReal = expRealInicial;
        let accExpTotal = expTotalInicial;
        
        for(let day = 1; day <= daysInMonth; day++) {
            labels.push(day);
            const dayTrans = monthTrans.filter(t => t.effectiveDate.getDate() === day);
            
            dayTrans.forEach(t => {
                if(t.type === 'income') {
                    accIncTotal += t.amount;
                    if(t.status === 'paid') accIncReal += t.amount;
                } else {
                    accExpTotal += t.amount;
                    if(t.status === 'paid') accExpReal += t.amount;
                }
            });
            
            incRealAcum.push(accIncReal);
            incTotalAcum.push(accIncTotal);
            expRealAcum.push(accExpReal);
            expTotalAcum.push(accExpTotal);
        }
        
        window.myChart = new Chart(ctx.getContext('2d'), {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    { label: 'Receita Realizada', data: incRealAcum, borderColor: '#059669', backgroundColor: 'rgba(5, 150, 105, 0.1)', borderWidth: 3, tension: 0.3, fill: false },
                    { label: 'Receita Total (Real + Prevista)', data: incTotalAcum, borderColor: '#86efac', backgroundColor: 'rgba(134, 239, 172, 0.05)', borderWidth: 2, tension: 0.3, fill: false, borderDash: [5, 5] },
                    { label: 'Despesa Realizada', data: expRealAcum, borderColor: '#dc2626', backgroundColor: 'rgba(220, 38, 38, 0.1)', borderWidth: 3, tension: 0.3, fill: false },
                    { label: 'Despesa Total (Real + Prevista)', data: expTotalAcum, borderColor: '#fca5a5', backgroundColor: 'rgba(252, 165, 165, 0.05)', borderWidth: 2, tension: 0.3, fill: false, borderDash: [5, 5] }
                ]
            },
            options: { 
                responsive: true, 
                maintainAspectRatio: false, 
                plugins: { 
                    legend: { position: 'bottom', labels: { usePointStyle: true, padding: 12, font: { size: 11 } } },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        callbacks: {
                            label: function(context) {
                                return context.dataset.label + ': ' + context.parsed.y.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                            }
                        }
                    }
                }, 
                scales: { 
                    y: { 
                        beginAtZero: true, 
                        grid: { color: '#f1f5f9' },
                        ticks: {
                            callback: function(value) {
                                return 'R$ ' + value.toLocaleString('pt-BR');
                            }
                        }
                    }, 
                    x: { 
                        grid: { display: false },
                        title: { display: true, text: 'Dia do Mês', font: { size: 11, weight: 'bold' } }
                    } 
                },
                interaction: {
                    mode: 'nearest',
                    axis: 'x',
                    intersect: false
                }
            }
        });
    },

    renderCategoryChart(monthTrans) {
        const ctx = document.getElementById('categoryChart');
        if(!ctx) return;
        if(window.categoryChartInstance) window.categoryChartInstance.destroy();
        
        const m = this.currentDate.getMonth(), y = this.currentDate.getFullYear();
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const labels = [];
        const startOfMonth = new Date(y, m, 1);
        
        // Obter todas as categorias únicas (do mês atual e anteriores)
        const categoriesSet = new Set();
        this.processedTransactions.forEach(t => {
            const cat = t.category || 'Sem Categoria';
            categoriesSet.add(cat);
        });
        const categories = Array.from(categoriesSet).sort();
        
        const datasets = [];
        
        // Criar datasets para cada categoria encontrada
        categories.forEach((cat) => {
            const catObj = Store.getCategory(cat);
            const color = catObj.color || '#94a3b8';
            const colorLight = color + '40'; 

            // Só processa se tiver transação (já garantido pelo set, mas verificamos filtro mês/saldo)
            
            // Calcular saldo inicial (tudo antes do mês atual desta categoria)
            let initialReal = 0;
            let initialTotal = 0;
            
            this.processedTransactions.forEach(t => {
                if (t.effectiveDate < startOfMonth && (t.category || 'Sem Categoria') === cat) {
                    initialTotal += t.amount;
                    if (t.status === 'paid') initialReal += t.amount;
                }
            });
            
            const acumReal = [];
            const acumTotal = [];
            let accReal = initialReal;
            let accTotal = initialTotal;
            
            for(let day = 1; day <= daysInMonth; day++) {
                const dayTrans = monthTrans.filter(t => 
                    t.effectiveDate.getDate() === day && 
                    (t.category || 'Sem Categoria') === cat
                );
                
                dayTrans.forEach(t => {
                    accTotal += t.amount;
                    if(t.status === 'paid') accReal += t.amount;
                });
                
                acumReal.push(accReal);
                acumTotal.push(accTotal);
            }
            
            // Só visualiza se tiver movimento ou saldo
            // Se o saldo total final (accTotal) for zero E não tiver movimento no mês...
            if(accTotal !== 0 || accReal !== 0 || monthTrans.some(t => (t.category || 'Sem Categoria') === cat)) {
                
                datasets.push({
                    label: cat + ' (Realizado)',
                    data: acumReal,
                    borderColor: color,
                    backgroundColor: 'rgba(0,0,0,0)',
                    borderWidth: 3,
                    tension: 0.3,
                    fill: false
                });
                
                datasets.push({
                    label: cat + ' (Total)',
                    data: acumTotal,
                    borderColor: colorLight,
                    backgroundColor: 'rgba(0,0,0,0)',
                    borderWidth: 2,
                    tension: 0.3,
                    fill: false,
                    borderDash: [5, 5]
                });
            }
        });
        
        for(let day = 1; day <= daysInMonth; day++) {
            labels.push(day);
        }
        
        window.categoryChartInstance = new Chart(ctx.getContext('2d'), {
            type: 'line',
            data: {
                labels: labels,
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            usePointStyle: true,
                            padding: 12,
                            font: { size: 11 }
                        }
                    },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        callbacks: {
                            label: function(context) {
                                return context.dataset.label + ': ' + context.parsed.y.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: '#f1f5f9' },
                        ticks: {
                            callback: function(value) {
                                return 'R$ ' + value.toLocaleString('pt-BR');
                            }
                        }
                    },
                    x: {
                        grid: { display: false },
                        title: { display: true, text: 'Dia do Mês', font: { size: 11, weight: 'bold' } }
                    }
                },
                interaction: {
                    mode: 'nearest',
                    axis: 'x',
                    intersect: false
                }
            }
        });
    },

    async addRecurring() {
        const desc = document.getElementById('rec-desc').value;
        const amount = parseFloat(document.getElementById('rec-amount').value);
        const day = parseInt(document.getElementById('rec-day').value);
        const category = document.getElementById('rec-category').value;
        
        if(!desc || !amount || !day || !category) return alert("Preencha todos os campos!");
        
        await Store.saveRecurring({
            id: Date.now(), // será substituido pelo DB se novo
            desc, amount, day, category, active: 1
        });
        
        alert("Despesa fixa adicionada com sucesso!");
        // Limpar e reabilitar campos
        const descInput = document.getElementById('rec-desc');
        const amountInput = document.getElementById('rec-amount');
        const dayInput = document.getElementById('rec-day');
        const catInput = document.getElementById('rec-category');
        if (descInput) {
            descInput.value = '';
            descInput.disabled = false;
            descInput.readOnly = false;
        }
        if (amountInput) {
            amountInput.value = '';
            amountInput.disabled = false;
            amountInput.readOnly = false;
        }
        if (dayInput) {
            dayInput.value = '';
            dayInput.disabled = false;
            dayInput.readOnly = false;
        }
        if (catInput) {
            catInput.disabled = false;
            catInput.readOnly = false;
        }
        this.renderCadastros();
    },

    renderCadastros() {
        // --- RECORRÊNCIAS ---
        const recContainer = document.getElementById('config-recurring-list');
        const recCatSelect = document.getElementById('rec-category');
        
        if(recCatSelect) {
             // Sempre atualizar para pegar categorias novas/deletadas
             recCatSelect.innerHTML = '<option value="" disabled selected>Categoria</option>' + 
                Store.categories.filter(c => c.type === 'fixed' || c.type === 'variable').map(c => `<option value="${c.name}">${c.name}</option>`).join('');
        }

        if(recContainer) {
            if(!Store.recurrences || Store.recurrences.length === 0) {
                recContainer.innerHTML = `<p class="text-slate-400 text-sm italic">Nenhuma despesa fixa cadastrada. Adicione aluguel, luz, internet, etc.</p>`;
            } else {
                recContainer.innerHTML = Store.recurrences.map(r => `
                    <div class="flex justify-between items-center p-3 bg-white border border-slate-100 rounded-lg">
                        <div>
                            <p class="font-bold text-slate-800">${r.desc}</p>
                            <p class="text-xs text-slate-500">Todo dia ${r.day} • ${this.fmt(r.amount)} • <span class="uppercase font-bold text-[10px] bg-slate-100 px-1 rounded">${r.category}</span></p>
                        </div>
                        <button onclick="Store.deleteRecurring(${r.id})" class="text-rose-400 hover:text-rose-600 transition" title="Parar Recorrência"><i class="fas fa-trash"></i></button>
                    </div>
                `).join('');
            }
        }

        // Renderizar Categorias também
        this.renderCategoryConfigList();
    },


    calibrateInterest(groupId, totalFuture, count) {
        Modal.close();
        document.getElementById('modal-overlay').classList.remove('hidden');
        document.querySelectorAll('.modal-content').forEach(el => el.classList.add('hidden'));
        document.getElementById('modal-calibrate').classList.remove('hidden');
        // Preenche dados usando o ID
        document.getElementById('calib-group-id').value = groupId;
        document.getElementById('calib-total').value = totalFuture;
        document.getElementById('calib-count').value = count;
        document.getElementById('calib-display-total').innerText = this.fmt(totalFuture);
        document.getElementById('calib-display-count').innerText = `${count}x`;
        document.getElementById('calib-value').value = '';
        document.getElementById('calib-value').focus();
    },

    async runCalibration() {
        const groupId = document.getElementById('calib-group-id').value;
        const totalFuture = parseFloat(document.getElementById('calib-total').value);
        const count = parseInt(document.getElementById('calib-count').value);
        const pvStr = document.getElementById('calib-value').value;

        if (!groupId) return alert("Erro: ID do agrupamento não encontrado.");
        if (!pvStr || pvStr <= 0) return alert("Por favor, informe um valor válido para quitação.");
        const pv = parseFloat(pvStr);
        if (pv >= totalFuture) return alert("O valor de quitação antecipada deve ser menor que o total futuro.");

        // Cálculo da Taxa
        const avgN = count / 2;
        const monthlyRate = (Math.pow(totalFuture / pv, 1/avgN) - 1) * 100;
        const updates = [];
        let countUpdated = 0;
        // BUSCA POR ID (Robustez Máxima)
        this.processedTransactions.forEach(t => {
            if (t.status === 'pending' && t.type === 'expense' && t.installment_group_id === groupId) {
                t.interest_rate = parseFloat(monthlyRate.toFixed(2));
                updates.push(Store.saveTransaction({
                    ...t,
                    interest_rate: t.interest_rate
                }));
                countUpdated++;
            }
        });
        if (countUpdated === 0) return alert("Nenhuma parcela encontrada para este grupo ID.");
        await Promise.all(updates);
        alert(`Sucesso! Taxa de ${monthlyRate.toFixed(2)}% a.m. aplicada a ${countUpdated} parcelas.`);
        Modal.close();
        this.render();
    },

    updateCaixinhaSim(income, percent) {
        const val = (income * (percent / 100));
        document.getElementById('sim-input-val').innerText = percent + '%';
        document.getElementById('sim-aporte-val').innerText = this.fmt(val);
        document.getElementById('sim-result-6m').innerText = this.fmt(val * 6);
        document.getElementById('sim-result-12m').innerText = this.fmt(val * 12);
    },

    renderConselheiro() {
        const container = document.getElementById('conselheiro-container');
        if(!container) return;

        // Nova lógica baseada em média de queima mensal
        const tips = [];
        const hoje = new Date();
        const m = hoje.getMonth(), y = hoje.getFullYear();

        // Últimos 3 meses
        const last3Months = [];
        for(let i=0;i<3;i++) {
            const d = new Date(y, m-i, 1);
            last3Months.push({
                year: d.getFullYear(),
                month: d.getMonth()
            });
        }
        let monthlyBurns = [];
        let monthlyIncomes = [];
        last3Months.forEach(({year, month}) => {
            const monthTrans = this.processedTransactions.filter(t => t.effectiveDate.getFullYear() === year && t.effectiveDate.getMonth() === month);
            const income = monthTrans.filter(t => t.type === 'income').reduce((a,b)=>a+b.amount,0);
            const expense = monthTrans.filter(t => t.type === 'expense').reduce((a,b)=>a+b.amount,0);
            monthlyBurns.push(expense);
            monthlyIncomes.push(income);
        });
        const avgBurn = monthlyBurns.reduce((a,b)=>a+b,0)/monthlyBurns.length || 0;
        const avgIncome = monthlyIncomes.reduce((a,b)=>a+b,0)/monthlyIncomes.length || 0;

        // Saldo total acumulado
        const totalIncome = this.processedTransactions.filter(t=>t.type==='income').reduce((a,b)=>a+b.amount,0);
        const totalExpense = this.processedTransactions.filter(t=>t.type==='expense').reduce((a,b)=>a+b.amount,0);
        const saldoTotal = totalIncome - totalExpense;

        // Reserva: saldo / média mensal < 3
        if(avgBurn > 0 && (saldoTotal/avgBurn) < 3) {
            tips.push({
                icon: 'fa-umbrella',
                color: 'amber',
                title: 'Construa sua Reserva',
                text: `Sua reserva cobre apenas ${(saldoTotal/avgBurn).toFixed(1)} meses de despesas médias. O ideal é ter pelo menos 3 meses de segurança.`
            });
        } else if(avgBurn > 0) {
            tips.push({
                icon: 'fa-trophy',
                color: 'emerald',
                title: 'Reserva Sólida',
                text: `Sua reserva cobre ${(saldoTotal/avgBurn).toFixed(1)} meses de despesas médias. Parabéns!` 
            });
        }

        // Teto de Gastos: categoria > 30% da renda média
        const catTotals = {};
        this.processedTransactions.filter(t => t.type === 'expense').forEach(t => {
            const cat = t.category || 'Outros';
            if(!catTotals[cat]) catTotals[cat] = 0;
            catTotals[cat] += t.amount;
        });
        const sortedCats = Object.entries(catTotals).sort((a,b) => b[1] - a[1]);
        if(sortedCats.length > 0 && avgIncome > 0) {
            const topCat = sortedCats[0];
            if(topCat[1] > avgIncome * 0.3) {
                tips.push({
                    icon: 'fa-search-dollar',
                    color: 'blue',
                    title: `Atenção com ${topCat[0]}`,
                    text: `A categoria <b>${topCat[0]}</b> consome ${(topCat[1]/avgIncome*100).toFixed(1)}% da sua renda média. Tente limitar a 30%.` 
                });
            }
        }

        // Heurística 3: Cartão de Crédito
        const creditExpenses = this.processedTransactions.filter(t => t.method === 'credit' && t.type === 'expense').reduce((a,b)=>a+b.amount,0);
        const totalExpenses = this.processedTransactions.filter(t => t.type === 'expense').reduce((a,b)=>a+b.amount,0);
        if (totalExpenses > 0) {
            const creditRatio = (creditExpenses / totalExpenses);
            if(creditRatio > 0.6) {
                tips.push({
                    icon: 'fa-credit-card',
                    color: 'purple',
                    title: 'Dependência do Cartão',
                    text: 'Mais de 60% dos seus gastos são no crédito. Cuidado com o efeito "Bola de Neve". Tente pagar pequenas despesas do dia a dia no débito para sentir a saída do dinheiro real.'
                });
            }
        }

        const html = tips.map(tip => `
            <div class="glass-card p-6 flex items-start gap-4 border-l-4 border-${tip.color}-500 hover:bg-${tip.color}-50 transition duration-300">
                <div class="w-12 h-12 shrink-0 rounded-full bg-${tip.color}-100 text-${tip.color}-600 flex items-center justify-center text-xl shadow-sm">
                    <i class="fas ${tip.icon}"></i>
                </div>
                <div>
                    <h4 class="text-lg font-black text-slate-800 mb-2">${tip.title}</h4>
                    <p class="text-sm text-slate-600 leading-relaxed text-justify">${tip.text}</p>
                </div>
            </div>
        `).join('');

        container.innerHTML = `
            <div class="glass-card p-8 mb-6 bg-gradient-to-r from-slate-800 to-slate-900 text-white">
                <div class="flex items-center gap-4">
                    <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Economist&backgroundColor=c0aede" class="w-16 h-16 rounded-full border-2 border-white/50">
                    <div>
                        <h3 class="text-2xl font-black">Conselheiro Virtual</h3>
                        <p class="text-sm text-slate-300">Analisando seus padrões de consumo...</p>
                    </div>
                </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                ${html}
            </div>
        `;
    },

    fmt(v) { return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
};

const DataMgr = {
    async export() { 
        const data = { transactions: Store.transactions, cards: Store.cards, categories: Store.categories };
        const d="data:text/json;charset=utf-8,"+encodeURIComponent(JSON.stringify(data)); 
        const a=document.createElement('a'); a.href=d; a.download=`Fluxo360_SQL_${new Date().toISOString().slice(0,10)}.json`; 
        document.body.appendChild(a); a.click(); a.remove(); 
    },
    import(e) { 
        if(!confirm("Isso irá mesclar/sobrescrever dados. Continuar?")) return;
        const r=new FileReader(); 
        r.onload= async (ev)=>{
            try {
                const d=JSON.parse(ev.target.result); 
                if(d.transactions) {
                    for(const t of d.transactions) await window.DB.saveTransaction(t);
                }
                if(d.cards) {
                    for(const c of d.cards) await window.DB.saveCard(c);
                }
                if(d.categories) {
                    for(const cat of d.categories) await window.DB.addCategory(cat);
                }
                await Store.init();
                location.reload();
            } catch(er) {
                console.error(er);
                alert("Erro na importação: " + er);
            }
        }; 
        r.readAsText(e.target.files[0]); 
    },
    async nuke() { 
        if(confirm("Apagar TUDO do Banco de Dados?")) { 
            await window.DB.nuke();
            await Store.init();
            location.reload(); 
        } 
    },
    async seed() {
        if(!confirm("Gerar dados de teste?")) return;
        const y=new Date().getFullYear(), m=String(new Date().getMonth()+1).padStart(2,'0');
        await window.DB.saveCard({id:1,name:"Nubank",limit:5000,closing:10,due:17});
        await window.DB.saveTransaction({id:1,desc:"Saldo Inicial",amount:5000,date:`2023-12-01`,method:"money",status:"paid",type:"income",cardId:null,use5thDay:false});
        await window.DB.saveTransaction({id:2,desc:"Mercado",amount:450,date:`${y}-${m}-15`,method:"credit",status:"pending",type:"expense",cardId:1,use5thDay:false});
        await Store.init();
        location.reload();
    },

    // --- NOVAS FUNÇÕES DE LIMPEZA ---
    async deleteById() {
        const idStr = document.getElementById('config-del-id').value;
        if(!idStr) return alert("Digite um ID válido.");
        
        const id = parseInt(idStr);
        const t = Store.transactions.find(x => x.id === id);
        
        if(!t) return alert("Transação não encontrada com este ID.");
        
        if(confirm(`Tem certeza que deseja apagar:\nID: ${t.id}\nDesc: ${t.desc}\nValor: ${App.fmt(t.amount)}\nData: ${t.date}`)) {
            try {
                await window.DB.deleteTransaction(id);
                await Store.init();
                alert("Transação removida com sucesso!");
                App.render();
            } catch(e) {
                alert("Erro ao remover: " + e);
            }
        }
    },

    async deleteByDesc() {
        const desc = document.getElementById('config-del-desc').value.trim();
        if(!desc) return alert("Digite um texto para buscar na descrição.");
        
        // CORREÇÃO: Usa 'startsWith' para pegar "Nome (1/X)", "Nome (2/X)" e converte para minúsculas
        const targets = Store.transactions.filter(t => t.desc.toLowerCase().startsWith(desc.toLowerCase()));
        
        if(targets.length === 0) return alert("Nenhuma transação encontrada começando com esse texto.");
        
        if(confirm(`ATENÇÃO: Isso apagará ${targets.length} transações!\n\nCritério: Começa com "${desc}"\nValor total somado: ${App.fmt(targets.reduce((a,b)=>a+b.amount,0))}\n\nExemplo encontrado: ${targets[0].desc}\n\nConfirma a exclusão em massa?`)) {
            let count = 0;
            try {
                for(const t of targets) {
                    await window.DB.deleteTransaction(t.id);
                    count++;
                }
                await Store.init();
                alert(`${count} transações removidas com sucesso!`);
                App.render();
            } catch(e) {
                alert(`Erro após remover ${count} itens: ` + e);
            }
        }
    }
};

// Não precisamos esperar onload se o script estiver no final do body, 
// mas para garantir:
window.onload = () => {
    App.init();
    // Exemplo de uso para o formulário de recorrências
    setupInclusionButton(
        '.glass-card.p-8.border-emerald-100',
        '.glass-card.p-8.border-emerald-100 button',
        ['rec-desc', 'rec-amount', 'rec-day', 'rec-category']
    );
    // Exemplo de uso para o formulário de categorias
    setupInclusionButton(
        '.glass-card.p-8.border-indigo-100',
        '.glass-card.p-8.border-indigo-100 button',
        ['cat-manage-name', 'cat-manage-type', 'cat-manage-budget', 'cat-manage-color']
    );
    // Exemplo de uso para o modal de transação
    // (Removido setupInclusionButton do modal de transação para evitar conflito de UI)
};

// --- CORREÇÃO DE INICIALIZAÇÃO (COLOQUE NO FINAL DO ARQUIVO) ---
window.Store = Store;
window.Modal = Modal;
window.DataMgr = DataMgr;
window.App = App;