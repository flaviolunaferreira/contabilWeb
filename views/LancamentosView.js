import Money from '../utils/Money.js';
import DateUtils from '../utils/DateUtils.js';

export default class LancamentosView {
  static render(container, {store, app}) {
    const m = app.currentDate.getMonth(), y = app.currentDate.getFullYear();
    const categoryFilter = document.getElementById('category-filter')?.value || '';
    
    let monthTrans = app.processedTransactions.filter(t =>
      t.effectiveDate.getMonth() === m &&
      t.effectiveDate.getFullYear() === y &&
      (!categoryFilter || t.category === categoryFilter)
    );
    LancamentosView.renderList(monthTrans, app);
  }

  static renderList(data, app) {
    const tbody = document.getElementById('transactions-table');
    if(!tbody) return;
    const groupBy = document.getElementById('agrupamentoRelatorio')?.value || 'dia';
    const term = document.getElementById('search-input')?.value.toLowerCase() || '';
    
    let sorted = data.filter(t => t.desc.toLowerCase().includes(term));
    sorted.sort((a,b) => a.effectiveDate - b.effectiveDate);

    const createRow = (t) => {
      const isInc = t.type === 'income';
      let stClass = t.status === 'paid' ? 'status-paid' : 'status-pending';
      const todayEnd = new Date();
      todayEnd.setHours(23,59,59,999);
      
      if(t.status === 'pending' && t.effectiveDate < todayEnd) stClass = 'status-overdue';

      return `<tr>
        <td class="p-4 text-slate-700 font-bold">${t.effectiveDate.toLocaleDateString('pt-BR')}${t.displayNote?`<div class="text-[10px] italic text-slate-500">${t.displayNote}</div>`:''}</td>
        <td class="p-4 font-extrabold text-slate-900">${t.desc}</td>
        <td class="p-4">${t.category ? `<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 text-[#004d2c] text-xs font-black uppercase"><i class="fas fa-tag"></i> ${t.category}</span>` : '<span class="text-slate-400 text-xs">Sem categoria</span>'}</td>
        <td class="p-4 text-xs font-bold uppercase text-slate-600">${t.method==='credit'?`<i class="fas fa-credit-card text-amber-500"></i> ${t.originLabel}`:'<i class="fas fa-wallet text-emerald-500"></i> Conta'}</td>
        <td class="p-4"><span class="status-pill ${stClass}">${t.status==='paid'?'Pago':'Pendente'}</span></td>
        <td class="p-4 text-right font-black text-lg ${isInc?'text-emerald-600':'text-rose-600'}">${isInc?'+':'-'} ${Money.format(t.amount)}</td>
        <td class="p-4 text-center flex justify-center gap-2">
          <button onclick="App.toggleStatus(${t.id})" class="text-[#006739] hover:text-[#004d2c] mx-1"><i class="fas fa-check-circle"></i></button>
          <button onclick="App.openTransactionModal(${t.id})" class="text-amber-500 hover:text-amber-700 mx-1"><i class="fas fa-edit"></i></button>
          <button onclick="App.deleteTransaction(${t.id})" class="text-rose-400 hover:text-rose-600 mx-1"><i class="fas fa-trash"></i></button>
        </td></tr>`;
    };

    let groups = {};
    sorted.forEach(t => {
      let key, label;
      if (groupBy === 'semana') {
        const firstDay = new Date(t.effectiveDate.getFullYear(), t.effectiveDate.getMonth(), 1).getDay();
        const weekNo = Math.ceil((t.effectiveDate.getDate() + firstDay) / 7);
        key = `${t.effectiveDate.getFullYear()}-${t.effectiveDate.getMonth()}-w${weekNo}`;
        label = `Semana ${weekNo}`;
      } else if (groupBy === 'ano') {
        key = t.effectiveDate.getFullYear();
        label = `Ano ${key}`;
      } else {
        key = DateUtils.toIso(t.effectiveDate);
        label = t.effectiveDate.toLocaleDateString('pt-BR');
      }
      
      if (!groups[key]) groups[key] = { label, items: [], income: 0, expense: 0, sortKey: t.effectiveDate.getTime() };
      groups[key].items.push(t);
      
      if (t.type === 'income') groups[key].income = Money.add(groups[key].income, t.amount);
      else groups[key].expense = Money.add(groups[key].expense, t.amount);
    });

    const keys = Object.keys(groups).sort((a,b) => groups[a].sortKey - groups[b].sortKey);
    
    let saldoAcumulado = 0;
    if (keys.length > 0) {
      const firstDate = new Date(groups[keys[0]].sortKey);
      app.processedTransactions.forEach(t => {
        if (t.effectiveDate < firstDate) {
           const val = t.type === 'income' ? t.amount : -t.amount;
           saldoAcumulado = Money.add(saldoAcumulado, val);
        }
      });
    }

    let html = '';
    keys.forEach(key => {
      const g = groups[key];
      const movimento = Money.subtract(g.income, g.expense);
      saldoAcumulado = Money.add(saldoAcumulado, movimento);
      
      html += `<tr class="group-header"><td colspan="7" class="p-4 font-black text-sm uppercase tracking-wider"><i class="fas fa-calendar-alt mr-2"></i>${g.label}</td></tr>`;
      html += g.items.map(t => createRow(t)).join('');
      
      html += `<tr class="group-footer"><td colspan="5" class="p-4 text-right font-bold text-sm text-slate-700">Receitas: <span class="text-emerald-600 font-black text-base">${Money.format(g.income)}</span> <span class="mx-2">|</span> Despesas: <span class="text-rose-600 font-black text-base">${Money.format(g.expense)}</span></td><td colspan="2" class="p-4 font-black text-right text-lg ${saldoAcumulado>=0?'text-emerald-600':'text-rose-600'}"><i class="fas fa-calculator mr-2"></i>Saldo: ${Money.format(saldoAcumulado)}</td></tr>`;
    });
    tbody.innerHTML = html;
  }
}