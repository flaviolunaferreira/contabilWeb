// View Conselheiro
export default class ConselheiroView {
  static render(container, {store, app}) {
    if (!container) return;
    let html = '';
    // Qualidade do Gasto
    const month = app.currentDate.getMonth(), year = app.currentDate.getFullYear();
    const monthTrans = app.processedTransactions.filter(t => t.effectiveDate.getMonth() === month && t.effectiveDate.getFullYear() === year);
    const totalIncome = monthTrans.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
    // Categorias não essenciais
    const nonEssCats = store.categories.filter(c => c.is_essential === 0 || c.is_essential === false || c.is_essential === '0').map(c => c.name);
    const nonEssGasto = monthTrans.filter(t => t.type === 'expense' && nonEssCats.includes(t.category)).reduce((a, t) => a + t.amount, 0);
    const pct = totalIncome > 0 ? (nonEssGasto / totalIncome) * 100 : 0;
    html += `<div class="mb-6 p-4 rounded-xl border border-slate-200 bg-blue-50">
      <h4 class="font-bold text-blue-800 mb-1 flex items-center gap-2"><i class="fas fa-balance-scale"></i> Qualidade do Gasto</h4>
      <p class="text-sm text-blue-900/90">${pct.toFixed(1)}% da sua renda foi comprometida com itens <b>não essenciais</b> neste mês.</p>`;
    if (pct > 30) {
      html += `<div class="mt-2 p-3 rounded-lg bg-rose-100 text-rose-800 font-bold flex items-center gap-2"><i class="fas fa-exclamation-triangle"></i> Você está comprometendo ${pct.toFixed(1)}% da sua renda com itens não essenciais. Corte aqui se precisar economizar.</div>`;
    }
    html += `</div>`;
    container.innerHTML = html;
  }
}
