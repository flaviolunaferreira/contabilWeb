export default class CartoesView {
  static render(container, {store, app}) {
  if(!container) return;

  // 1. Calcular Totais do Mês Selecionado
  const m = app.currentDate.getMonth();
  const y = app.currentDate.getFullYear();
    
  // Filtra transações de cartão deste mês
  const cardTrans = app.processedTransactions.filter(t => 
    t.method === 'credit' &&
    t.effectiveDate.getMonth() === m && 
    t.effectiveDate.getFullYear() === y
  );

  const totalInvoice = cardTrans.reduce((a, t) => a + t.amount, 0);
  app.updateSafe('cards-total-month', app.fmt(totalInvoice));

  // 2. Renderizar Grid de Cartões
  const grid = document.getElementById('cards-grid');
  if(!grid) return;

  if(store.cards.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center text-slate-400 py-10 border-2 border-dashed border-slate-200 rounded-2xl">
      <i class="fas fa-credit-card text-4xl mb-3 opacity-30"></i>
      <p>Nenhum cartão cadastrado.</p>
      <button onclick="Modal.open('card')" class="mt-4 text-emerald-600 font-bold hover:underline">Cadastrar Agora</button>
    </div>`;
    return;
  }

  grid.innerHTML = store.cards.map(card => {
    // Cálculos específicos do cartão
    // Nota: O limite é global, mas a fatura é do mês.
    // Para barra de progresso, idealmente usaríamos o total de dívida aberta, mas usaremos a fatura atual como proxy visual.
    const currentInvoice = cardTrans.filter(t => t.cardId == card.id).reduce((a,t) => a + t.amount, 0);
    const limit = card.limit || 0;
    const available = limit - currentInvoice;
    const pct = limit > 0 ? (currentInvoice / limit) * 100 : 0;
        
    // Status da barra
    let barColor = 'bg-emerald-500';
    if(pct > 50) barColor = 'bg-amber-500';
    if(pct > 80) barColor = 'bg-rose-500';

    return `
    <div class="glass-card p-6 relative overflow-hidden group hover:scale-[1.02] transition duration-300">
      <div class="flex justify-between items-start mb-4">
        <div>
          <h3 class="font-black text-slate-800 text-lg">${card.name}</h3>
          <p class="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
            Fecha dia ${card.closing} • Vence dia ${card.due}
          </p>
        </div>
        <button onclick="App.deleteCard(${card.id})" class="text-slate-300 hover:text-rose-500 transition">
          <i class="fas fa-trash"></i>
        </button>
      </div>

      <div class="mb-6">
        <div class="flex justify-between text-xs font-bold mb-1">
          <span class="text-slate-500">Fatura Atual</span>
          <span class="text-slate-800">${app.fmt(currentInvoice)}</span>
        </div>
        <div class="h-2 bg-slate-100 rounded-full overflow-hidden">
          <div class="${barColor} h-full transition-all duration-1000" style="width: ${Math.min(pct, 100)}%"></div>
        </div>
        <div class="flex justify-between text-[10px] font-bold mt-1 text-slate-400">
          <span>Disp: ${app.fmt(available)}</span>
          <span>Lim: ${app.fmt(limit)}</span>
        </div>
      </div>

      <button onclick="App.viewCardDetails(${card.id}, '${card.name}')" class="w-full py-3 bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold rounded-xl text-sm transition flex items-center justify-center gap-2 border border-slate-200">
        <i class="fas fa-list-ul"></i> Ver Fatura Detalhada
      </button>
    </div>`;
  }).join('');
  }
}

