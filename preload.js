const { contextBridge, ipcRenderer } = require('electron');

window.addEventListener('DOMContentLoaded', () => {
    console.log('Ambiente seguro ativado.');
});

contextBridge.exposeInMainWorld('api', {
    buscarOS: (numeroOS) => ipcRenderer.invoke('buscar-os', numeroOS),
    testarConexao: () => ipcRenderer.invoke('testar-conexao'),
    imprimirEtiquetas: (dados) => ipcRenderer.send('imprimir-etiquetas', dados),
    carregarConfig: () => ipcRenderer.invoke('carregar-config'),
    salvarConfig: (config) => ipcRenderer.invoke('salvar-config', config),
    obterImpressoras: () => ipcRenderer.invoke('obter-impressoras'),
    onReceberDadosImpressao: (callback) => ipcRenderer.on('dados-impressao', (event, dados) => callback(dados)),
    dispararImpressaoNativa: () => ipcRenderer.send('executar-impressao')
});
