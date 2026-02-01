export default class ConfigView {
  static render(container, {store, app}) {
    // A lógica desta tela é majoritariamente estática no HTML (index.html),
    // controlada via DataMgr global.
    // Esta função garante que, se expandirmos para configurações dinâmicas,
    // o container estará pronto.
    
    // Futuro: Poderíamos mover o HTML do index.html para cá.
    console.log("ConfigView renderizada.");
  }
}
