const Firebird = require('node-firebird');
const fs = require('fs');
const path = require('path');

const configPath = path.join(__dirname, '..', 'src', 'config.json');

function obterOpcoes() {
    if (!fs.existsSync(configPath)) {
        throw new Error("Arquivo config.json não encontrado no diretório src/");
    }
    const raw = fs.readFileSync(configPath, 'utf8');
    const cfg = JSON.parse(raw);
    return {
        host: cfg.host,
        port: parseInt(cfg.port) || 3050,
        database: cfg.database,
        user: cfg.user,
        password: cfg.password,
        lowercase_keys: false,
        role: null,
        pageSize: 4096
    };
}

function testarConexao() {
    return new Promise((resolve) => {
        try {
            const options = obterOpcoes();
            Firebird.attach(options, function (err, db) {
                if (err) {
                    resolve({ sucesso: false, erro: err.message });
                } else {
                    db.detach();
                    resolve({ sucesso: true });
                }
            });
        } catch (error) {
            resolve({ sucesso: false, erro: error.message });
        }
    });
}

function buscarOS(numeroOS) {
    return new Promise((resolve, reject) => {
        let options;
        try {
            options = obterOpcoes();
        } catch (e) {
            return reject(new Error("Erro ao carregar credenciais do banco: " + e.message));
        }

        Firebird.attach(options, function (err, db) {
            if (err) return reject(err);

            const sql = `
                SELECT
                    O.IDOS_OSCABECALHO,
                    O.DATAABERTURAOS,
                    C.NOME AS CLIENTE,
                    P.DESCRICAO AS EQUIPAMENTO,
                    P.NUMEROSERIE,
                    M.DESCRICAO AS MARCA,
                    MO.DESCRICAO AS MODELO,
                    D.DESCRICAO AS DEFEITO
                FROM OS_OSCABECALHO O
                LEFT JOIN CLIENTE C ON C.CODCLIENTE = O.CODCLIENTE
                LEFT JOIN OS_OSEQUIPAMENTO E ON E.IDOS_OSCABECALHO = O.IDOS_OSCABECALHO
                LEFT JOIN OS_PATRIMONO P ON P.IDOS_PATRIMONO = E.IDOS_PATRIMONO_DEFEITO
                LEFT JOIN OS_MARCA M ON M.IDOS_MARCA = P.IDOS_COR
                LEFT JOIN OS_MODELO MO ON MO.IDOS_MODELO = P.IDOS_MODELO
                LEFT JOIN OS_OSDEFEITO D ON D.IDOS_OSCABECALHO = O.IDOS_OSCABECALHO
                WHERE O.IDOS_OSCABECALHO = ?
            `;

            db.query(sql, [numeroOS], (err, result) => {
                db.detach();
                if (err) return reject(err);
                if (!result || result.length === 0) return reject(new Error('O.S não encontrada'));
                
                resolve(result[0]); 
            });
        });
    });
}

module.exports = {
    buscarOS,
    testarConexao
};
