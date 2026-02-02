import { calculate5thBusinessDay } from '../utils/helpers.js';

export const Store = {
    transactions: [],
    cards: [],
    recurrences: [],
    categories: [],

    async init() {
        try {
            this.transactions = await window.DB.getAllTransactions() || [];
            this.cards = await window.DB.getAllCards() || [];
            this.recurrences = await window.DB.getRecurring() || [];
            
            const dbCats = await window.DB.getAllCategories() || [];
            if (!dbCats || dbCats.length === 0) {
                 const defaults = [
                    {name: 'Salário', type: 'income', color: '#059669', icon: 'fa-money-bill'}, 
                    {name: 'Alimentação', type: 'variable', color: '#f59e0b', icon: 'fa-utensils'}, 
                    {name: 'Moradia', type: 'fixed', color: '#3b82f6', icon: 'fa-home'}
                 ];
                 for(const c of defaults) await window.DB.addCategory(c);
                 this.categories = await window.DB.getAllCategories();
            } else {
                 this.categories = dbCats;
            }
            this.categories.sort((a,b) => a.name.localeCompare(b.name));
            await this.checkRecurringGenerator();
            await this.migrateData(); // FASE 2: Migração de dados antigos
        } catch(e) { 
            console.error("Erro no Store:", e); 
        }
    },

    // FASE 2: Garante que transações antigas tenham effective_date persistido
    async migrateData() {
        const updates = [];
        for(const t of this.transactions) {
            if(!t.effective_date) {
                let effDate = new Date(t.date + 'T00:00:00');
                
                // Lógica de 5º dia útil
                if (t.type === 'income' && t.use5thDay) {
                    effDate.setDate(calculate5thBusinessDay(effDate.getFullYear(), effDate.getMonth()));
                }
                
                // Lógica de Cartão de Crédito
                if (t.method === 'credit' && t.cardId) {
                    const card = this.cards.find(c => c.id == t.cardId);
                    if (card) {
                        const originalDate = new Date(t.date + 'T00:00:00');
                        effDate.setDate(1);
                        if (originalDate.getDate() >= card.closing) effDate.setMonth(effDate.getMonth() + 1);
                        if (card.due < card.closing) effDate.setMonth(effDate.getMonth() + 1);
                        effDate.setDate(card.due);
                    }
                }
                
                const isoEff = `${effDate.getFullYear()}-${String(effDate.getMonth()+1).padStart(2,'0')}-${String(effDate.getDate()).padStart(2,'0')}`;
                t.effective_date = isoEff;
                updates.push(window.DB.saveTransaction(t));
            }
        }
        
        if(updates.length > 0) {
            console.log(`[Migração FASE 2] Atualizando datas efetivas de ${updates.length} transações...`);
            await Promise.all(updates);
            this.transactions = await window.DB.getAllTransactions();
        }
    },

    async checkRecurringGenerator() {
        if(!this.recurrences.length) return;
        const now = new Date();
        let generated = false;
        
        for(const rule of this.recurrences) {
            let lastGen = rule.last_generation_date ? new Date(rule.last_generation_date) : new Date(now.getFullYear(), now.getMonth() - 1, 1);
            let startDate = new Date(lastGen); 
            startDate.setMonth(startDate.getMonth() + 1); 
            startDate.setDate(1);
            
            // Gera até o mês atual
            let end = new Date(now.getFullYear(), now.getMonth(), 1);
            
            while(startDate <= end) {
                const day = Math.min(rule.day, new Date(startDate.getFullYear(), startDate.getMonth()+1, 0).getDate());
                const dateStr = `${startDate.getFullYear()}-${String(startDate.getMonth()+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
                
                const alreadyExists = this.transactions.some(t => t.recurrence_id === rule.id && t.date === dateStr);
                
                if(!alreadyExists) {
                    await window.DB.saveTransaction({
                        id: Math.floor(Date.now() + Math.random() * 100000), 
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
                startDate.setMonth(startDate.getMonth() + 1);
            }
            // Atualiza a data da última geração para evitar loop infinito
            if(generated) {
                const newLastDate = `${end.getFullYear()}-${String(end.getMonth()+1).padStart(2,'0')}-01`;
                await window.DB.saveRecurring({ ...rule, last_generation_date: newLastDate });
            }
        }
        if(generated) this.transactions = await window.DB.getAllTransactions();
    },

    getCategory(name) { 
        return this.categories.find(c => c.name === name) || {name: name, type: 'variable', color: '#94a3b8', icon: 'fa-tag'}; 
    },

    // Wrappers para o DB
    async saveTransaction(t) { await window.DB.saveTransaction(t); await this.init(); },
    async deleteTransaction(id) { await window.DB.deleteTransaction(id); await this.init(); },
    async saveCard(c) { await window.DB.saveCard(c); await this.init(); },
    async deleteCard(id) { await window.DB.deleteCard(id); await this.init(); },
    async saveRecurring(r) { await window.DB.saveRecurring(r); await this.init(); },
    async deleteRecurring(id) { await window.DB.deleteRecurring(id); await this.init(); },
    
    async addCategory(catObj) {
        if(typeof catObj === 'string') catObj = { name: catObj.trim(), type: 'variable' };
        if (catObj.name && !this.categories.some(c => c.name === catObj.name)) {
            await window.DB.addCategory(catObj); await this.init(); return true;
        }
        return false;
    },
    async updateCategoryBudget(name, amount) { 
        const cat = this.categories.find(c => c.name === name); 
        if(cat) { cat.budget_limit = parseFloat(amount)||0; await window.DB.updateCategory(cat); } 
    },
    async updateCategoryDetails(catObj) { 
        const cat = this.categories.find(c => c.name === catObj.name); 
        if(cat) { 
            Object.assign(cat, catObj); 
            await window.DB.updateCategory(cat); 
            await this.init(); 
            return true;
        } 
        return false; 
    },
    async deleteCategory(name) { 
        await window.DB.deleteCategory(name); await this.init(); 
    }
};