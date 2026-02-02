import { Store } from './services/Store.js';
import { DataMgr } from './services/DataMgr.js';
import Modal from './components/Modal.js';
import { fmt, addMonthsPreservingDay, calculate5thBusinessDay } from './utils/helpers.js';

const App = {
    currentDate: new Date(),
    currentView: 'dashboard',
    processedTransactions: [],
    currentCardTransactions: [],
    currentCardId: null,
    
    async init() { 
        await Store.init();
        this.populateCategoryFilter(); 
        this.render(); 
        // FASE 5: Backup na inicialização e após operações (via Store.init)
        DataMgr.autoBackup();
    },
    
    // Utilitário global para formatação (usado no HTML)
    fmt: fmt, 

    populateCategoryFilter() { 
        const el = document.getElementById('category-filter');
        if(el) el.innerHTML = '<option value="">Todas Categorias</option>' + Store.categories.map(c => `<option value="${c.name}">${c.name}</option>`).join('');
    },
    
    navigate(view) {
        this.currentView = view;
        document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
        const navEl = document.getElementById(`nav-${view}`);
        if(navEl) navEl.classList.add('active');
        
        ['dashboard','lancamentos','cartoes','analise','conselheiro','cadastros','config'].forEach(v => {
            const container = document.getElementById(`view-${v}`);
            if(container) container.classList.add('hidden');
        });
        const target = document.getElementById(`view-${view}`);
        if(target) target.classList.remove('hidden');
        
        this.render();
    },
    
    changeDate(months) { 
        this.currentDate.setMonth(this.currentDate.getMonth() + months);
        this.render(); 
        // Atualiza aba de cadastros se estiver nela
        if(this.currentView === 'cadastros' && window.CadastrosView) window.CadastrosView.forceRerender(Store, this);
    },
    
    processTransactions() {
        // Pré-processa datas e regras de negócio (5º dia útil, fechamento cartão)
        this.processedTransactions = Store.transactions.map(t => {
            let effectiveDate;
            
            // FASE 2: Usa data persistida se existir, senão usa fallback (migração ocorre no Store.js)
            if (t.effective_date) {
                effectiveDate = new Date(t.effective_date + 'T00:00:00');
            } else {
                // Fallback para transações antigas não migradas
                effectiveDate = new Date(t.date + 'T00:00:00');
                if (t.type === 'income' && t.use5thDay) { 
                    effectiveDate.setDate(calculate5thBusinessDay(effectiveDate.getFullYear(), effectiveDate.getMonth())); 
                }
                if (t.method === 'credit' && t.cardId) {
                    const card = Store.cards.find(c => c.id == t.cardId);
                    if (card) {
                        const originalDate = new Date(t.date + 'T00:00:00');
                        effectiveDate.setDate(1); 
                        if (originalDate.getDate() >= card.closing) effectiveDate.setMonth(effectiveDate.getMonth() + 1);
                        if (card.due < card.closing) effectiveDate.setMonth(effectiveDate.getMonth() + 1);
                        effectiveDate.setDate(card.due);
                    }
                }
            }

            let displayNote = '';
            let originLabel = t.method === 'credit' ? 'Cartão' : 'Conta';
            
            if (t.type === 'income' && t.use5thDay) { 
                displayNote = '5º Dia Útil'; 
            }
            
            if (t.method === 'credit' && t.cardId) {
                const card = Store.cards.find(c => c.id == t.cardId);
                if (card) {
                    originLabel = card.name; 
                    const originalDate = new Date(t.date + 'T00:00:00');
                    displayNote = `Compra: ${originalDate.toLocaleDateString('pt-BR')}`;
                }
            }
            return { ...t, effectiveDate, displayNote, originLabel };
        });
    },

    render() {
        this.processTransactions();
        
        const headerDate = document.getElementById('header-date');
        if(headerDate) { 
            const m = this.currentDate.toLocaleString('pt-BR', { month: 'long' });
            headerDate.innerText = `${m.charAt(0).toUpperCase() + m.slice(1)} de ${this.currentDate.getFullYear()}`; 
        }
        
        const viewMap = { 
            dashboard: 'DashboardView', 
            lancamentos: 'LancamentosView', 
            cartoes: 'CartoesView', 
            analise: 'AnaliseView', 
            conselheiro: 'ConselheiroView', 
            cadastros: 'CadastrosView', 
            config: 'ConfigView' 
        };
        if (viewMap[this.currentView]) {
            import(`./views/${viewMap[this.currentView]}.js`)
                .then(module => {
                    const ViewClass = module.default;
                    window[viewMap[this.currentView]] = ViewClass;
                    ViewClass.render(document.getElementById(`view-${this.currentView}`), { store: Store, app: this });
                })
                .catch(err => console.error(`Erro ao carregar view ${this.currentView}:`, err));
        }
        
        this.updateSidebarBalance();
    },

    updateSidebarBalance() {
        const total = this.processedTransactions
            .filter(t => t.status === 'paid')
            .reduce((acc, t) => acc + (t.type === 'income' ? t.amount : -t.amount), 0);
        const el = document.getElementById('sidebar-balance');
        if(el) {
            el.innerText = this.fmt(total);
            el.className = `text-xl font-black mt-1 ${total >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
        }
    },

    // --- AÇÕES DO USUÁRIO ---
    
    async addCategoryFromConfig() {
        const nameEl = document.getElementById('cat-manage-name');
        const typeEl = document.getElementById('cat-manage-type');
        const colorEl = document.getElementById('cat-manage-color');
        const budgetEl = document.getElementById('cat-manage-budget');
        const essEl = document.getElementById('cat-manage-essential');
        if(!nameEl || !nameEl.value) return alert("Digite o nome!");
        
        const success = await Store.addCategory({ 
            name: nameEl.value.trim(), 
            type: typeEl.value, 
            color: colorEl.value, 
            budget_limit: parseFloat(budgetEl.value)||0, 
            is_essential: essEl ? essEl.checked : true 
        });
        if(success) {
            alert("Categoria cadastrada!");
            nameEl.value = '';
            budgetEl.value = '';
            if(window.CadastrosView) window.CadastrosView.updateCatListOnly(Store);
        } else { 
            alert("Categoria já existe!");
        }
    },

    // --- TRANSAÇÕES (EDIÇÃO CORRIGIDA) ---
    openTransactionModal(editId = null) {
        Modal.open('transaction');
        // Preenche selects
        const cardSelect = document.getElementById('t-card-id');
        cardSelect.innerHTML = Store.cards.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
        const catList = document.getElementById('category-suggestions');
        catList.innerHTML = Store.categories.map(cat => `<option value="${cat.name}">`).join('');

        if(editId) {
            const t = Store.transactions.find(x => x.id === editId);
            document.getElementById('modal-title').innerText = "Editar Transação";
            document.getElementById('t-id').value = t.id;
            // Correção: Remove o sufixo de parcelas na descrição para não acumular
            document.getElementById('t-desc').value = t.desc.replace(/\s\(\d+\/\d+\)$/, '');
            document.getElementById('t-amount').value = t.amount;
            document.getElementById('t-date').value = t.date;
            document.getElementById('t-category').value = t.category || '';
            document.getElementById('t-method').value = t.method;
            if(t.cardId) cardSelect.value = t.cardId;
            // Recupera estado do checkbox 5º Dia Útil
            document.getElementById('t-dia-util').checked = t.use5thDay;
            // Define tipo visualmente
            this.setModalType(t.type);
        } else {
            document.getElementById('modal-title').innerText = "Nova Transação";
            document.getElementById('t-id').value = "";
            document.getElementById('t-desc').value = "";
            document.getElementById('t-amount').value = "";
            
            // Data Hoje Local
            const today = new Date();
            const y = today.getFullYear();
            const m = String(today.getMonth() + 1).padStart(2, '0');
            const d = String(today.getDate()).padStart(2, '0');
            document.getElementById('t-date').value = `${y}-${m}-${d}`;
            document.getElementById('t-category').value = "";
            document.getElementById('t-repeat').value = "1";
            this.setModalType('expense');
        }
        this.toggleCardSelect();
    },

    setModalType(type) {
        document.getElementById('modal-transaction').dataset.selectedType = type;
        const btnIn = document.getElementById('btn-type-in');
        const btnOut = document.getElementById('btn-type-out');
        const diaUtil = document.getElementById('logic-dia-util');
        
        if (type === 'income') {
            btnIn.className = 'flex-1 p-3 rounded-xl font-bold text-sm bg-emerald-100 text-emerald-700 border-2 border-emerald-500 transition';
            btnOut.className = 'flex-1 p-3 rounded-xl font-bold text-sm bg-slate-50 text-slate-400 border-2 border-transparent transition';
            diaUtil.classList.remove('hidden');
        } else {
            btnOut.className = 'flex-1 p-3 rounded-xl font-bold text-sm bg-rose-100 text-rose-700 border-2 border-rose-500 transition';
            btnIn.className = 'flex-1 p-3 rounded-xl font-bold text-sm bg-slate-50 text-slate-400 border-2 border-transparent transition';
            diaUtil.classList.add('hidden');
        }
    },

    toggleCardSelect() {
        const method = document.getElementById('t-method').value;
        const wrapper = document.getElementById('card-select-wrapper');
        const statusWrapper = document.getElementById('status-wrapper');
        if (method === 'credit') {
            wrapper.classList.remove('hidden');
            statusWrapper.classList.add('opacity-50', 'pointer-events-none');
            document.querySelector('input[name="t-status"][value="pending"]').checked = true;
        } else {
            wrapper.classList.add('hidden');
            statusWrapper.classList.remove('opacity-50', 'pointer-events-none');
        }
    },

    async saveTransaction() {
        const btnSave = document.getElementById('btn-save-transaction');
        if(btnSave) { btnSave.disabled = true; btnSave.innerText = 'Salvando...'; }
        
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
            const type = document.getElementById('modal-transaction').dataset.selectedType || 'expense';
            const interestRate = document.getElementById('t-is-financing')?.checked ? parseFloat(document.getElementById('t-interest').value) : null;

            if (!desc || isNaN(amount) || !dateVal) throw new Error("Preencha campos obrigatórios");
            if (category && !Store.categories.some(c => c.name === category)) { 
                await Store.addCategory(category);
                this.populateCategoryFilter(); 
            }

            // Helper para calcular data efetiva no momento do salvamento (Persistência)
            const calcEffectiveDate = (dateStr, isCredit, cId, is5th) => {
                let d = new Date(dateStr + 'T00:00:00');
                if (is5th) {
                     d.setDate(calculate5thBusinessDay(d.getFullYear(), d.getMonth()));
                } else if (isCredit && cId) {
                    const card = Store.cards.find(c => c.id == cId);
                    if(card) {
                        const originalDate = new Date(dateStr + 'T00:00:00');
                        d.setDate(1);
                        if (originalDate.getDate() >= card.closing) d.setMonth(d.getMonth() + 1);
                        if (card.due < card.closing) d.setMonth(d.getMonth() + 1);
                        d.setDate(card.due);
                    }
                }
                return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
            };

            const baseT = { 
                amount, method, status, type,
                cardId: method==='credit'?cardId:null, 
                use5thDay: (type==='income' && use5thDay), 
                category: category||null, 
                interest_rate: interestRate 
            };
            if(id) {
                const effDate = calcEffectiveDate(dateVal, method==='credit', cardId, (type==='income' && use5thDay));
                await Store.saveTransaction({ id: parseInt(id), ...baseT, desc, date: dateVal, checked: false, effective_date: effDate });
            } else {
                const [y, m, d] = dateVal.split('-').map(Number);
                let startDate = new Date(y, m - 1, d);
                // Gera ID único para grupo de parcelas (apenas se houver múltiplas)
                const groupId = repeatCount > 1 ? `${Date.now()}_${Math.random().toString(36).substr(2)}` : null;
                const updates = [];
                for (let i = 0; i < repeatCount; i++) {
                    let nextDate = addMonthsPreservingDay(startDate, i);
                    const isoDate = `${nextDate.getFullYear()}-${String(nextDate.getMonth()+1).padStart(2,'0')}-${String(nextDate.getDate()).padStart(2,'0')}`;
                    
                    const effDate = calcEffectiveDate(isoDate, method==='credit', cardId, (type==='income' && use5thDay));
                    let finalDesc = desc;
                    if(repeatCount > 1) finalDesc = `${desc} (${i+1}/${repeatCount})`;
                    updates.push(Store.saveTransaction({ 
                        ...baseT, 
                        desc: finalDesc,
                        date: isoDate, 
                        checked: false,
                        installment_group_id: groupId,
                        effective_date: effDate
                    }));
                }
                await Promise.all(updates);
            }
            alert("Salvo!"); 
            Modal.close();
        } catch(e) { 
            alert(e.message);
        } finally { 
            if(btnSave) { btnSave.disabled = false; btnSave.innerText = 'Salvar'; } 
            this.render();
        }
    },

    // --- OUTROS CADASTROS ---
    async addCard() { 
        const n = document.getElementById('c-name').value;
        if(!n) return; 
        await Store.saveCard({
            id: null, 
            name: n, 
            limit: parseFloat(document.getElementById('c-limit').value), 
            closing: parseInt(document.getElementById('c-closing').value), 
            due: parseInt(document.getElementById('c-due').value)
        });
        Modal.close(); 
        this.render(); 
    },

    async addRecurring() { 
        const descEl = document.getElementById('rec-desc');
        const amountEl = document.getElementById('rec-amount');
        const dayEl = document.getElementById('rec-day');
        const catEl = document.getElementById('rec-category');
        const btn = document.getElementById('btn-add-rec');
        
        if(!descEl || !amountEl.value) return;
        await Store.saveRecurring({ 
            id: Date.now(), 
            desc: descEl.value, 
            amount: parseFloat(amountEl.value), 
            day: parseInt(dayEl.value), 
            category: catEl.value, 
            active: 1 
        });
        descEl.value = ''; amountEl.value = '';
        if(btn) { btn.disabled = true; btn.classList.add('bg-slate-300'); btn.classList.remove('bg-emerald-600'); }
        
        if(window.CadastrosView) window.CadastrosView.updateRecurringListOnly(Store, this);
        descEl.focus();
    },

    // --- AÇÕES DE LISTAGEM ---
    toggleStatus(id) { 
        const t = Store.transactions.find(x => x.id === id);
        if(t) { 
            t.status = t.status === 'paid' ? 'pending' : 'paid'; 
            Store.saveTransaction(t).then(() => this.render());
        } 
    },
    
    deleteTransaction(id) { 
        if(confirm("Apagar?")) { 
            Store.deleteTransaction(id).then(() => this.render());
        } 
    },
    
    deleteCard(id) { 
        if(confirm("Apagar cartão?")) { 
            Store.deleteCard(id).then(() => this.render());
        } 
    },

    // --- DETALHES DO CARTÃO (BAIXA COMPLETA CORRIGIDA) ---
    viewCardDetails(id, name) {
        const m = this.currentDate.getMonth(), y = this.currentDate.getFullYear();
        const f = document.getElementById('category-filter')?.value || '';
        
        const txs = this.processedTransactions.filter(t => 
            t.cardId == id && 
            t.effectiveDate.getMonth() === m && 
            t.effectiveDate.getFullYear() === y && 
            (!f || t.category === f)
        ).sort((a,b) => a.effectiveDate - b.effectiveDate);
        this.currentCardTransactions = txs; 
        this.currentCardId = id;
        
        // Calcula previsão da próxima fatura
        const nextDate = new Date(y, m + 1, 1);
        const nm = nextDate.getMonth();
        const ny = nextDate.getFullYear();
        const nextTxs = this.processedTransactions.filter(t => 
            t.cardId == id && 
            t.effectiveDate.getMonth() === nm && 
            t.effectiveDate.getFullYear() === ny
        );
        const nextTotal = nextTxs.reduce((a,b) => a + b.amount, 0);

        Modal.openCardDetails(name, txs, 
            txs.reduce((a,b)=>a+b.amount,0), 
            txs.filter(t=>t.status==='paid').reduce((a,b)=>a+b.amount,0), 
            txs.filter(t=>t.status==='pending').reduce((a,b)=>a+b.amount,0), 
            f,
            nextTotal
        );
    },
    
    toggleChecked(id) { 
        const t = Store.transactions.find(x => x.id === id);
        if(t) { 
            t.checked = !t.checked;
            Store.saveTransaction(t).then(() => {
                if(document.getElementById('card-details-checked')) { 
                    const c = Store.cards.find(x => x.id == this.currentCardId); 
                    if(c) this.viewCardDetails(c.id, c.name); 
                } 
            });
        } 
    },
    
    async payCardInvoice() { 
        if(!confirm("Pagar todas as pendências desta fatura?")) return;
        
        // Opção de gerar lançamento na conta corrente
        const pendingTxs = this.currentCardTransactions.filter(t => t.status === 'pending');
        const totalToPay = pendingTxs.reduce((a,b) => a + b.amount, 0);

        if(totalToPay > 0 && confirm(`Deseja lançar uma despesa de R$ ${this.fmt(totalToPay)} na Conta Corrente referente a este pagamento?`)) {
             const cardName = Store.cards.find(c => c.id == this.currentCardId)?.name || 'Cartão';
             await Store.saveTransaction({
                 id: Date.now(),
                 desc: `Pagamento Fatura ${cardName}`,
                 amount: totalToPay,
                 date: new Date().toISOString().split('T')[0], // Hoje
                 method: 'debit',
                 status: 'paid',
                 type: 'expense',
                 category: 'Pagamento de Fatura',
                 checked: true
             });
        }

        const updates = [];
        for(const t of this.currentCardTransactions) { 
            const tr = Store.transactions.find(x => x.id === t.id);
            if(tr && tr.status === 'pending') { 
                tr.status = 'paid';
                updates.push(Store.saveTransaction(tr));
            }
        }
        Promise.all(updates).then(() => {
            const c = Store.cards.find(x => x.id == this.currentCardId); 
            if(c) this.viewCardDetails(c.id, c.name); 
            this.render(); 
        });
    },

    deleteTransactionFromCard(id) {
        if(confirm('Remover?')) {
            Store.deleteTransaction(id).then(() => {
                const c = Store.cards.find(x => x.id == this.currentCardId); 
                if(c) this.viewCardDetails(c.id, c.name); 
                this.render();
            });
        }
    },

    // --- FUNÇÕES DO CONSELHEIRO/ANÁLISE ---
    calibrateInterest(groupId, totalFuture, count) {
        Modal.close();
        const modal = document.getElementById('modal-calibrate');
        const overlay = document.getElementById('modal-overlay');
        if(modal && overlay) {
            overlay.classList.remove('hidden');
            modal.classList.remove('hidden');
            
            document.getElementById('calib-group-id').value = groupId;
            document.getElementById('calib-total').value = totalFuture;
            document.getElementById('calib-count').value = count;
            document.getElementById('calib-display-total').innerText = this.fmt(totalFuture);
            document.getElementById('calib-display-count').innerText = `${count}x`;
        }
    },

    async runCalibration() {
        const groupId = document.getElementById('calib-group-id').value;
        const totalFuture = parseFloat(document.getElementById('calib-total').value);
        const count = parseInt(document.getElementById('calib-count').value);
        const pv = parseFloat(document.getElementById('calib-value').value);
        if (!pv || pv >= totalFuture) return alert("Valor inválido (deve ser menor que o total).");
        // Fórmula aproximada de juros compostos reversa
        const avgN = count / 2;
        const monthlyRate = (Math.pow(totalFuture / pv, 1/avgN) - 1) * 100;
        
        const updates = [];
        Store.transactions.forEach(t => {
             if(t.status === 'pending' && t.installment_group_id === groupId) {
                 t.interest_rate = parseFloat(monthlyRate.toFixed(2));
                 updates.push(Store.saveTransaction(t));
             }
        });
        await Promise.all(updates);
        alert(`Taxa calibrada: ${monthlyRate.toFixed(2)}% a.m.`);
        Modal.close();
        this.render(); 
    },

    updateCaixinhaSim(income, pct) {
        const val = income * (pct/100);
        this.updateSafe('sim-input-val', pct + '%');
        this.updateSafe('sim-aporte-val', this.fmt(val));
        this.updateSafe('sim-result-6m', this.fmt(val*6));
        this.updateSafe('sim-result-12m', this.fmt(val*12));
        const meta = parseFloat(document.getElementById('sim-meta-text')?.dataset?.meta || 0);
        if(meta > 0 && val > 0) {
             const months = Math.ceil(meta / val);
             const el = document.getElementById('sim-meta-text');
             if(el) el.innerHTML = `Você atingiria sua segurança em <b>${months} meses</b>.`;
        }
    },

    updateSafe(id, val) { 
        const el = document.getElementById(id);
        if(el) el.innerText = val; 
    },
    
    // --- BUSCA E LISTAGEM ---
    renderList() {
        if (this.currentView === 'lancamentos' && window.LancamentosView) {
             const m = this.currentDate.getMonth(), y = this.currentDate.getFullYear();
             const categoryFilter = document.getElementById('category-filter')?.value || '';
             const monthTrans = this.processedTransactions.filter(t => 
                t.effectiveDate.getMonth() === m && 
                t.effectiveDate.getFullYear() === y && 
                (!categoryFilter || t.category === categoryFilter)
             );
             window.LancamentosView.renderList(monthTrans, this);
        }
    },
    
    filterByCategory(name) {
        const el = document.getElementById('category-filter');
        if(el) {
            el.value = name;
            this.navigate('lancamentos');
        }
    }
};

// --- BINDINGS GLOBAIS ---
window.Store = Store;
window.Modal = Modal;
window.DataMgr = DataMgr;
window.App = App;

// Inicialização
window.onload = () => {
    App.init();
    // Configura listeners do Modal de Transação
    const btnNew = document.querySelector('button[onclick="Modal.open(\'transaction\')"]');
    if(btnNew) {
        // Substitui o comportamento padrão para preparar o form corretamente
        btnNew.onclick = (e) => {
            e.preventDefault();
            App.openTransactionModal(); 
        };
    }
    
    // Listeners de tipo (Entrada/Saída)
    document.getElementById('btn-type-in')?.addEventListener('click', () => App.setModalType('income'));
    document.getElementById('btn-type-out')?.addEventListener('click', () => App.setModalType('expense'));
    document.getElementById('t-method')?.addEventListener('change', () => App.toggleCardSelect());
};