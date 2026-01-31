export default class Tabs {
  constructor(tabs, containerId) {
    this.tabs = tabs;
    this.containerId = containerId;
    this.activeTab = Object.keys(tabs)[0];
  }

  render() {
    const container = document.getElementById(this.containerId);
    if (!container) return;
    container.innerHTML = `
      <div class="tabs-header flex gap-2 mb-4">
        ${Object.keys(this.tabs).map(tab => `
          <button class="tab-btn px-4 py-2 rounded-t-lg font-bold ${tab === this.activeTab ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}" data-tab="${tab}">
            ${this.tabs[tab].label}
          </button>
        `).join('')}
      </div>
      <div class="tabs-content p-4 bg-white rounded-b-lg shadow" id="tabs-content"></div>
    `;
    this.attachEvents();
    this.renderContent();
  }

  attachEvents() {
    const container = document.getElementById(this.containerId);
    container.querySelectorAll('.tab-btn').forEach(btn => {
      btn.onclick = (e) => {
        this.activeTab = btn.dataset.tab;
        this.render();
      };
    });
  }

  renderContent() {
    const content = document.getElementById('tabs-content');
    if (!content) return;
    const tab = this.tabs[this.activeTab];
    if (typeof tab.render === 'function') {
      tab.render(content);
    } else {
      content.innerHTML = tab.content || '';
    }
  }
}
