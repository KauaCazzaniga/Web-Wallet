// Componente: ImportarExtrato
// Responsabilidade: botão que escolhe um PDF, lê, abre a revisão e grava o que ficou marcado.
// Depende de: services/importacao, RevisarExtrato, FinanceContext, AvisoContext

import React, { useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import Botao from '../base/Botao';
import RevisarExtrato from './RevisarExtrato';
import { useFinance } from '../../context/FinanceContext';
import { useAviso } from '../../contexts/AvisoContext';
import { gravarImportacao, lerExtrato } from '../../services/importacao';
import { mensagemErroImportacao } from '../../utils/erroImportacao';

const TAMANHO_MAXIMO = 10 * 1024 * 1024;

/** @param {{ temConexaoBancaria?: boolean }} props */
export default function ImportarExtrato({ temConexaoBancaria = false }) {
  const { importedKeys, addImportedKeys, importTransactionsBatch } = useFinance();
  const { avisar } = useAviso();
  const arquivoRef = useRef(null);
  const [lendo, setLendo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [extrato, setExtrato] = useState(null);

  const ler = async (evento) => {
    const arquivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!arquivo) return;
    if (arquivo.type !== 'application/pdf' && !arquivo.name.toLowerCase().endsWith('.pdf')) {
      avisar('Este arquivo não é um PDF. Baixe o extrato em PDF no app do banco e tente de novo.', { tipo: 'erro' });
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO) {
      avisar('O arquivo passa de 10 MB. Baixe um período menor no app do banco.', { tipo: 'erro' });
      return;
    }
    setLendo(true);
    try {
      setExtrato(await lerExtrato(arquivo, importedKeys));
    } catch (erro) {
      avisar(mensagemErroImportacao(erro, 'Não foi possível ler o extrato'), { tipo: 'erro' });
    } finally {
      setLendo(false);
    }
  };

  const mudarLinha = (idLocal, mudanca) => setExtrato((atual) => ({
    ...atual, transacoes: atual.transacoes.map((t) => (t.idLocal === idLocal ? { ...t, ...mudanca } : t)),
  }));

  const confirmar = async (destinos) => {
    setSalvando(true);
    try {
      const { gravadas, chaves } = await gravarImportacao(extrato.transacoes, destinos);
      await importTransactionsBatch(gravadas);
      addImportedKeys(chaves);
      setExtrato(null);
      avisar(gravadas.length === 1 ? '1 lançamento importado.' : `${gravadas.length} lançamentos importados.`);
    } catch (erro) {
      avisar(mensagemErroImportacao(erro, 'Não foi possível salvar os lançamentos importados'), { tipo: 'erro' });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      <Botao onClick={() => !lendo && arquivoRef.current?.click()} aria-disabled={lendo}>
        <FileUp size={18} aria-hidden="true" />{lendo ? 'Lendo o extrato…' : 'Importar extrato'}
      </Botao>
      <input ref={arquivoRef} type="file" accept=".pdf,application/pdf" onChange={ler} hidden aria-label="Extrato em PDF" />
      {extrato && (
        <RevisarExtrato
          extrato={extrato} salvando={salvando} temConexaoBancaria={temConexaoBancaria}
          aoMudarLinha={mudarLinha} aoConfirmar={confirmar} aoFechar={() => setExtrato(null)}
        />
      )}
    </>
  );
}
