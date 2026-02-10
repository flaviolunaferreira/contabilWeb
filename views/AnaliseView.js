import Money from '../utils/Money.js';
import DateUtils from '../utils/DateUtils.js';

export default class AnaliseView {
  static async render(container, { store, app }) {
    if (!container) return;
    container.innerHTML = '<div class="text-center text-slate-400 py-8">Carregando análise estratégica...</div>';

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const txs = app.processedTransactions || [];

    const futureInstallments = {};
    
    txs.forEach(t => {
      if (t.type === 'expense' && t.status === 'pending' && t.effectiveDate > hoje) {
        const cleanName = t.desc.replace(/\s\(\d+\/\d+\)$/, '').trim();
        const gid = t.installment_group_id || cleanName;
        
        if (!futureInstallments[gid]) {
          futureInstallments[gid] = {
            name: cleanName,
            totalAmount: 0,
            count: 0,
            rate: t.interest_rate,
            groupId: gid,
            exampleId: t.id
          };
        }
        futureInstallments[gid].totalAmount = Money.add(futureInstallments[gid].totalAmount, t.amount);
        futureInstallments[gid].count++;
        
        if (t.interest_rate && !futureInstallments[gid].rate) {
          futureInstallments[gid].rate = t.interest_rate;
        }
      }
    });

    const month = app.currentDate.getMonth();
    const year = app.currentDate.getFullYear();
    
    const monthTrans = txs.filter(t => 
        t.effectiveDate.getMonth() === month && 
        t.effectiveDate.getFullYear() === year
    );

    const incomes = monthTrans
        .filter(t => t.type === 'income')
        .reduce((a, b) => Money.add(a, b.amount), 0);

    const isInvestment = (t) => {
      if (!t.category) return false;
      const catObj = store.getCategory(t.category);
      return catObj && (catObj.type === 'investment' || catObj.type === 'asset');
    };

    const operationalExpenses = monthTrans
        .filter(t => t.type === 'expense' && !isInvestment(t))
        .reduce((a, b) => Money.add(a, b.amount), 0);

    const investments = monthTrans
        .filter(t => t.type === 'expense' && isInvestment(t))
        .reduce((a, b) => Money.add(a, b.amount), 0);

    const margemLivre = Money.subtract(incomes, operationalExpenses);

    let html = `
      <div class="grid grid-cols-1 xl:grid-cols-2 gap-8 text-left animate-fade-in-up">
        <div class="space-y-6">
          <h3 class="text-2xl font-black text-slate-800 flex items-center gap-2">
            <i class="fas fa-rocket text-indigo-600"></i> Acelerador de Riqueza
          </h3>
          <div class="glass-card p-6 relative overflow-visible group">
            <h4 class="font-bold text-slate-800 mb-2">Otimização de Dívidas</h4>
            <p class="text-xs text-slate-500 mb-4">Compare os juros da dívida com o rendimento do mercado (CDI).</p>
            ${Object.keys(futureInstallments).length === 0
              ? `<p class="text-sm text-slate-500 italic p-4 bg-slate-50 rounded-lg">Nenhum financiamento futuro detectado.</p>`
              : `<div class="space-y-3 max-h-80 overflow-y-auto pr-2 custom-scroll">
                  ${Object.keys(futureInstallments).map(gid => {
                    const item = futureInstallments[gid];
                    const rate = item.rate || 0;
                    const isCalibrated = rate > 0;
                    
                    let discountRate = isCalibrated ? rate / 100 : 0.009;
                    const avgMonths = item.count / 2;
                    const presentValue = item.totalAmount / Math.pow(1 + discountRate, avgMonths);
                    const discount = item.totalAmount - presentValue;
                    
                    return `
                      <div class="p-4 bg-white border ${isCalibrated ? 'border-indigo-200' : 'border-slate-100'} rounded-xl">
                        <div class="flex justify-between items-start mb-2">
                          <div>
                            <p class="font-bold text-slate-800 text-sm">${item.name}</p>
                            <p class="text-[10px] text-slate-400 font-bold uppercase">${item.count} parcelas • Total ${Money.format(item.totalAmount)}</p>
                          </div>
                          <div class="text-right">
                            ${isCalibrated
                              ? `<p class="text-[10px] text-slate-400">Juros de <b class="text-rose-500">${rate}% a.m.</b></p>`
                              : `<button onclick="App.calibrateInterest('${item.groupId}', ${item.totalAmount}, ${item.count})" class="text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-1 rounded">
                                  <i class="fas fa-calculator"></i> Calcular Juros
                                  </button>`
                            }
                          </div>
                        </div>
                        ${isCalibrated ? `
                          <div class="mt-2 pt-2 border-t border-indigo-50 flex justify-between items-center bg-indigo-50/30 p-2 rounded-lg text-xs">
                            <span class="text-indigo-800 font-bold">Economia se quitar hoje:</span>
                            <span class="font-black text-emerald-600">+ ${Money.format(discount)}</span>
                          </div>
                        ` : ''}
                      </div>
                    `;
                  }).join('')}
                </div>`
            }
          </div>
        </div>
        <div class="space-y-6">
          <h3 class="text-2xl font-black text-slate-800 flex items-center gap-2">
            <i class="fas fa-university text-emerald-600"></i> Construção de Patrimônio
          </h3>
          <div class="glass-card p-6" id="sim-box-card">
            <h4 class="font-bold text-slate-800 mb-2">Simulador de "Caixinha"</h4>
            <div class="mb-6">
              <input type="range" min="1" max="50" value="10" class="w-full accent-emerald-600" oninput="App.updateCaixinhaSim(${incomes}, this.value)">
            </div>
            <div class="bg-emerald-50 rounded-xl p-4 text-sm">
                <div class="flex justify-between"><span>Aporte Mensal</span><span class="font-black text-emerald-700" id="sim-aporte-val">${Money.format(incomes * 0.1)}</span></div>
            </div>
          </div>
        </div>
      </div>
    `;
    container.classList.remove('text-center');
    container.innerHTML = html;
  }
}