export default class Modal {
  static open(type) {
    const overlay = document.getElementById('modal-overlay');
    // Esconde todos os modais primeiro
    document.querySelectorAll('.modal-content').forEach(el => el.classList.add('hidden'));
    
    // Identifica qual abrir pelo ID (Baseado no tipo passado)
    const modalMap = {
        'transaction': 'modal-transaction',
        'card': 'modal-card',
        'calibrate': 'modal-calibrate',
        'card-details': 'modal-card-details'
    };
    
    const modalId = modalMap[type] || type;
    const modal = document.getElementById(modalId);
    
    if (modal && overlay) {
      overlay.classList.remove('hidden');
      modal.classList.remove('hidden');
    } else {
        console.error(`Modal não encontrado: ${type} -> ${modalId}`);
    }
  }

  // Função estática para facilitar a abertura de detalhes do cartão via App
  static openCardDetails(name, txs, total, paid, pending, filter, nextTotal = 0) {
    this.open('card-details');
    const titleEl = document.getElementById('card-details-title');
    const filterEl = document.getElementById('card-details-filter');
    const totalEl = document.getElementById('card-details-total');
    const paidEl = document.getElementById('card-details-paid');
    const pendingEl = document.getElementById('card-details-pending');
    const checkedEl = document.getElementById('card-details-checked');
    const nextTotalEl = document.getElementById('card-details-next');
    
    if(titleEl) titleEl.innerText = name;
    if(filterEl) filterEl.innerText = filter ? `Filtrado por: ${filter}` : 'Todas as Categorias';
    if(totalEl) totalEl.innerText = App.fmt(total);
    if(paidEl) paidEl.innerText = App.fmt(paid);
    if(pendingEl) pendingEl.innerText = App.fmt(pending);
    
    if(nextTotalEl) nextTotalEl.innerText = App.fmt(nextTotal);

    // Calcula o valor conferido (checked)
    const checkedTotal = txs.filter(t => t.checked).reduce((a, b) => a + b.amount, 0);
    if(checkedEl) checkedEl.innerText = App.fmt(checkedTotal);

    const tbody = document.getElementById('card-details-table');
    if(tbody) {
        tbody.innerHTML = txs.map(t => `
            <tr class="hover:bg-slate-50 transition">
                <td class="p-3 text-center text-[10px] text-slate-400">#${t.id}</td>
                <td class="p-3 text-center">
                    <input type="checkbox" ${t.checked ? 'checked' : ''} onchange="App.toggleChecked(${t.id})" class="w-4 h-4 accent-[#006739]">
                </td>
                <td class="p-3 text-slate-600 text-xs">
                    <div class="font-bold text-slate-700">Compra: ${new Date(t.date + 'T00:00:00').toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit'})}</div>
                    <div class="text-[10px] text-slate-400">Fatura: ${new Date(t.effectiveDate).toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit'})}</div>
                </td>
                <td class="p-3 font-bold text-slate-800">${t.desc}</td>
                <td class="p-3 uppercase text-[10px] font-black text-slate-400">${t.category || '-'}</td>
                <td class="p-3"><span class="status-pill ${t.status === 'paid' ? 'status-paid' : 'status-pending'}">${t.status === 'paid' ? 'Pago' : 'Pend'}</span></td>
                <td class="p-3 text-right font-black text-slate-900">${App.fmt(t.amount)}</td>
                <td class="p-3 text-center flex justify-center gap-2">
                    <button onclick="App.deleteTransactionFromCard(${t.id})" class="text-rose-400 hover:text-rose-600 transition" title="Excluir"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `).join('');
    }
  }

  static close() {
    const overlay = document.getElementById('modal-overlay');
    if(overlay) overlay.classList.add('hidden');
    document.querySelectorAll('.modal-content').forEach(el => {
        el.classList.add('hidden');
    });
  }
}