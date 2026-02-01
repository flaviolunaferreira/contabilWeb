export default class DashboardView {
  static render(container, { store, app }) {
    const m = app.currentDate.getMonth();
    const y = app.currentDate.getFullYear();
    const today = new Date();
    today.setHours(0,0,0,0);

    const monthTrans = app.processedTransactions.filter(t => 
        t.effectiveDate.getMonth() === m && 
        t.effectiveDate.getFullYear() === y
    );

    const incReal = monthTrans.filter(t => t.type === 'income' && t.status === 'paid').reduce((a, t) => a + t.amount, 0);
    const incPend = monthTrans.filter(t => t.type === 'income' && t.status === 'pending').reduce((a, t) => a + t.amount, 0);
    const expReal = monthTrans.filter(t => t.type === 'expense' && t.status === 'paid').reduce((a, t) => a + t.amount, 0);
    const expPend = monthTrans.filter(t => t.type === 'expense' && t.status === 'pending').reduce((a, t) => a + t.amount, 0);
    const totalInc = incReal + incPend;
    const totalExp = expReal + expPend;
    const projBalance = totalInc - totalExp;

    const allPaidInc = app.processedTransactions.filter(t => t.status === 'paid' && t.type === 'income').reduce((a,t)=>a+t.amount,0);
    const allPaidExp = app.processedTransactions.filter(t => t.status === 'paid' && t.type === 'expense').reduce((a,t)=>a+t.amount,0);
    const currentCash = allPaidInc - allPaidExp;
    const freeBalance = currentCash - expPend;

    app.updateSafe('kpi-income', app.fmt(totalInc));
    app.updateSafe('kpi-inc-real', app.fmt(incReal));
    app.updateSafe('kpi-inc-pend', app.fmt(incPend));
    app.updateSafe('kpi-expense', app.fmt(totalExp));
    app.updateSafe('kpi-exp-real', app.fmt(expReal));
    app.updateSafe('kpi-exp-pend', app.fmt(expPend));
    app.updateSafe('kpi-projected', app.fmt(projBalance));
    app.updateSafe('kpi-free-balance', app.fmt(freeBalance));
    app.updateSafe('kpi-current-cash', app.fmt(currentCash));
    app.updateSafe('kpi-reserve', '- ' + app.fmt(expPend));

    // Injeção do HTML do template
    container.innerHTML = document.getElementById('view-dashboard').innerHTML;

    // Sincronização para evitar quadros em branco
    setTimeout(() => {
        this.renderMainChart(m, y, today, app, currentCash);
        this.renderCategoryChart(monthTrans, store, app);
        this.renderBudgetProgress(monthTrans, store, app);
        this.renderDashboardSummary(monthTrans, app);
    }, 50);
  }

  static renderMainChart(m, y, today, app, currentCash) {
    const ctx = document.getElementById('mainChart');
    if (!ctx) return;
    if (window.mainChartInstance) {
        window.mainChartInstance.destroy();
        window.mainChartInstance = null;
    }
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const labels = [];
    const dataReal = [];
    const dataProj = [];
    const startOfMonth = new Date(y, m, 1);
    let saldoInicialReal = 0;
    let saldoInicialProj = 0;

    app.processedTransactions.forEach(t => {
        if (t.effectiveDate < startOfMonth) {
            const val = (t.type === 'income' ? t.amount : -t.amount);
            saldoInicialProj += val;
            if (t.status === 'paid') saldoInicialReal += val;
        }
    });
    let accReal = saldoInicialReal;
    let accProj = saldoInicialProj;

    for (let d = 1; d <= daysInMonth; d++) {
        labels.push(d);
        const txsDia = app.processedTransactions.filter(t => 
            t.effectiveDate.getDate() === d && 
            t.effectiveDate.getMonth() === m && 
            t.effectiveDate.getFullYear() === y
        );
        let deltaReal = 0;
        let deltaProj = 0;
        txsDia.forEach(t => {
            const val = (t.type === 'income' ? t.amount : -t.amount);
            deltaProj += val;
            if (t.status === 'paid') deltaReal += val;
        });
        accProj += deltaProj;
        accReal += deltaReal;
        dataProj.push(accProj);
        dataReal.push(accReal);
    }

    window.mainChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                { label: 'Saldo Real (Banco)', data: dataReal, borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.1)', borderWidth: 3, tension: 0.3, fill: true, pointRadius: 2, spanGaps: true },
                { label: 'Projeção (Planejado)', data: dataProj, borderColor: '#6366f1', borderDash: [5, 5], borderWidth: 2, tension: 0.3, fill: false, pointRadius: 0, hitRadius: 10 }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { 
                legend: { position: 'bottom' },
                tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${app.fmt(c.raw)}` } } 
            },
            scales: { 
                y: { beginAtZero: false, grid: { color: '#f1f5f9' }, ticks: { callback: (v) => v.toLocaleString('pt-BR', {style:'currency', currency:'BRL', maximumSignificantDigits:3}) } }, 
                x: { grid: { display: false } } 
            }
        }
    });
  }

  static renderCategoryChart(monthTrans, store, app) {
    const containerCanvas = document.getElementById('categoryChart');
    if(!containerCanvas) return;
    
    if(window.categoryChartInstance) {
        window.categoryChartInstance.destroy();
        window.categoryChartInstance = null;
    }
    
    const expenses = monthTrans.filter(t => t.type === 'expense');
    if (expenses.length === 0) return;

    const dataObj = {};
    expenses.forEach(t => {
        const cat = t.category || 'Outros';
        dataObj[cat] = (dataObj[cat] || 0) + t.amount;
    });

    window.categoryChartInstance = new Chart(containerCanvas, {
        type: 'doughnut',
        data: {
            labels: Object.keys(dataObj),
            datasets: [{ 
                data: Object.values(dataObj), 
                backgroundColor: Object.keys(dataObj).map(l => store.getCategory(l).color), 
                borderWidth: 0, 
                hoverOffset: 4 
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11 } } } },
            cutout: '75%'
        }
    });
  }

  static renderBudgetProgress(monthTrans, store, app) {
    const container = document.getElementById('budget-progress-container');
    if(!container) return;
    const expenses = monthTrans.filter(t => t.type === 'expense');
    const hasBudgets = store.categories.some(c => c.budget_limit > 0);

    if (expenses.length === 0 && !hasBudgets) {
        container.innerHTML = `<div class="col-span-full text-center text-slate-400 py-8">Sem orçamento definido.</div>`;
        return;
    }

    const catPerf = store.categories.map(c => {
        const spent = expenses.filter(t => t.category === c.name).reduce((a, b) => a + b.amount, 0);
        return { ...c, spent, diff: spent - (c.budget_limit || 0) };
    }).filter(c => c.spent > 0 || c.budget_limit > 0);
    catPerf.sort((a, b) => b.diff - a.diff);

    let html = `<div class="overflow-x-auto w-full"><table class="w-full text-xs text-left">
        <thead><tr class="bg-slate-50 text-slate-500 border-b"><th class="p-3">Categoria</th><th class="p-3 text-right">Meta</th><th class="p-3 text-right">Gasto</th><th class="p-3 text-center">Status</th></tr></thead><tbody>`;
    catPerf.forEach(c => {
        let status = 'OK', style = 'bg-emerald-100 text-emerald-700';
        if (c.budget_limit === 0) { status = 'Livre'; style = 'bg-slate-100 text-slate-600'; }
        else if (c.spent > c.budget_limit) { status = 'Estourou'; style = 'bg-rose-100 text-rose-700 font-bold'; }
        else if (c.spent > c.budget_limit * 0.9) { status = 'Alerta'; style = 'bg-amber-100 text-amber-700'; }

        html += `<tr class="border-b border-slate-100 hover:bg-slate-50">
            <td class="p-3 font-bold text-slate-700 flex items-center gap-2">
                <div class="w-2 h-2 rounded-full" style="background:${c.color}"></div> ${c.name}
            </td>
            <td class="p-3 text-right text-slate-500">${c.budget_limit ? app.fmt(c.budget_limit) : '-'}</td>
            <td class="p-3 text-right font-bold text-slate-800">${app.fmt(c.spent)}</td>
            <td class="p-3 text-center"><span class="px-2 py-1 rounded ${style} text-[10px] uppercase font-bold">${status}</span></td>
        </tr>`;
    });
    html += '</tbody></table></div>';
    container.innerHTML = html;
  }

  static renderDashboardSummary(monthTrans, app) {
    const tbody = document.getElementById('dashboard-summary-table');
    if(!tbody) return;
    const groups = {};
    monthTrans.forEach(t => {
        const d = t.effectiveDate.getDate();
        if(!groups[d]) groups[d] = { in: 0, out: 0 };
        if(t.type === 'income') groups[d].in += t.amount; else groups[d].out += t.amount;
    });
    const days = Object.keys(groups).sort((a,b) => a - b);
    if(days.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-slate-400 italic">Nenhum movimento.</td></tr>';
        return;
    }
    let html = '';
    days.forEach(d => {
        const g = groups[d];
        const res = g.in - g.out;
        html += `<tr class="border-b border-slate-100 hover:bg-slate-50">
            <td class="p-3 font-bold text-slate-700">Dia ${d}</td>
            <td class="p-3 text-center">-</td>
            <td class="p-3 text-right text-emerald-600 font-bold">${g.in > 0 ? app.fmt(g.in) : '-'}</td>
            <td class="p-3 text-right text-rose-600 font-bold">${g.out > 0 ? app.fmt(g.out) : '-'}</td>
            <td class="p-3 text-right font-black ${res >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${app.fmt(res)}</td>
            <td class="p-3 text-right"><i class="fas fa-check-circle text-emerald-200"></i></td>
        </tr>`;
    });
    tbody.innerHTML = html;
  }
}