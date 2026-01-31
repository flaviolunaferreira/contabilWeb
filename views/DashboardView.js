export default class DashboardView {
  static render(container, { store, app }) {
  // 1. Preparação de Dados
  const m = app.currentDate.getMonth();
  const y = app.currentDate.getFullYear();
  const today = new Date().getDate();
    
  // Filtra transações do mês
  const monthTrans = app.processedTransactions.filter(t => 
    t.effectiveDate.getMonth() === m && 
    t.effectiveDate.getFullYear() === y
  );

  // --- CÁLCULO DE KPIS (DADOS REAIS VS PENDENTES) ---
  const incReal = monthTrans.filter(t => t.type === 'income' && t.status === 'paid').reduce((a, t) => a + t.amount, 0);
  const incPend = monthTrans.filter(t => t.type === 'income' && t.status === 'pending').reduce((a, t) => a + t.amount, 0);
  const expReal = monthTrans.filter(t => t.type === 'expense' && t.status === 'paid').reduce((a, t) => a + t.amount, 0);
  const expPend = monthTrans.filter(t => t.type === 'expense' && t.status === 'pending').reduce((a, t) => a + t.amount, 0);

  const totalInc = incReal + incPend;
  const totalExp = expReal + expPend;
  const projBalance = totalInc - totalExp;

  // Saldo Livre: Considera o caixa atual real (histórico completo) menos o que falta pagar no mês
  const allPaidIncome = app.processedTransactions.filter(t => t.status === 'paid' && t.type === 'income').reduce((a,t)=>a+t.amount,0);
  const allPaidExpense = app.processedTransactions.filter(t => t.status === 'paid' && t.type === 'expense').reduce((a,t)=>a+t.amount,0);
  const currentCash = allPaidIncome - allPaidExpense;
  const freeBalance = currentCash - expPend;

  // --- ATUALIZAÇÃO DA UI (CARDS) ---
  // Usa updateSafe para evitar erros se o elemento não existir
  app.updateSafe('kpi-income', app.fmt(totalInc));
  app.updateSafe('kpi-inc-real', app.fmt(incReal));
  app.updateSafe('kpi-inc-pend', app.fmt(incPend));
    
  app.updateSafe('kpi-expense', app.fmt(totalExp));
  app.updateSafe('kpi-exp-real', app.fmt(expReal));
  app.updateSafe('kpi-exp-pend', app.fmt(expPend));
    
  app.updateSafe('kpi-projected', app.fmt(projBalance));
    
  // Card Preto (Saldo Livre)
  app.updateSafe('kpi-free-balance', app.fmt(freeBalance));
  app.updateSafe('kpi-current-cash', app.fmt(currentCash));
  app.updateSafe('kpi-reserve', '- ' + app.fmt(expPend));

  // --- GRÁFICO DE LIQUIDEZ (CORRIGIDO: mainChart) ---
  const ctx = document.getElementById('mainChart');
  if (ctx) {
    if (window.mainChartInstance) window.mainChartInstance.destroy();
        
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const labels = [];
    const dataReal = [];
    const dataProj = [];
        
    // Saldo inicial (acumulado antes do dia 1 deste mês)
    let saldoInicial = 0;
    app.processedTransactions.forEach(t => {
      if (t.effectiveDate < new Date(y, m, 1) && t.status === 'paid') {
        saldoInicial += (t.type === 'income' ? t.amount : -t.amount);
      }
    });

    let currentSaldo = saldoInicial;
        
    for (let d = 1; d <= daysInMonth; d++) {
      labels.push(d);
            
      // Movimentos deste dia específico
      const txsDia = monthTrans.filter(t => t.effectiveDate.getDate() === d);
            
      // Passado/Hoje: Usa Saldo Real (apenas pagos)
      if (d <= today) {
        txsDia.forEach(t => {
          if (t.status === 'paid') {
            currentSaldo += (t.type === 'income' ? t.amount : -t.amount);
          }
        });
        dataReal.push(currentSaldo);
        dataProj.push(null); // Não projeta no passado
      } else {
        // Futuro: Projeção
        // Pega o último saldo real conhecido ou o saldo projetado anterior
        let lastVal = (dataReal.length > 0 && dataReal[dataReal.length-1] !== null) ? dataReal[dataReal.length-1] : (dataProj.length > 0 ? dataProj[dataProj.length-1] : currentSaldo);
                
        // Soma tudo (pago e pendente) deste dia futuro
        let deltaDia = 0;
        txsDia.forEach(t => {
          deltaDia += (t.type === 'income' ? t.amount : -t.amount);
        });

        dataReal.push(null);
        dataProj.push(lastVal + deltaDia);
      }
    }

    window.mainChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          { 
            label: 'Saldo Realizado', 
            data: dataReal, 
            borderColor: '#10b981', 
            backgroundColor: 'rgba(16, 185, 129, 0.1)', 
            borderWidth: 3, 
            tension: 0.3, 
            fill: true 
          },
          { 
            label: 'Projeção', 
            data: dataProj, 
            borderColor: '#6366f1', 
            borderDash: [5, 5], 
            borderWidth: 2, 
            tension: 0.3, 
            fill: false 
          }
        ]
      },
      options: {
        responsive: true, 
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' }, tooltip: { mode: 'index', intersect: false } },
        scales: { y: { beginAtZero: false, grid: { color: '#f1f5f9' } }, x: { grid: { display: false } } }
      }
    });
  }

  // --- RECONEXÃO DAS FUNÇÕES PERDIDAS ---
  // Verifica se as funções existem no App e as chama para preencher as tabelas laterais
  if (typeof app.renderAgenda === 'function') app.renderAgenda(app.processedTransactions);
  if (typeof app.renderCategoryChart === 'function') app.renderCategoryChart(monthTrans);
  if (typeof app.renderBudgetProgress === 'function') app.renderBudgetProgress(monthTrans);
  if (typeof app.renderDashboardSummary === 'function') app.renderDashboardSummary(monthTrans);
  }
}
