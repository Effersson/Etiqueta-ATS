const btnBuscar = document.getElementById('btnBuscar');
const preview = document.getElementById('preview');
const modalConfig = document.getElementById('modalConfig');
let dadosOS = null;
let configuracaoCompleta = {};
let imagemQrPronta = '';

function formatarData(data) {
    if (!data) return '';
    const d = new Date(data);
    return d.toLocaleDateString('pt-BR');
}

// Captura de Atalhos Globais na Tela Principal
window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && document.activeElement.id === 'numeroOS') {
        btnBuscar.click();
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        document.getElementById('btnImprimir').click();
    }
});

async function iniciarSistema() {
    configuracaoCompleta = await window.api.carregarConfig() || {};
    
    // Alimenta inputs da barra lateral
    document.getElementById('largura').value = configuracaoCompleta.largura || 70;
    document.getElementById('altura').value = configuracaoCompleta.altura || 30;
    document.getElementById('quantidade').value = configuracaoCompleta.quantidade || 1;
    document.getElementById('colunas').value = configuracaoCompleta.colunas || "1";
    document.getElementById('chkQrCode').checked = configuracaoCompleta.qrcodeAtivo ?? true;

    // Alimenta o Modal de Configurações
    document.getElementById('cfgHost').value = configuracaoCompleta.host || '';
    document.getElementById('cfgPorta').value = configuracaoCompleta.port || 3050;
    document.getElementById('cfgBanco').value = configuracaoCompleta.database || '';
    document.getElementById('cfgUsuario').value = configuracaoCompleta.user || '';
    document.getElementById('cfgSenha').value = configuracaoCompleta.password || '';

    try {
        const impressoras = await window.api.obterImpressoras();
        const selectImp = document.getElementById('cfgImpressora');
        
        selectImp.innerHTML = `
            <option value="">Impressora Padrão do Windows</option>
            <option value="salvar_como_pdf">💾 Salvar como Arquivo PDF (Cortado 70x30)</option>
        `;
        
        impressoras.forEach(imp => {
            const opt = document.createElement('option');
            opt.value = imp.name;
            opt.textContent = imp.name;
            if (configuracaoCompleta && imp.name === configuracaoCompleta.impressoraSelecionada) {
                opt.selected = true;
            }
            selectImp.appendChild(opt);
        });

        if (configuracaoCompleta && configuracaoCompleta.impressoraSelecionada === "salvar_como_pdf") {
            document.getElementById('cfgImpressora').value = "salvar_como_pdf";
        }
    } catch (err) { 
        console.error("Erro ao listar impressoras:", err); 
    }
}

// Controle do Modal (Abrir e Fechar)
document.getElementById('btnAbrirConfig').addEventListener('click', () => modalConfig.style.display = 'flex');
document.getElementById('btnFecharConfig').addEventListener('click', () => modalConfig.style.display = 'none');
document.getElementById('btnFecharX').addEventListener('click', () => modalConfig.style.display = 'none');

document.getElementById('btnTestarConexao').addEventListener('click', async () => {
    atualizarObjetoConfigDoModal();
    const res = await window.api.testarConexao();
    if (res.sucesso) alert('Conexão estabelecida com sucesso!');
    else alert('Falha na conexão: \n' + res.erro);
});

document.getElementById('btnSalvarConfig').addEventListener('click', async () => {
    atualizarObjetoConfigDoModal();
    // Garante que as propriedades laterais continuem salvas no mesmo arquivo
    configuracaoCompleta.largura = document.getElementById('largura').value;
    configuracaoCompleta.altura = document.getElementById('altura').value;
    configuracaoCompleta.quantidade = document.getElementById('quantidade').value;
    configuracaoCompleta.colunas = document.getElementById('colunas').value;
    configuracaoCompleta.qrcodeAtivo = document.getElementById('chkQrCode').checked;

    await window.api.salvarConfig(configuracaoCompleta);
    alert('Configurações salvas com sucesso!');
    modalConfig.style.display = 'none';
    renderizarEtiqueta();
});

function atualizarObjetoConfigDoModal() {
    configuracaoCompleta.host = document.getElementById('cfgHost').value;
    configuracaoCompleta.port = document.getElementById('cfgPorta').value;
    configuracaoCompleta.database = document.getElementById('cfgBanco').value;
    configuracaoCompleta.user = document.getElementById('cfgUsuario').value;
    configuracaoCompleta.password = document.getElementById('cfgSenha').value;
    configuracaoCompleta.impressoraSelecionada = document.getElementById('cfgImpressora').value;
}

