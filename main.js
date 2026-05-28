const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const fbBackend = require('./backend/firebird');

let mainWindow;
let printWindow;
const configPath = path.join(__dirname, 'src', 'config.json');

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400, 
        height: 900,
        icon: path.join(__dirname, 'icone.ico'),
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        }
    });

    mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

    mainWindow.webContents.on('before-input-event', (event, input) => {
        if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
            event.preventDefault();
        }
    });
}

// Função auxiliar para limpar a janela oculta da memória do computador
function destruirJanelaImpressao() {
    if (printWindow) {
        printWindow.destroy();
        printWindow = null;
    }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('buscar-os', async (event, numeroOS) => {
    try {
        const dadosBrutos = await fbBackend.buscarOS(numeroOS);
        const dados = Array.isArray(dadosBrutos) ? dadosBrutos : dadosBrutos;
        
        if (!dados) return { sucesso: false, erro: 'O.S não encontrada' };

        const QRCode = require('qrcode');
        const idOS = dados.IDOS_OSCABECALHO || dados.idos_oscabecalho;
        const qrBase64 = await QRCode.toDataURL(`OS:${idOS}`, { width: 150, margin: 1 });

        return { sucesso: true, dados, qrImage: qrBase64 };
    } catch (err) {
        return { sucesso: false, erro: err.message };
    }
});

ipcMain.handle('testar-conexao', async () => {
    try { return await fbBackend.testarConexao(); } catch (err) { return { sucesso: false, erro: err.message }; }
});

ipcMain.handle('carregar-config', () => {
    if (fs.existsSync(configPath)) return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    return null;
});

ipcMain.handle('salvar-config', (event, novaConfig) => {
    fs.writeFileSync(configPath, JSON.stringify(novaConfig, null, 2));
    return true;
});

ipcMain.handle('obter-impressoras', async () => {
    return await mainWindow.webContents.getPrintersAsync();
});

ipcMain.on('imprimir-etiquetas', (event, dados) => {
    if (printWindow) printWindow.destroy();
    
    printWindow = new BrowserWindow({ 
        show: false, 
        webPreferences: { 
            nodeIntegration: true, 
            contextIsolation: false 
        }
    });
    
    printWindow.loadFile(path.join(__dirname, 'src', 'etiqueta.html'));
    
    printWindow.webContents.on('did-finish-load', () => {
        printWindow.webContents.send('preparar-impressao', dados);
    });
});

// Substitua o bloco antigo ipcMain.on('executar-impressao', ...) no seu main.js por este corrigido:
ipcMain.on('executar-impressao', () => {
    if (!printWindow) return;
    
    // FORÇA A LEITURA DIRETA DO DISCO NO MOMENTO DO CLIQUE
    let cfg = { impressoraSelecionada: "", largura: "70", altura: "30" };
    try {
        if (fs.existsSync(configPath)) {
            const rawData = fs.readFileSync(configPath, 'utf8');
            cfg = JSON.parse(rawData);
            console.log("Impressora carregada para o disparo:", cfg.impressoraSelecionada);
        }
    } catch (err) {
        console.error("Erro ao ler config para impressão:", err);
    }
    
    const nomeImpressora = cfg.impressoraSelecionada ? cfg.impressoraSelecionada.trim() : "";
    const forcarGeracaoDeArquivoPDF = (nomeImpressora === "salvar_como_pdf");

    if (forcarGeracaoDeArquivoPDF) {
        const opcoesPDF = {
            pageSize: {
                width: (parseFloat(cfg.largura) || 70) / 25.4,
                height: (parseFloat(cfg.altura) || 30) / 25.4
            },
            margins: { marginType: 'none' },
            printBackground: true
        };

        printWindow.webContents.printToPDF(opcoesPDF).then(data => {
            dialog.showSaveDialog(mainWindow, {
                title: 'Salvar Etiqueta em PDF',
                defaultPath: path.join(app.getPath('downloads'), `etiqueta_os_${Date.now()}.pdf`),
                filters: [{ name: 'Arquivos PDF', extensions: ['pdf'] }]
            }).then(file => {
                if (!file.canceled && file.filePath) {
                    fs.writeFileSync(file.filePath, data);
                }
                destruirJanelaImpressao();
            }).catch(err => {
                console.error(err);
                destruirJanelaImpressao();
            });
        }).catch(err => {
            console.error("Erro ao gerar PDF:", err);
            destruirJanelaImpressao();
        });

    } else {
        const larguraMicrons = (parseFloat(cfg.largura) || 70) * 1000;
        const alturaMicrons = (parseFloat(cfg.altura) || 30) * 1000;

        const opcoesImpressao = {
            silent: true,
            printBackground: true,
            margins: { marginType: 'none' },
            pageSize: { width: larguraMicrons, height: alturaMicrons }
        };

        // INJEÇÃO DO NOME DO HARDWARE TRATADO
        if (nomeImpressora !== "") {
            opcoesImpressao.deviceName = nomeImpressora;
        }

        printWindow.webContents.print(opcoesImpressao, (success, failureReason) => {
            if (!success) {
                console.log(`Falha na impressão física: ${failureReason}`);
                
                // MODO CONTINGÊNCIA: Se o Windows rejeitar o nome estrito por falha de cache do driver,
                // tenta mandar para a padrão para não travar o trabalho do operador
                if (failureReason.toLowerCase().includes('device') || failureReason.toLowerCase().includes('invalid')) {
                    console.log("Nome inválido detectado pelo driver. Forçando envio alternativo...");
                    const contingenciaOptions = { ...opcoesImpressao };
                    delete contingenciaOptions.deviceName; 
                    printWindow.webContents.print(contingenciaOptions, () => destruirJanelaImpressao());
                } else {
                    dialog.showErrorBox('Erro de Impressão', `Não foi possível enviar para a impressora física. Certifique-se de que ela está ligada. Motivo: ${failureReason}`);
                    destruirJanelaImpressao();
                }
            } else {
                destruirJanelaImpressao();
            }
        });
    }
});


