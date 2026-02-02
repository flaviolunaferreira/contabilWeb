// View Conselheiro
export default class ConselheiroView {
  static render(container, {store, app}) {
    if (!container) return;
    container.innerHTML = this.analyzeFinancialHealth(store, app);
  }

  static analyzeFinancialHealth(store, app) {
    const m = app.currentDate.getMonth();
    const y = app.currentDate.getFullYear();
    
    // --- DADOS BÁSICOS ---
    const monthTrans = app.processedTransactions.filter(t => 
        t.effectiveDate.getMonth() === m && 
        t.effectiveDate.getFullYear() === y
    );

    const totalIncome = monthTrans.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
    
    // --- 1. REGRA DE ENDIVIDAMENTO (Cartão vs Renda) ---
    const cardExpenses = monthTrans.filter(t => t.method === 'credit').reduce((a, t) => a + t.amount, 0);
    const debtRatio = totalIncome > 0 ? (cardExpenses / totalIncome) * 100 : 0;
    
    // --- 2. REGRA DE SOBREVIVÊNCIA (Reserva) ---
    // Custo de Vida Médio (Últimos 3 meses)
    let totalExpenses3Months = 0;
    let monthsCount = 0;
    
    // Itera 0, 1, 2 (Mês atual e 2 anteriores)
    for (let i = 0; i < 3; i++) {
        const d = new Date(y, m - i, 1);
        const txs = app.processedTransactions.filter(t => 
            t.effectiveDate.getMonth() === d.getMonth() && 
            t.effectiveDate.getFullYear() === d.getFullYear() &&
            t.type === 'expense'
        );
        if (txs.length > 0) {
            totalExpenses3Months += txs.reduce((a, t) => a + t.amount, 0);
            monthsCount++;
        }
    }
    const monthlyCost = monthsCount > 0 ? totalExpenses3Months / monthsCount : 0;
    
    // Patrimônio Líquido (Saldo Acumulado Real)
    const allPaidInc = app.processedTransactions.filter(t => t.status === 'paid' && t.type === 'income').reduce((a,t)=>a+t.amount,0);
    const allPaidExp = app.processedTransactions.filter(t => t.status === 'paid' && t.type === 'expense').reduce((a,t)=>a+t.amount,0);
    const currentCash = allPaidInc - allPaidExp;
    
    const survivalMonths = monthlyCost > 0 ? currentCash / monthlyCost : 0;

    // --- 3. REGRA DE FLUXO DE CAIXA (Sobra Livre) ---
    const totalExp = monthTrans.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
    const projBalance = totalIncome - totalExp;

    // --- GERAÇÃO DO HTML ---
    let html = '<div class="animate-fade-in-up space-y-6">';

    // CARD 1: ENDIVIDAMENTO
    if (debtRatio > 40) {
        html += `
        <div class="glass-card p-6 border-l-4 border-rose-500 bg-rose-50/30">
            <div class="flex items-start gap-4">
                <div class="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center text-rose-600 shrink-0">
                    <i class="fas fa-fire-extinguisher text-xl"></i>
                </div>
                <div>
                    <h3 class="font-black text-rose-700 text-lg">Alerta de Bola de Neve</h3>
                    <p class="text-sm text-slate-600 mt-1">
                        Suas faturas de cartão somam <b>${app.fmt(cardExpenses)}</b>, o que representa <b>${debtRatio.toFixed(1)}%</b> da sua renda mensal.
                    </p>
                    <p class="text-sm font-bold text-rose-600 mt-2">
                        <i class="fas fa-exclamation-circle"></i> Pare de usar o cartão imediatamente. Você comprometeu quase metade da sua renda futura.
                    </p>
                </div>
            </div>
        </div>`;
    } else {
        html += `
        <div class="glass-card p-6 border-l-4 border-emerald-500 bg-emerald-50/30">
            <div class="flex items-start gap-4">
                <div class="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                    <i class="fas fa-check-circle text-xl"></i>
                </div>
                <div>
                    <h3 class="font-black text-emerald-700 text-lg">Uso Saudável do Crédito</h3>
                    <p class="text-sm text-slate-600 mt-1">
                        O cartão compromete apenas <b>${debtRatio.toFixed(1)}%</b> da sua renda. Continue assim!
                    </p>
                </div>
            </div>
        </div>`;
    }

    // CARD 2: SOBREVIVÊNCIA
    let survColor = 'amber';
    let survIcon = 'fa-shield-alt';
    let survMsg = `Você tem uma reserva de segurança para <b>${survivalMonths.toFixed(1)} meses</b>. O ideal é buscar pelo menos 6 meses.`;
    
    if (survivalMonths < 1) {
        survColor = 'rose';
        survIcon = 'fa-ambulance';
        survMsg = `Alerta CRÍTICO. Você tem caixa para apenas <b>${survivalMonths.toFixed(1)} meses</b>. Se sua renda parar hoje, você não paga as contas do mês.`;
    } else if (survivalMonths > 6) {
        survColor = 'emerald';
        survIcon = 'fa-trophy';
        survMsg = `Parabéns! Sua reserva está sólida, cobrindo <b>${survivalMonths.toFixed(1)} meses</b> do seu custo de vida.`;
    }

    html += `
    <div class="glass-card p-6 border-l-4 border-${survColor}-500 bg-${survColor}-50/30">
        <div class="flex items-start gap-4">
            <div class="w-12 h-12 rounded-full bg-${survColor}-100 flex items-center justify-center text-${survColor}-600 shrink-0">
                <i class="fas ${survIcon} text-xl"></i>
            </div>
            <div>
                <h3 class="font-black text-${survColor}-700 text-lg">Reserva de Sobrevivência</h3>
                <p class="text-sm text-slate-600 mt-1">
                    Custo de Vida Médio: <b>${app.fmt(monthlyCost)}</b> <br>
                    Patrimônio Líquido: <b>${app.fmt(currentCash)}</b>
                </p>
                <p class="text-sm font-bold text-${survColor}-600 mt-2">
                    ${survMsg}
                </p>
            </div>
        </div>
    </div>`;

    // CARD 3: FLUXO DE CAIXA
    if (projBalance < 0) {
        const variableCats = store.categories.filter(c => c.type === 'variable').map(c => c.name);
        const expensesByCat = {};
        
        monthTrans.filter(t => t.type === 'expense' && variableCats.includes(t.category)).forEach(t => {
            expensesByCat[t.category] = (expensesByCat[t.category] || 0) + t.amount;
        });

        const sortedCats = Object.entries(expensesByCat).sort((a, b) => b[1] - a[1]).slice(0, 3);
        
        let suggestionHtml = '';
        if (sortedCats.length > 0) {
            const topCat = sortedCats[0];
            const cutAmount = topCat[1] * 0.2;
            suggestionHtml = `
            <div class="mt-3 bg-white p-3 rounded-lg border border-slate-200">
                <p class="text-xs font-bold text-slate-500 uppercase mb-2">Plano de Ação Sugerido:</p>
                <ul class="text-sm text-slate-700 space-y-1">
                    ${sortedCats.map(([cat, val]) => `<li>• <b>${cat}</b>: ${app.fmt(val)} (Cortar ${app.fmt(val * 0.2)})</li>`).join('')}
                </ul>
                <p class="text-xs font-bold text-indigo-600 mt-2">
                    💡 Se você economizar <b>${app.fmt(cutAmount)}</b> em ${topCat[0]}, já ajuda a fechar a conta!
                </p>
            </div>`;
        }

        html += `
        <div class="glass-card p-6 border-l-4 border-indigo-500 bg-indigo-50/30">
            <div class="flex items-start gap-4">
                <div class="w-12 h-12 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                    <i class="fas fa-search-dollar text-xl"></i>
                </div>
                <div class="w-full">
                    <h3 class="font-black text-indigo-700 text-lg">Ajuste de Fluxo de Caixa</h3>
                    <p class="text-sm text-slate-600 mt-1">
                        Sua projeção fecha negativa em <b class="text-rose-600">${app.fmt(projBalance)}</b>.
                    </p>
                    ${suggestionHtml}
                </div>
            </div>
        </div>`;
    } else {
        html += `
        <div class="glass-card p-6 border-l-4 border-emerald-500 bg-emerald-50/30">
            <div class="flex items-start gap-4">
                <div class="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                    <i class="fas fa-piggy-bank text-xl"></i>
                </div>
                <div>
                    <h3 class="font-black text-emerald-700 text-lg">Fluxo Positivo</h3>
                    <p class="text-sm text-slate-600 mt-1">
                        Sua projeção indica uma sobra de <b>${app.fmt(projBalance)}</b> este mês.
                        Considere investir esse valor para aumentar sua Reserva de Sobrevivência.
                    </p>
                </div>
            </div>
        </div>`;
    }

    html += '</div>';
    return html;
  }
}
