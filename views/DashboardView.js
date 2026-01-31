// View Dashboard
export default class DashboardView {
  static render(container, { store, app }) {
    // KPIs
    const m = app.currentDate.getMonth(), y = app.currentDate.getFullYear();
    let monthTrans = app.processedTransactions.filter(t => t.effectiveDate.getMonth() === m && t.effectiveDate.getFullYear() === y);
    const incReal = monthTrans.filter(t => t.type === 'income' && t.status === 'paid').reduce((a, t) => a + t.amount, 0);
    const incPend = monthTrans.filter(t => t.type === 'income' && t.status !== 'paid').reduce((a, t) => a + t.amount, 0);
    const expReal = monthTrans.filter(t => t.type === 'expense' && t.status === 'paid').reduce((a, t) => a + t.amount, 0);
    const expPend = monthTrans.filter(t => t.type === 'expense' && t.status !== 'paid').reduce((a, t) => a + t.amount, 0);
    let balReal = 0, balProj = 0;
    let endOfViewMonth = new Date(y, m + 1, 0, 23, 59, 59);
    monthTrans.forEach(t => {
      if (t.status === 'paid') {
        if (t.type === 'income') balReal += t.amount; else balReal -= t.amount;
      }
      if (t.effectiveDate <= endOfViewMonth) {
        if (t.type === 'income') balProj += t.amount; else balProj -= t.amount;
      }
    });
    let freeBalance = balReal - expPend;

    // Renderização dos KPIs
    document.getElementById('kpi-income').innerText = app.fmt(incReal + incPend);
    document.getElementById('kpi-inc-real').innerText = app.fmt(incReal);
    document.getElementById('kpi-inc-pend').innerText = app.fmt(incPend);
    document.getElementById('kpi-expense').innerText = app.fmt(expReal + expPend);
    document.getElementById('kpi-exp-real').innerText = app.fmt(expReal);
    document.getElementById('kpi-exp-pend').innerText = app.fmt(expPend);
    document.getElementById('kpi-projected').innerText = app.fmt(balProj);
    document.getElementById('kpi-free-balance').innerText = app.fmt(freeBalance);
    document.getElementById('kpi-current-cash').innerText = app.fmt(balReal);
    document.getElementById('kpi-reserve').innerText = `- ${app.fmt(expPend)}`;
    document.getElementById('sidebar-balance').innerText = app.fmt(freeBalance);

    // Gráficos e componentes
    if (typeof app.renderChart === 'function') app.renderChart(monthTrans);
    if (typeof app.renderCategoryChart === 'function') app.renderCategoryChart(monthTrans);
    if (typeof app.renderAgenda === 'function') app.renderAgenda(monthTrans);
    if (typeof app.renderDashboardSummary === 'function') app.renderDashboardSummary(monthTrans);
    if (typeof app.renderBudgetProgress === 'function') app.renderBudgetProgress(monthTrans);
  }
}