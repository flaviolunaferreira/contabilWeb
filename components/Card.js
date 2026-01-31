// Componente Card reutilizável
export default function Card({ title, content, actions = '' }) {
  return `<div class="glass-card p-6 rounded-2xl shadow-sm">
    <h3 class="font-bold text-lg mb-2">${title}</h3>
    <div>${content}</div>
    <div class="mt-4">${actions}</div>
  </div>`;
}