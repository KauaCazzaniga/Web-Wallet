// Componente: Aparencia
// Responsabilidade: tema claro ou escuro, por aparelho. A cor da casa e o jeito de cada pessoa ficam em Nossa casa.
// Depende de: ThemeContext, components/base

import React, { useContext } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Caminho } from '../base/Lista';
import Painel from '../base/Painel';
import Segmento from '../base/Segmento';
import { Nota, TituloSecao } from '../base/Texto';
import { ThemeContext } from '../../contexts/ThemeContext';

const TEMAS = [
  { valor: 'light', nome: 'Claro', icone: <Sun size={18} aria-hidden="true" /> },
  { valor: 'dark', nome: 'Escuro', icone: <Moon size={18} aria-hidden="true" /> },
];

export default function Aparencia() {
  const { themeMode, setThemeMode } = useContext(ThemeContext);
  return (
    <Painel aria-labelledby="aparencia">
      <TituloSecao id="aparencia">Aparência</TituloSecao>
      <div style={{ margin: '16px 0 12px' }}><Segmento rotulo="Tema" opcoes={TEMAS} valor={themeMode} aoMudar={setThemeMode} /></div>
      <Nota>O tema vale só neste aparelho.</Nota>
      <Caminho to="/casa">Mudar as cores em Nossa casa</Caminho>
    </Painel>
  );
}
