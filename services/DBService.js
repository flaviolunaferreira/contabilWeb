// Serviço central de acesso ao banco de dados
export default class DBService {
  static async getAllTransactions() {
    return window.DB.getAllTransactions();
  }
  // ...outros métodos
}