// AnaliseView.js - Acelerador de Riqueza e Simulador
export default class AnaliseView {
  static async render(container, { store, app }) {
    if (!container) return;
    container.innerHTML = '<div class="text-center text-slate-400 py-8">Carregando análise...</div>';

    // --- 1. DADOS BASE ---
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const txs = app.processedTransactions || [];

    // Agrupamento robusto de parcelas futuras
    const futureInstallments = {};
    txs.forEach(t => {
      if (t.type === 'expense' && t.status === 'pending' && t.effectiveDate > hoje && t.installment_group_id) {
        const gid = t.installment_group_id;
        const cleanName = t.desc.replace(/\s\(\d+\/\d+\)$/, '');
        if (!futureInstallments[gid]) {
          futureInstallments[gid] = {
            name: cleanName,
            totalAmount: 0,
            count: 0,
            rate: t.interest_rate,
            groupId: gid
          };
        }
        futureInstallments[gid].totalAmount += t.amount;
        futureInstallments[gid].count++;
        if (t.interest_rate && !futureInstallments[gid].rate) {
          futureInstallments[gid].rate = t.interest_rate;
        }
      }
    });

    // Renda e Despesa do mês
    const month = app.currentDate.getMonth();
    const year = app.currentDate.getFullYear();
    const monthTrans = txs.filter(t => t.effectiveDate.getMonth() === month && t.effectiveDate.getFullYear() === year);
    const incomes = monthTrans.filter(t => t.type === 'income').reduce((a, b) => a + b.amount, 0);
    const isInvestment = (t) => {
      if (!t.category) return false;
      const catObj = store.getCategory(t.category);
      if (!catObj) return false;
      return catObj.type === 'investment' || catObj.type === 'asset';
    };
    const operationalExpenses = monthTrans.filter(t => t.type === 'expense' && !isInvestment(t)).reduce((a, b) => a + b.amount, 0);
    const investments = monthTrans.filter(t => t.type === 'expense' && isInvestment(t)).reduce((a, b) => a + b.amount, 0);
    const margemLivre = incomes - operationalExpenses;

    // --- 2. HTML STRUCTURE ---
    let html = `
      <div class="grid grid-cols-1 xl:grid-cols-2 gap-8 text-left animate-fade-in-up">
        <!-- COLUNA 1: GESTÃO & ANTECIPAÇÃO -->
        <div class="space-y-6">
          <h3 class="text-2xl font-black text-slate-800 flex items-center gap-2">
            <i class="fas fa-rocket text-indigo-600"></i> Acelerador de Riqueza
          </h3>
          <!-- SIMULADOR DE ANTECIPAÇÃO -->
          <div class="glass-card p-6 relative overflow-visible group">
            <div class="absolute -top-4 -right-4 bg-indigo-100 p-2 rounded-full opacity-50">
              <i class="fas fa-chart-line text-4xl text-indigo-300"></i>
            </div>
            <h4 class="font-bold text-slate-800 mb-2">Otimização de Dívidas</h4>
            <p class="text-xs text-slate-500 mb-4">Descubra se vale a pena antecipar. Cadastre a taxa real para precisão máxima.</p>
            ${Object.keys(futureInstallments).length === 0
              ? `<p class="text-sm text-slate-500 italic p-4 bg-slate-50 rounded-lg">Você não possui parcelamentos futuros detectados para antecipar.</p>`
              : `<div class="space-y-3 max-h-80 overflow-y-auto pr-2 custom-scrollbar">
                  ${Object.keys(futureInstallments).map(gid => {
                    const item = futureInstallments[gid];
                    let discountRate = 0.008;
                    let isCalibrated = false;
                    if (item.rate) {
                      discountRate = item.rate / 100;
                      isCalibrated = true;
                    }
                    const avgMonths = item.count / 2;
                    const presentValue = item.totalAmount / Math.pow(1 + discountRate, avgMonths);
                    let discount = item.totalAmount - presentValue;
                    return `
                      <div class="p-4 bg-white border ${isCalibrated ? 'border-indigo-200' : 'border-slate-100'} rounded-xl hover:shadow-md transition relative">
                        <div class="flex justify-between items-start mb-2">
                          <div>
                            <p class="font-bold text-slate-800 text-sm flex items-center gap-2">
                              ${item.name}
                              ${isCalibrated ? '<span class="text-[9px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded font-bold">CALIBRADO</span>' : ''}
                            </p>
                            <p class="text-[10px] text-slate-500 font-bold uppercase">${item.count} parcelas • Total ${app.fmt(item.totalAmount)}</p>
                          </div>
                          <div class="text-right">
                            ${isCalibrated
                              ? `<p class="text-[10px] text-slate-400">Juros de <b class="text-rose-500">${item.rate}% a.m.</b></p>`
                              : `<button onclick=\"App.calibrateInterest('${item.groupId}', ${item.totalAmount}, ${item.count})\" class=\"text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-1 rounded hover:bg-amber-200 transition\"><i class=\"fas fa-calculator\"></i> Calcular Juros</button>`
                            }
                          </div>
                        </div>
                        ${isCalibrated ? `
                          <div class="mt-2 pt-2 border-t border-indigo-50 flex justify-between items-center bg-indigo-50/30 p-2 rounded-lg">
                            <span class="text-xs text-indigo-800 font-bold">Economia se quitar hoje:</span>
                            <span class="text-base font-black text-emerald-600">+ ${app.fmt(discount)}</span>
                          </div>
                          <p class="text-[9px] text-slate-400 mt-1 text-center">
                            ${item.rate > 0.9
                              ? `<i class=\"fas fa-check-circle text-emerald-500\"></i> Antecipar vale a pena! (Juros ${item.rate}% > CDI 0.9%)`
                              : `<i class=\"fas fa-times-circle text-amber-500\"></i> Não antecipe. Invista o dinheiro (CDI 0.9% > Juros ${item.rate}%)`}
                          </p>
                        ` : `
                          <p class="text-[10px] text-slate-400 mt-2 italic border-t border-slate-50 pt-2 text-center">
                            Para saber se vale a pena antecipar, clique em \"Calcular Juros\" acima.
                          </p>
                        `}
                      </div>
                    `;
                  }).join('')}
                </div>`
            }
          </div>
          <!-- PROJEÇÃO DE FLUXO LIVRE -->
          <div class="glass-card p-6 bg-gradient-to-br from-slate-900 to-slate-800 text-white border-none">
            <div class="flex justify-between items-center mb-4">
              <h4 class="font-bold text-lg">Potencial de Investimento</h4>
              <div class="bg-white/10 px-3 py-1 rounded-full text-xs font-bold">Mensal</div>
            </div>
            <div class="grid grid-cols-2 gap-4 mb-4">
              <div>
                <p class="text-slate-400 text-xs uppercase font-bold">Fluxo Operacional</p>
                <p class="text-xl font-bold ${margemLivre > 0 ? 'text-emerald-400' : 'text-rose-400'}">
                  ${app.fmt(margemLivre)}
                </p>
              </div>
              <div class="text-right">
                <p class="text-slate-400 text-xs uppercase font-bold">Patrimônio (+)</p>
                <p class="text-xl font-bold text-amber-300">
                  ${app.fmt(investments)}
                </p>
              </div>
            </div>
            <div class="text-right mb-4">
              <p class="text-slate-400 text-xs uppercase font-bold">Projeção de Fluxo Anual</p>
              <p class="text-xl font-bold text-indigo-300">
                ${app.fmt(margemLivre * 12)}
              </p>
            </div>
            <p class="text-xs text-slate-400 leading-relaxed border-t border-white/10 pt-3">
              <i class="fas fa-info-circle mr-1"></i> "Fluxo Operacional" é o dinheiro que sobra após pagar custos de vida (sem contar investimentos/casa/carro). <br/>
              <i class="fas fa-chart-pie mr-1"></i> Se mantiver esse padrão, em 5 anos você terá gerado <b class="text-white">${app.fmt((margemLivre * 12 * 5) * 1.3)}</b> de caixa livre (além dos ativos já comprados).
            </p>
          </div>
        </div>
        <!-- COLUNA 2: SIMULADORES E METAS -->
        <div class="space-y-6">
          <h3 class="text-2xl font-black text-slate-800 flex items-center gap-2">
            <i class="fas fa-university text-emerald-600"></i> Construção de Patrimônio
          </h3>
          <!-- SIMULADOR DA CAIXINHA -->
          <div class="glass-card p-6" id="sim-box-card">
            <h4 class="font-bold text-slate-800 mb-2 flex justify-between">
              <span>Simulador de "Caixinha"</span>
              <i class="fas fa-sliders-h text-slate-400"></i>
            </h4>
            <p class="text-xs text-slate-500 mb-6">Quanto da sua renda você aceita separar todo mês para dias difíceis?</p>
            <div class="mb-6">
              <div class="flex justify-between text-xs font-bold text-slate-600 mb-2">
                <span>Contribuir: <span id="sim-input-val" class="text-emerald-600 text-base">10%</span> da Renda</span>
                <span>Renda Info: ${app.fmt(incomes)}</span>
              </div>
              <input type="range" min="1" max="50" value="10" class="w-full accent-emerald-600 h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer" 
                oninput="App.updateCaixinhaSim(${incomes}, this.value)">
            </div>
            <div class="bg-emerald-50 rounded-xl p-4 border border-emerald-100">
              <div class="flex justify-between items-center mb-3">
                <span class="text-xs font-bold text-emerald-800 uppercase">Aporte Mensal</span>
                <span class="font-black text-emerald-700 text-lg" id="sim-aporte-val">${app.fmt(incomes * 0.1)}</span>
              </div>
               <div class="space-y-2">
                  <div class="flex justify-between text-sm text-slate-600">
                      <span>Em 6 meses:</span>
                      <span class="font-bold text-slate-800" id="sim-result-6m">${app.fmt(incomes * 0.1 * 6)}</span>
                  </div>
                  <div class="flex justify-between text-sm text-slate-600">
                      <span>Em 1 ano:</span>
                      <span class="font-bold text-slate-800" id="sim-result-12m">${app.fmt(incomes * 0.1 * 12)}</span>
                  </div>
                  <div class="flex justify-between text-sm text-slate-600 pt-2 border-t border-emerald-200/50">
                      <span>Meta (reserva de 3 meses):</span>
                      <span class="font-bold text-emerald-700">${app.fmt(operationalExpenses * 3)}</span>
                  </div>
                  <p class="text-[10px] text-right text-slate-400 mt-1" id="sim-meta-text">
                      Você atingiria sua segurança em <b>${Math.ceil((operationalExpenses * 3) / (incomes * 0.1))} meses</b>.
                  </p>
              </div>
            </div>
          </div>
          <!-- ADVICE CARD -->
          <div class="p-6 rounded-2xl bg-amber-50 border border-amber-100">
            <div class="flex gap-4">
              <div class="text-amber-500 text-2xl mt-1"><i class="fas fa-lightbulb"></i></div>
              <div>
                <h4 class="font-bold text-amber-800 mb-1">Estratégia do Economista</h4>
                <p class="text-sm text-amber-900/80 text-justify leading-relaxed">
                  ${Object.keys(futureInstallments).length > 0 && margemLivre > 0
                    ? "Sua prioridade: <b>Calibre os juros</b> dos seus financiamentos na lista ao lado. Se a taxa de juros for maior que o rendimento do CDB (aprox 0.9% am), use sua sobra de caixa para quitar dívidas. Se for menor, invista!"
                    : "O melhor investimento inicial é a sua paz. Comece sua 'caixinha' hoje, mesmo que seja com 1% da renda. O hábito é mais importante que o valor."}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    container.classList.remove('text-center');
    container.innerHTML = html;
    container.parentElement.classList.remove('hidden');
  }
}
