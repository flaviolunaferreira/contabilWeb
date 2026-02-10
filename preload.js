// [FILEPATH:preload.js]
const { contextBridge, ipcRenderer } = require('electron');

// ==========================================
// API V3 (O FUTURO - NOVOS MÓDULOS)
// ==========================================
contextBridge.exposeInMainWorld('api', {
    // Módulo de Auditoria
    audit: {
        listar: (limit) => ipcRenderer.invoke('api-audit-listar', limit),
        integridade: () => ipcRenderer.invoke('api-audit-integridade')
    },
    // Módulo de Backup
    backup: {
        criar: (tipo) => ipcRenderer.invoke('api-backup-criar', tipo),
        listar: () => ipcRenderer.invoke('api-backup-listar')
    },
    // Módulo de Orçamentos
    orcamentos: {
        relatorio: (params) => ipcRenderer.invoke('api-orcamento-relatorio', params),
        definir: (params) => ipcRenderer.invoke('api-orcamento-definir', params)
    },
    // Módulo de Fluxo de Caixa
    fluxo: {
        futuro: (meses) => ipcRenderer.invoke('api-fluxo-futuro', meses)
    },
    // --- NOVO: Módulo de Sistema & Migração ---
    sistema: {
        selecionarArquivo: () => ipcRenderer.invoke('api-sistema-selecionar-arquivo'),
        migrarManual: (path) => ipcRenderer.invoke('api-sistema-migrar-manual', path)
    }
});

// ==========================================
// SHIM DE COMPATIBILIDADE (O PASSADO - UI ATUAL)
// ==========================================
// Mantém a interface exata que o script.js e Store.js esperam.
// Por baixo dos panos, redireciona para o novo banco de dados v3.
contextBridge.exposeInMainWorld('DB', {
    // Transações
    getAllTransactions: () => ipcRenderer.invoke('legacy-get-transactions'),
    saveTransaction: (t) => ipcRenderer.invoke('legacy-save-transaction', t),
    deleteTransaction: (id) => ipcRenderer.invoke('legacy-delete-transaction', id),
    
    // Cartões
    getAllCards: () => ipcRenderer.invoke('legacy-get-cards'),
    saveCard: (c) => ipcRenderer.invoke('legacy-save-card', c),
    deleteCard: (id) => ipcRenderer.invoke('legacy-delete-card', id),
    
    // Categorias
    getAllCategories: () => ipcRenderer.invoke('legacy-get-categories'),
    addCategory: (c) => ipcRenderer.invoke('legacy-add-category', c),
    deleteCategory: (name) => ipcRenderer.invoke('legacy-delete-category', name),
    // No legado, addCategory fazia upsert, então update mapeia para add
    updateCategory: (c) => ipcRenderer.invoke('legacy-add-category', c),
    
    // Recorrências
    getRecurring: () => ipcRenderer.invoke('legacy-get-recurring'),
    saveRecurring: (r) => ipcRenderer.invoke('legacy-save-recurring', r),
    deleteRecurring: (id) => ipcRenderer.invoke('legacy-delete-recurring', id)
});