btnBuscar.addEventListener('click', async () => {
    const numeroOS = document.getElementById('numeroOS').value;
    if (!numeroOS) return alert('Digite a O.S');

    const resposta = await window.api.buscarOS(numeroOS);
    if (!resposta.sucesso) return alert(resposta.erro);

    const dadosBrutos = resposta.dados;
    if (!dadosBrutos) return alert('Nenhum dado encontrado para esta O.S.');

    dadosOS = {
        IDOS_OSCABECALHO: dadosBrutos.IDOS_OSCABECALHO || dadosBrutos.idos_oscabecalho,
        DATAABERTURAOS: dadosBrutos.DATAABERTURAOS || dadosBrutos.dataaberturaos,
        CLIENTE: dadosBrutos.CLIENTE || dadosBrutos.cliente,
        EQUIPAMENTO: dadosBrutos.EQUIPAMENTO || dadosBrutos.equipamento,
        MARCA: dadosBrutos.MARCA || dadosBrutos.marca,
        MODELO: dadosBrutos.MODELO || dadosBrutos.modelo,
        NUMEROSERIE: dadosBrutos.NUMEROSERIE || dadosBrutos.numeroserie,
        DEFEITO: dadosBrutos.DEFEITO || dadosBrutos.defeito
    };

    imagemQrPronta = resposta.qrImage;
    renderizarEtiqueta();
});

async function renderizarEtiqueta() {
    if (!dadosOS) return;

    const largura = document.getElementById('largura').value;
    const altura = document.getElementById('altura').value;
    const quantidade = parseInt(document.getElementById('quantidade').value) || 1;
    const colunas = document.getElementById('colunas').value;
    const observacao = document.getElementById('observacao').value;
    const qrAtivo = document.getElementById('chkQrCode').checked;

    configuracaoCompleta.largura = largura;
    configuracaoCompleta.altura = altura;
    configuracaoCompleta.quantidade = quantidade;
    configuracaoCompleta.colunas = colunas;
    configuracaoCompleta.qrcodeAtivo = qrAtivo;
    window.api.salvarConfig(configuracaoCompleta);

    preview.innerHTML = '';
    preview.className = 'preview-grid';
    preview.style.gridTemplateColumns = `repeat(${colunas}, auto)`;

    let totalEtiquetas = quantidade;
    if (colunas === "2" && quantidade % 2 !== 0) {
        totalEtiquetas = quantidade + 1;
    }

    for (let i = 0; i < totalEtiquetas; i++) {
        const etiqueta = document.createElement('div');
        
        if (i >= quantidade) {
            etiqueta.className = 'etiqueta';
            etiqueta.style.width = `${largura}mm`;
            etiqueta.style.height = `${altura}mm`;
            etiqueta.style.visibility = 'hidden';
            preview.appendChild(etiqueta);
            continue;
        }

        etiqueta.className = 'etiqueta';
        etiqueta.style.width = `${largura}mm`;
        etiqueta.style.height = `${altura}mm`;

        let qrHtml = '';
        if (qrAtivo && imagemQrPronta) {
            qrHtml = `<img src="${imagemQrPronta}" class="qrcode">`;
        }

        etiqueta.innerHTML = `
        <div class="topo">
            <div class="os-container">
                <span class="os-texto">O.S.</span>
                <span class="os-numero">${dadosOS.IDOS_OSCABECALHO}</span>
            </div>
            <div class="topo-centro">
                <span class="valor-destaque">${dadosOS.MARCA || ''} ${dadosOS.MODELO || ''}</span>
            </div>
            <div class="topo-direita">
                <div class="data">${dadosOS.DATAABERTURAOS ? formatarData(dadosOS.DATAABERTURAOS) : ''}</div>
            </div>
        </div>
        
        <div class="conteudo-etiqueta">
            <div class="cliente-nome">${dadosOS.CLIENTE || 'CLIENTE NÃO INFORMADO'}</div>
            <div class="linha"><span class="label">Equip:</span><span class="valor">${dadosOS.EQUIPAMENTO || ''}</span></div>
            <div class="linha"><span class="label">Série:</span><span class="valor">${dadosOS.NUMEROSERIE || ''}</span></div>
            <div class="linha"><span class="label">Def:</span><span class="valor">${dadosOS.DEFEITO || ''}</span></div>
            ${observacao ? `<div class="obs"><span class="label">Obs:</span> ${observacao}</div>` : ''}
        </div>
        ${qrHtml}
    `;

        preview.appendChild(etiqueta);
    }
}

['input', 'change'].forEach(ev => {
    document.querySelectorAll('.sidebar input, .sidebar select, .sidebar textarea').forEach(el => {
        if (el.id !== 'numeroOS') {
            el.addEventListener(ev, renderizarEtiqueta);
        }
    });
});

document.getElementById('btnImprimir').addEventListener('click', () => {
    if (!dadosOS) return alert('Busque uma O.S antes de imprimir');
    window.api.imprimirEtiquetas({
        dadosOS,
        largura: document.getElementById('largura').value,
        altura: document.getElementById('altura').value,
        quantidade: document.getElementById('quantidade').value,
        colunas: document.getElementById('colunas').value,
        observacao: document.getElementById('observacao').value,
        qrcodeAtivo: document.getElementById('chkQrCode').checked,
        qrImage: imagemQrPronta
    });
});

iniciarSistema();
