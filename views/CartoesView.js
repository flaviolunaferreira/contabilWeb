// [FILEPATH:views/CartoesView.js]
import Money from '../utils/Money.js';
import DateUtils from '../utils/DateUtils.js';

export default class CartoesView {
  static render(container, {store, app}) {
    if(!container) return;

    // 1. Calcular Totais do Mês Selecionado com precisão
    const m = app.currentDate.getMonth();
    const y = app.currentDate.getFullYear();
    const today = new Date(); // Data real para verificar status da fatura
    
    // Filtra transações de cartão deste mês visualizado
    const cardTrans = app.processedTransactions.filter(t => 
      t.method === 'credit' &&
      t.effectiveDate.getMonth() === m && 
      t.effectiveDate.getFullYear() === y
    );

    // Soma Segura (Money.js)
    const totalInvoice = cardTrans.reduce((a, t) => Money.add(a, t.amount), 0);
    app.updateSafe('cards-total-month', Money.format(totalInvoice));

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
      // Filtra transações específicas deste cartão para a fatura do mês selecionado
      const currentInvoice = cardTrans
          .filter(t => t.cardId == card.id)
          .reduce((a,t) => Money.add(a, t.amount), 0);

      const limit = card.limit || 0;
      // Disponível = Limite - Fatura Atual (Simplificação visual)
      // Nota: Para precisão total do limite real, deveríamos somar TODAS as compras pendentes futuras,
      // mas para a visão de "Fatura do Mês", isso atende ao UX.
      const available = Money.subtract(limit, currentInvoice);
      
      // Porcentagem de uso (precisa converter para float para CSS)
      // currentInvoice e limit já estão em float visual vindo do Money.add, 
      // mas para cálculo de % seguro, convertemos para int e dividimos.
      const intInvoice = Money.toInt(currentInvoice);
      const intLimit = Money.toInt(limit);
      const pct = intLimit > 0 ? (intInvoice / intLimit) * 100 : 0;
          
      // Lógica de Status da Fatura
      // Se estamos vendo o mês atual e hoje já passou do fechamento, a fatura está fechada.
      // Se estamos vendo mês passado, está fechada. Mês futuro, aberta.
      const isViewPast = (y < today.getFullYear()) || (y === today.getFullYear() && m < today.getMonth());
      const isViewFuture = (y > today.getFullYear()) || (y === today.getFullYear() && m > today.getMonth());
      const isClosedDay = today.getDate() >= card.closing;
      
      const isClosed = isViewPast || (!isViewFuture && isClosedDay);

      // Status da barra (Cores de alerta)
      let barColor = 'bg-emerald-500';
      if(pct > 50) barColor = 'bg-amber-500';
      if(pct > 80) barColor = 'bg-rose-500';
      if(isClosed) barColor = 'bg-indigo-500'; // Roxo para fechada/consolidada

      const statusBadge = isClosed 
          ? `<span class="bg-indigo-100 text-indigo-700 text-[10px] px-2 py-1 rounded-full font-bold uppercase border border-indigo-200">Fatura Fechada</span>`
          : `<span class="bg-emerald-100 text-emerald-700 text-[10px] px-2 py-1 rounded-full font-bold uppercase border border-emerald-200">Aberta</span>`;

      return `
      <div class="glass-card p-6 relative overflow-hidden group hover:scale-[1.02] transition duration-300">
        <div class="flex justify-between items-start mb-4">
          <div>
            <div class="flex items-center gap-2 mb-1">
               <h3 class="font-black text-slate-800 text-lg">${card.name}</h3>
               ${statusBadge}
            </div>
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
            <span class="text-slate-500">Fatura (${app.fmt(currentInvoice)})</span>
            <span class="text-slate-800">${pct.toFixed(1)}% do Limite</span>
          </div>
          <div class="h-2 bg-slate-100 rounded-full overflow-hidden">
            <div class="${barColor} h-full transition-all duration-1000" style="width: ${Math.min(pct, 100)}%"></div>
          </div>
          <div class="flex justify-between text-[10px] font-bold mt-1 text-slate-400">
            <span>Disp: ${Money.format(available)}</span>
            <span>Lim: ${Money.format(limit)}</span>
          </div>
        </div>

        <button onclick="App.viewCardDetails(${card.id}, '${card.name}')" class="w-full py-3 bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold rounded-xl text-sm transition flex items-center justify-center gap-2 border border-slate-200">
          <i class="fas fa-list-ul"></i> Ver Fatura Detalhada
        </button>
      </div>`;
    }).join('');
  }
}