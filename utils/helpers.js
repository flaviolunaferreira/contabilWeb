// [FILEPATH:utils/helpers.js]
import DateUtils from './DateUtils.js';

export function fmt(v) { 
    return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// Wrappers para manter compatibilidade com código legado se necessário
export function addMonthsPreservingDay(startDate, monthsToAdd) {
    return DateUtils.addMonths(startDate, monthsToAdd);
}

export function calculate5thBusinessDay(year, month) {
    return DateUtils.get5thBusinessDay(year, month);
}