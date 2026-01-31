// Componente Modal centralizado
export default class Modal {
  static open(content) {
    const overlay = document.getElementById('modal-overlay');
    const modal = document.getElementById('modal-transaction');
    modal.innerHTML = content;
    overlay.classList.remove('hidden');
    modal.classList.remove('hidden');
  }
  static close() {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.getElementById('modal-transaction').classList.add('hidden');
  }
}