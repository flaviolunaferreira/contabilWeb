// [FILEPATH:utils/DateUtils.js]
export default class DateUtils {
    
    // Lista de Feriados Nacionais Fixos (BR)
    static HOLIDAYS = [
        '01-01', // Confraternização Universal
        '04-21', // Tiradentes
        '05-01', // Dia do Trabalho
        '09-07', // Independência
        '10-12', // N. Sra. Aparecida
        '11-02', // Finados
        '11-15', // Proclamação da República
        '12-25'  // Natal
    ];

    /**
     * Converte string 'YYYY-MM-DD' para Date local (00:00:00).
     * Evita o bug de UTC que joga a data para o dia anterior.
     */
    static parseLocal(dateStr) {
        if (!dateStr) return new Date();
        const [y, m, d] = dateStr.split('-').map(Number);
        return new Date(y, m - 1, d, 0, 0, 0, 0);
    }

    /**
     * Converte Date para string 'YYYY-MM-DD' respeitando localidade.
     */
    static toIso(date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    /**
     * Verifica se é dia útil (Não é sábado/domingo nem feriado)
     */
    static isBusinessDay(date) {
        const day = date.getDay();
        if (day === 0 || day === 6) return false; // Domingo ou Sábado

        const monthDay = this.toIso(date).slice(5); // Pega 'MM-DD'
        if (this.HOLIDAYS.includes(monthDay)) return false;

        return true;
    }

    /**
     * Calcula o 5º dia útil do mês/ano informado.
     * Retorna o número do dia (ex: 7).
     */
    static get5thBusinessDay(year, month) {
        let businessDaysCount = 0;
        let day = 1;
        
        // Loop de segurança até dia 31
        while (day <= 31) {
            const date = new Date(year, month, day);
            if (this.isBusinessDay(date)) {
                businessDaysCount++;
            }
            if (businessDaysCount === 5) {
                return day;
            }
            day++;
        }
        return 7; // Fallback se falhar
    }

    /**
     * Adiciona meses a uma data de forma segura (Clamping).
     * Ex: 31/01 + 1 mês -> 28/02 (e não 03/03)
     */
    static addMonths(date, months) {
        const d = new Date(date);
        const originalDay = d.getDate();
        d.setDate(1); // Vai pro dia 1 para evitar pular mês
        d.setMonth(d.getMonth() + months);
        
        const daysInTargetMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        // Mantém o dia original ou o último dia do mês (o que for menor)
        d.setDate(Math.min(originalDay, daysInTargetMonth));
        return d;
    }
}