// [FILEPATH:utils/Money.js]
export default class Money {
    /**
     * Converte um valor Float (10.50) para Inteiro (1050 centavos)
     * Resolve problemas de ponto flutuante do JS.
     */
    static toInt(value) {
        return Math.round((value || 0) * 100);
    }

    /**
     * Converte Inteiro (1050 centavos) para Float (10.50)
     * Usado apenas para devolver o valor para a tela/banco.
     */
    static toFloat(value) {
        return (value || 0) / 100;
    }

    /**
     * Soma segura: (A + B)
     * Evita erros como 0.1 + 0.2 = 0.30000000004
     */
    static add(a, b) {
        const intA = this.toInt(a);
        const intB = this.toInt(b);
        return this.toFloat(intA + intB);
    }

    /**
     * Subtração segura: (A - B)
     */
    static subtract(a, b) {
        const intA = this.toInt(a);
        const intB = this.toInt(b);
        return this.toFloat(intA - intB);
    }

    /**
     * Multiplicação segura (Ex: Valor * Quantidade)
     */
    static multiply(value, multiplier) {
        const intValue = this.toInt(value);
        // Multiplicação pode gerar frações de centavos, arredondamos novamente
        return this.toFloat(Math.round(intValue * multiplier));
    }

    /**
     * Formatação Padrão (R$)
     */
    static format(value) {
        return (value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    }
}