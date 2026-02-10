// [FILEPATH:src/backend/schema.js]
const schema = `
    PRAGMA journal_mode = WAL;
    
    -- Tabela de Categorias
    CREATE TABLE IF NOT EXISTS categorias (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL UNIQUE,
        tipo TEXT NOT NULL, -- receita, despesa, investimento
        fluxo_caixa TEXT DEFAULT 'variavel',
        teto_orcamento REAL DEFAULT 0,
        essencial BOOLEAN DEFAULT 1,
        cor_hex TEXT DEFAULT '#94a3b8',
        icon TEXT DEFAULT 'fa-tag'
    );

    -- Tabela de Cartões
    CREATE TABLE IF NOT EXISTS cartoes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        limite_total REAL DEFAULT 0,
        dia_fechamento INTEGER NOT NULL,
        dia_vencimento INTEGER NOT NULL
    );

    -- Tabela de Transações
    CREATE TABLE IF NOT EXISTS transacoes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        descricao TEXT NOT NULL,
        valor REAL NOT NULL,
        data_compra TEXT NOT NULL,
        data_efetiva TEXT NOT NULL,
        tipo TEXT NOT NULL, -- receita, despesa
        metodo TEXT NOT NULL, -- credito, debito, dinheiro, pix
        status TEXT NOT NULL, -- pago, pendente
        cartao_id INTEGER,
        categoria_id INTEGER,
        categoria_nome_snapshot TEXT,
        auditado BOOLEAN DEFAULT 0,
        id_parcelamento TEXT,
        taxa_juros_impl REAL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(cartao_id) REFERENCES cartoes(id) ON DELETE SET NULL,
        FOREIGN KEY(categoria_id) REFERENCES categorias(id) ON DELETE SET NULL
    );

    -- Tabela de Recorrências
    CREATE TABLE IF NOT EXISTS recorrencias (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        descricao TEXT NOT NULL,
        valor REAL NOT NULL,
        dia_geracao INTEGER NOT NULL,
        categoria_id INTEGER REFERENCES categorias(id) ON DELETE SET NULL,
        ultima_geracao TEXT,
        ativo BOOLEAN DEFAULT 1
    );

    -- Tabela de Orçamentos
    CREATE TABLE IF NOT EXISTS orcamentos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mes INTEGER NOT NULL,
        ano INTEGER NOT NULL,
        categoria_id INTEGER NOT NULL REFERENCES categorias(id),
        valor_previsto REAL NOT NULL,
        UNIQUE(mes, ano, categoria_id)
    );

    -- Tabela de Auditoria
    CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entidade TEXT NOT NULL,
        entidade_id INTEGER,
        acao TEXT NOT NULL,
        detalhes TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Tabela de Backups
    CREATE TABLE IF NOT EXISTS backups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome_arquivo TEXT NOT NULL,
        caminho TEXT NOT NULL,
        tamanho_bytes INTEGER,
        data_criacao DATETIME DEFAULT CURRENT_TIMESTAMP,
        tipo TEXT DEFAULT 'auto'
    );

    -- VIEWS DE COMPATIBILIDADE (Para o sistema antigo não quebrar)
    DROP VIEW IF EXISTS transactions;
    CREATE VIEW transactions AS
    SELECT 
        t.id, t.descricao AS desc, t.valor AS amount, t.data_compra AS date, t.data_efetiva AS effective_date,
        CASE WHEN t.tipo = 'receita' THEN 'income' ELSE 'expense' END AS type,
        CASE WHEN t.metodo = 'credito' THEN 'credit' WHEN t.metodo = 'debito' THEN 'debit' ELSE 'money' END AS method,
        CASE WHEN t.status = 'pago' THEN 'paid' ELSE 'pending' END AS status,
        t.cartao_id AS cardId, COALESCE(c.nome, t.categoria_nome_snapshot) AS category, t.auditado AS checked,
        t.id_parcelamento AS installment_group_id, t.taxa_juros_impl AS interest_rate, 0 AS use5thDay
    FROM transacoes t LEFT JOIN categorias c ON t.categoria_id = c.id;

    DROP VIEW IF EXISTS cards;
    CREATE VIEW cards AS
    SELECT id, nome AS name, limite_total AS limit_val, dia_fechamento AS closing, dia_vencimento AS due FROM cartoes;

    DROP VIEW IF EXISTS category_meta;
    CREATE VIEW category_meta AS
    SELECT id, nome AS name, CASE WHEN tipo='receita' THEN 'income' ELSE 'variable' END AS type, cor_hex AS color, teto_orcamento AS budget_limit, essencial AS is_essential, icon FROM categorias;

    DROP VIEW IF EXISTS recurring_expenses;
    CREATE VIEW recurring_expenses AS
    SELECT r.id, r.descricao AS desc, r.valor AS amount, r.dia_geracao AS day, c.nome AS category, r.ultima_geracao AS last_generation_date, r.ativo AS active FROM recorrencias r LEFT JOIN categorias c ON r.categoria_id = c.id;
`;

module.exports = schema;