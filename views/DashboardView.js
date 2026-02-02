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
    
    // Adiciona container para o novo gráfico se não existir no template base
    const chartsGrid = container.querySelector('.grid.grid-cols-1.lg\\:grid-cols-2');
    if(chartsGrid && !document.getElementById('patrimonyChart')) {
        const newCard = document.createElement('div');
        newCard.className = 'glass-card p-6 col-span-1 lg:col-span-2 mt-6';
        newCard.innerHTML = `
            <h3 class="font-bold text-slate-700 mb-4 flex items-center gap-2"><i class="fas fa-chart-line text-indigo-500"></i> Evolução Patrimonial (6 Meses)</h3>
            <div class="h-64"><canvas id="patrimonyChart"></canvas></div>
        `;
        chartsGrid.parentNode.insertBefore(newCard, chartsGrid.nextSibling);
    }

    // Sincronização para evitar quadros em branco
    setTimeout(() => {
        this.renderMainChart(m, y, today, app, currentCash);
        this.renderCategoryChart(monthTrans, store, app);
        this.renderPatrimonyChart(m, y, app);
        this.renderBudgetProgress(monthTrans, store, app);
        this.renderDashboardSummary(null, app); // Passa null para forçar uso dos inputs
        this.renderAgenda(app); // CORREÇÃO: Chamada da função que faltava
    }, 50);
  }

  static renderPatrimonyChart(currentM, currentY, app) {
      const ctx = document.getElementById('patrimonyChart');
      if (!ctx) return;
      
      // Calcula últimos 6 meses
      const labels = [];
      const dataNet = [];
      const dataInc = [];
      const dataExp = [];
      
      for(let i = 5; i >= 0; i--) {
          const d = new Date(currentY, currentM - i, 1);
          const monthName = d.toLocaleString('pt-BR', { month: 'short' });
          labels.push(monthName);
          
          // Filtra transações até o fim deste mês específico para saldo acumulado
          const endOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0);
          
          // Saldo Acumulado (Patrimônio) até o momento
          let acc = 0;
          app.processedTransactions.forEach(t => {
              if(t.effectiveDate <= endOfMonth && t.status === 'paid') {
                  acc += (t.type === 'income' ? t.amount : -t.amount);
              }
          });
          dataNet.push(acc);

          // Movimentação do Mês
          const txsMonth = app.processedTransactions.filter(t => 
              t.effectiveDate.getMonth() === d.getMonth() && 
              t.effectiveDate.getFullYear() === d.getFullYear() &&
              t.status === 'paid'
          );
          dataInc.push(txsMonth.filter(t => t.type === 'income').reduce((a,b)=>a+b.amount,0));
          dataExp.push(txsMonth.filter(t => t.type === 'expense').reduce((a,b)=>a+b.amount,0));
      }

      new Chart(ctx, {
          type: 'bar',
          data: {
              labels: labels,
              datasets: [
                  {
                      label: 'Patrimônio Líquido',
                      data: dataNet,
                      type: 'line',
                      borderColor: '#6366f1',
                      backgroundColor: '#6366f1',
                      borderWidth: 3,
                      tension: 0.4,
                      yAxisID: 'y'
                  },
                  {
                      label: 'Receitas',
                      data: dataInc,
                      backgroundColor: 'rgba(16, 185, 129, 0.6)',
                      borderRadius: 4,
                      yAxisID: 'y1'
                  },
                  {
                      label: 'Despesas',
                      data: dataExp,
                      backgroundColor: 'rgba(244, 63, 94, 0.6)',
                      borderRadius: 4,
                      yAxisID: 'y1'
                  }
              ]
          },
          options: {
              responsive: true,
              maintainAspectRatio: false,
              interaction: { mode: 'index', intersect: false },
              scales: {
                  y: { 
                      type: 'linear', 
                      display: true, 
                      position: 'left',
                      grid: { display: false }
                  },
                  y1: { 
                      type: 'linear', 
                      display: true, 
                      position: 'right', 
                      grid: { color: '#f1f5f9' },
                      ticks: { display: false } // Oculta valores do eixo secundário para limpar visual
                  },
                  x: { grid: { display: false } }
              },
              plugins: {
                  tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${app.fmt(c.raw)}` } }
              }
          }
      });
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

  static renderDashboardSummary(ignored, app) {
    const tbody = document.getElementById('dashboard-summary-table');
    if(!tbody) return;

    // Configuração de Datas (Default: Mês Atual)
    const startEl = document.getElementById('summary-start');
    const endEl = document.getElementById('summary-end');
    const btnFilter = document.getElementById('btn-filter-summary');

    if (startEl && !startEl.value) {
        const y = app.currentDate.getFullYear();
        const m = String(app.currentDate.getMonth() + 1).padStart(2, '0');
        startEl.value = `${y}-${m}-01`;
    }
    if (endEl && !endEl.value) {
        const lastDay = new Date(app.currentDate.getFullYear(), app.currentDate.getMonth() + 1, 0).getDate();
        const y = app.currentDate.getFullYear();
        const m = String(app.currentDate.getMonth() + 1).padStart(2, '0');
        endEl.value = `${y}-${m}-${lastDay}`;
    }

    // Reatacha evento (necessário pois o innerHTML do pai foi resetado)
    if(btnFilter) btnFilter.onclick = () => this.renderDashboardSummary(null, app);

    const startDate = new Date(startEl.value + 'T00:00:00');
    const endDate = new Date(endEl.value + 'T23:59:59');

    // 1. Calcular Saldo Anterior (Tudo pago antes do inicio)
    let previousBalance = 0;
    const txsInRange = [];

    app.processedTransactions.forEach(t => {
        // Para saldo anterior, consideramos apenas o que foi efetivamente pago/realizado
        if (t.effectiveDate < startDate) {
            if (t.status === 'paid') {
                previousBalance += (t.type === 'income' ? t.amount : -t.amount);
            }
        } else if (t.effectiveDate <= endDate) {
            // EXTRATO REALIZADO: Apenas o que foi efetivamente pago/recebido
            if (t.status === 'paid') txsInRange.push(t);
        }
    });

    txsInRange.sort((a,b) => a.effectiveDate - b.effectiveDate);

    // 2. Renderizar Tabela
    let html = `<tr class="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
        <td colspan="5" class="p-3 font-bold text-right uppercase tracking-wider">Saldo Anterior (Realizado):</td>
        <td class="p-3 font-bold text-right text-slate-700">${app.fmt(previousBalance)}</td>
    </tr>`;

    let runningBalance = previousBalance;
    let totalIn = 0;
    let totalOut = 0;

    if(txsInRange.length === 0) {
        html += '<tr><td colspan="6" class="p-8 text-center text-slate-400 italic">Nenhuma movimentação no período selecionado.</td></tr>';
    } else {
        txsInRange.forEach(t => {
            const val = t.amount;
            const isInc = t.type === 'income';
            if(isInc) totalIn += val; else totalOut += val;
            
            // Atualiza saldo corrente (considerando projeção se pendente)
            runningBalance += (isInc ? val : -val);
            
            const statusColor = t.status === 'paid' ? 'text-slate-700' : 'text-slate-400 italic';

            html += `<tr class="border-b border-slate-100 hover:bg-slate-50 transition">
                <td class="p-3 font-bold text-slate-600 text-xs">${t.effectiveDate.toLocaleDateString('pt-BR')}</td>
                <td class="p-3 font-bold ${statusColor} text-xs">${t.desc} ${t.status==='pending'?'(Pend.)':''}</td>
                <td class="p-3 text-xs text-slate-500"><span class="bg-slate-100 px-2 py-1 rounded text-[10px] uppercase font-bold">${t.category||'-'}</span></td>
                <td class="p-3 text-right text-emerald-600 font-bold text-xs">${isInc ? app.fmt(val) : '-'}</td>
                <td class="p-3 text-right text-rose-600 font-bold text-xs">${!isInc ? app.fmt(val) : '-'}</td>
                <td class="p-3 text-right font-black text-xs ${runningBalance >= 0 ? 'text-indigo-600' : 'text-rose-600'}">${app.fmt(runningBalance)}</td>
            </tr>`;
        });
    }

    // Linha de Totais
    const result = totalIn - totalOut;
    html += `<tr class="bg-indigo-50 border-t-2 border-indigo-100">
        <td colspan="3" class="p-3 font-black text-indigo-900 text-right text-xs uppercase">Totais do Período:</td>
        <td class="p-3 text-right font-bold text-emerald-700 text-xs">${app.fmt(totalIn)}</td>
        <td class="p-3 text-right font-bold text-rose-700 text-xs">${app.fmt(totalOut)}</td>
        <td class="p-3 text-right font-black text-indigo-900 text-xs">${app.fmt(runningBalance)}</td>
    </tr>`;
    
    tbody.innerHTML = html;
  }

  static renderAgenda(app) {
    const container = document.getElementById('dashboard-agenda');
    if(!container) return;

    const today = new Date();
    today.setHours(0,0,0,0);

    const limitDate = new Date(today);
    limitDate.setDate(limitDate.getDate() + 30);

    // 1. Separar o que é cartão do que é avulso
    const cardInvoices = {}; 
    const otherItems = [];

    app.processedTransactions.forEach(t => {
        if (t.status !== 'pending') return;
        if (t.effectiveDate > limitDate) return;

        if (t.method === 'credit' && t.cardId) {
            // Agrupa faturas de cartão pela data de vencimento (effectiveDate)
            const dateKey = t.effectiveDate.getTime(); 
            const key = `${t.cardId}_${dateKey}`;
            
            if (!cardInvoices[key]) {
                cardInvoices[key] = {
                    id: `invoice_${key}`, // ID sintético para o front
                    amount: 0,
                    effectiveDate: t.effectiveDate,
                    cardId: t.cardId,
                    type: 'expense',
                    isInvoice: true
                };
            }
            cardInvoices[key].amount += t.amount;
        } else {
            // Itens normais (Salário, Luz, Investimento...)
            otherItems.push(t);
        }
    });

    // 2. Converter mapa de faturas em lista e buscar nomes
    const invoicesList = Object.values(cardInvoices).map(inv => {
        const card = window.Store.cards.find(c => c.id == inv.cardId);
        return {
            ...inv,
            desc: `Fatura ${card ? card.name : 'Cartão'}`,
            category: 'Cartão de Crédito'
        };
    });

    // 3. Unificar e Ordenar
    const pending = [...otherItems, ...invoicesList].sort((a,b) => a.effectiveDate - b.effectiveDate);

    if(pending.length === 0) {
        container.innerHTML = '<div class="text-center text-slate-400 py-6 text-sm italic">Nenhuma conta pendente.</div>';
        return;
    }

    container.innerHTML = pending.map(t => {
        const isLate = t.effectiveDate < today;
        const dateStr = t.effectiveDate.toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit'});
        
        // Se for fatura, abre detalhes do cartão. Se for normal, abre edição.
        let clickAction = `App.openTransactionModal(${t.id})`;
        if (t.isInvoice) {
             const card = window.Store.cards.find(c => c.id == t.cardId);
             const cName = card ? card.name : '';
             clickAction = `App.viewCardDetails(${t.cardId}, '${cName}')`;
        }

        return `
        <div class="flex items-center justify-between p-3 rounded-xl border ${isLate ? 'bg-rose-50 border-rose-100' : 'bg-white border-slate-100'} hover:shadow-md transition cursor-pointer group" onclick="${clickAction}">
            <div class="flex items-center gap-3">
                <div class="flex flex-col items-center justify-center w-10 h-10 rounded-lg ${isLate ? 'bg-rose-200 text-rose-700' : 'bg-slate-100 text-slate-500'} font-bold text-xs group-hover:scale-110 transition">
                    <span>${dateStr.split('/')[0]}</span>
                    <span class="text-[8px] uppercase">${new Date(t.effectiveDate).toLocaleString('pt-BR', {month:'short'}).replace('.','')}</span>
                </div>
                <div class="min-w-0">
                    <p class="font-bold text-slate-700 text-sm truncate w-32 sm:w-40">${t.desc}</p>
                    <p class="text-[10px] text-slate-400 uppercase font-bold truncate">${t.category || 'Geral'}</p>
                </div>
            </div>
            <span class="font-black text-sm ${t.type === 'income' ? 'text-emerald-600' : 'text-rose-600'} whitespace-nowrap">
                ${app.fmt(t.amount)}
            </span>
        </div>`;
    }).join('');
  }
}