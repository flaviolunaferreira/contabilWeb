import { Store } from './Store.js';

export const DataMgr = {
    async export() { 
        const d = {t: Store.transactions, c: Store.cards, cat: Store.categories, r: Store.recurrences}; 
        const a = document.createElement('a'); 
        a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], {type:"application/json"})); 
        a.download = `backup_contabil_${new Date().toISOString().split('T')[0]}.json`; 
        a.click(); 
    },
    async autoBackup() {
        try {
            const d = {t: Store.transactions, c: Store.cards, cat: Store.categories, r: Store.recurrences, date: new Date().toISOString()};
            await window.DB.saveBackup(JSON.stringify(d));
            console.log("Backup automático realizado com sucesso.");
        } catch(e) {
            console.error("Falha no backup automático:", e);
        }
    },
    import(e) { 
        const r = new FileReader(); 
        r.onload = async(ev) => { 
            try {
                const d = JSON.parse(ev.target.result); 
                if(confirm("Isso irá mesclar os dados importados com os atuais. Continuar?")) { 
                    if(d.t) for(const x of d.t) await window.DB.saveTransaction(x); 
                    if(d.c) for(const x of d.c) await window.DB.saveCard(x); 
                    if(d.cat) for(const x of d.cat) await window.DB.addCategory(x); 
                    if(d.r) for(const x of d.r) await window.DB.saveRecurring(x); 
                    window.location.reload(); 
                }
            } catch(err) {
                alert("Erro ao importar arquivo: " + err.message);
            }
        }; 
        if(e.target.files[0]) r.readAsText(e.target.files[0]); 
    },
    async nuke() { 
        if(confirm("TEM CERTEZA? Isso apagará TODOS os dados para sempre.")) { 
            await window.DB.nuke(); 
            window.location.reload(); 
        } 
    },
    async seed() { 
        if(confirm("Gerar dados de teste?")) { 
            await window.DB.seed(); 
            window.location.reload(); 
        } 
    },
    async deleteById() { 
        const id = document.getElementById('config-del-id').value; 
        if(id) { 
            await Store.deleteTransaction(id); 
            alert("Registro apagado."); 
            // Assume que App está global, ou recarrega
            if(window.App) window.App.render();
        } 
    },
    async deleteByDesc() { 
        const d = document.getElementById('config-del-desc').value.trim().toLowerCase(); 
        if(d && confirm(`Apagar todas as transações que começam com "${d}"?`)) { 
            const t = Store.transactions.filter(x => x.desc.toLowerCase().startsWith(d)); 
            for(const x of t) await window.DB.deleteTransaction(x.id); 
            window.location.reload(); 
        } 
    }
};