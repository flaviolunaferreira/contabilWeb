// View Analise 360
export default class AnaliseView {
  static render(container, {store, app}) {
    // Reutiliza a lógica de renderAnalise do App
    const monthTrans = app.processedTransactions.filter(t => t.effectiveDate.getMonth() === app.currentDate.getMonth() && t.effectiveDate.getFullYear() === app.currentDate.getFullYear());
    app.renderAnalise(monthTrans);
  }
}
