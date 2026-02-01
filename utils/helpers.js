export function fmt(v) { 
    return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); 
}

export function addMonthsPreservingDay(startDate, monthsToAdd) {
    const targetDate = new Date(startDate);
    const originalDay = startDate.getDate();
    targetDate.setDate(1);
    targetDate.setMonth(targetDate.getMonth() + monthsToAdd);
    const daysInMonth = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0).getDate();
    targetDate.setDate(Math.min(originalDay, daysInMonth));
    return targetDate;
}

export function calculate5thBusinessDay(year, month) {
    let count = 0, day = 1;
    while(count < 5) {
        let d = new Date(year, month, day);
        if(d.getDay() !== 0 && d.getDay() !== 6) count++;
        if(count < 5) day++;
    }
    return day;
}