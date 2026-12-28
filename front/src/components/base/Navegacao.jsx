// Componente: Navegacao
// Responsabilidade: a única navegação do app, com o "Lançar", que funciona em qualquer tela. No
//   computador fica no topo; no celular, as três telas principais e o "Mais" vão para a barra inferior.
// Depende de: react-router-dom, AuthContext, ThemeContext, EspacoContext, components/base, NovoLancamento,
//   motion/efeitos

import React, { createElement, useContext, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import styled, { css, keyframes } from 'styled-components';
import {
  CalendarDays, ChartColumn, Ellipsis, List, LogOut, Moon, Plus, Repeat, Settings, Sun, TrendingUp, Users, Wallet,
} from 'lucide-react';
import { AuthContext } from '../../contexts/AuthContext';
import { ThemeContext } from '../../contexts/ThemeContext';
import { useEspaco } from '../../contexts/EspacoContext';
import Avatar from './Avatar';
import Botao from './Botao';
import NovoLancamento from '../lancamentos/NovoLancamento';
import { comMouse, onda, riscar } from '../../motion/efeitos';
import { DUR_CSS, EASE_CSS } from '../../motion/tokens';
import { LARGURA } from '../../styles/tokens';
import { dataSugerida } from '../dashboard/dashboardUtils';

const PRINCIPAIS = [
  { para: '/mes', nome: 'Mês', icone: Wallet },
  { para: '/lancamentos', nome: 'Lançamentos', icone: List },
  { para: '/calendario', nome: 'Calendário', icone: CalendarDays },
];
/** `topo`: também aparece na barra de cima quando há largura. */
const DEMAIS = [
  { para: '/casa', nome: 'Nossa casa', icone: Users, topo: true },
  { para: '/investimentos', nome: 'Investimentos', icone: TrendingUp, topo: true },
  { para: '/relatorios', nome: 'Relatórios', icone: ChartColumn, topo: true },
  { para: '/assinaturas', nome: 'Assinaturas', icone: Repeat },
  { para: '/configuracoes', nome: 'Configurações', icone: Settings },
];

const desenhar = (icone) => createElement(icone, { size: 20, strokeWidth: 1.7, 'aria-hidden': true });

const Barra = styled.header`
  position: relative; z-index: 300; display: flex; align-items: center; gap: var(--e5);
  max-width: ${LARGURA.maxima}; margin: 0 auto; padding: 18px ${LARGURA.margem}; color: var(--texto);
  font: 400 var(--t-corpo) / 1.5 var(--f-texto);
  @media (max-width: 760px) { padding: var(--e3) 18px; gap: var(--e3); > a { margin-right: auto; } }
`;
const Marca = styled(Link)`
  display: flex; align-items: center; min-height: 44px; text-decoration: none;
  font: 600 23px var(--f-titulo); color: var(--titulo);
  /* O ponto da marca: metade azul, metade rosa. */
  &::after {
    content: ''; align-self: flex-end; width: 10px; height: 10px; margin: 0 0 13px 4px; border-radius: 50%; background: var(--mistura-fina);
    transition: transform ${DUR_CSS.base} ${EASE_CSS.mola};
  }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) { &:hover::after { transform: scale(1.4) rotate(180deg); } }
`;
const Telas = styled.nav`
  display: flex; gap: 6px; flex: 1; min-width: 0;
  @media (max-width: 760px) {
    position: fixed; inset: auto 0 0 0; z-index: 500; gap: var(--e1);
    padding: 6px 8px calc(6px + env(safe-area-inset-bottom, 0px));
    background: var(--superficie); border-top: 1px solid var(--linha);
  }
`;
const item = css`
  display: flex; align-items: center; justify-content: center; gap: var(--e2); min-height: 44px; padding: 8px 14px;
  border: 0; border-radius: var(--raio); background: none; color: var(--texto); text-decoration: none; cursor: pointer;
  font: 600 var(--t-corpo) / 1.25 var(--f-texto); white-space: nowrap;
  transition: color ${DUR_CSS.fast}, background ${DUR_CSS.fast}; -webkit-tap-highlight-color: transparent;
  ${onda('var(--acao)')}
  > svg { display: none; }
  /* Onde a pessoa está: barra nas duas cores. Sob o mouse, a mesma barra se anuncia, menor. */
  &::before {
    content: ''; position: absolute; inset: auto 14px 4px; height: 3px; border-radius: 2px; background: var(--mistura-fina);
    transform: scaleX(0); transition: transform ${DUR_CSS.base} ${EASE_CSS.out};
  }
  ${comMouse`&:hover { color: var(--acao); } &:hover::before { transform: scaleX(0.4); }`}
  &[aria-current='page'] { background: var(--acao-suave); color: var(--acao); }
  &[aria-current='page']::before { transform: none; animation: ${riscar} ${DUR_CSS.slow} ${EASE_CSS.out}; }
  @media (prefers-reduced-motion: reduce) { &::before, &[aria-current='page']::before { transition: none; animation: none; } }
  @media (max-width: 760px) {
    &::before { inset: 0 28% auto; }
    flex: 1; flex-direction: column; gap: 2px; min-height: 52px; padding: 6px 2px; font-size: 12px;
    > svg { display: block; }
  }
`;
const Item = styled(NavLink)`
  ${item}
  ${(p) => p.$topo && css`@media (max-width: 1039px) { display: none; }`}
`;
const Mais = styled.button`${item} @media (min-width: 761px) { display: none; }`;
const Conta = styled.button`
  display: grid; place-items: center; width: 44px; height: 44px; margin-left: -8px; padding: 0; border: 0;
  border-radius: 50%; background: none; cursor: pointer;
`;
const abrir = keyframes`from { opacity: 0; transform: translateY(-6px) scale(0.96); }`;
const Menu = styled.div`
  transform-origin: top right; animation: ${abrir} ${DUR_CSS.fast} ${EASE_CSS.out};
  @media (prefers-reduced-motion: reduce) { animation: none; }
  position: absolute; top: calc(100% - 8px); right: 32px; width: 264px; padding: var(--e2);
  border-radius: var(--raio-maior); background: var(--superficie); box-shadow: var(--sombra), inset 0 0 0 1px var(--linha);
  > p { margin: 0; padding: 10px 14px; color: var(--apagado); font-size: var(--t-mini); overflow-wrap: anywhere;
    strong { display: block; color: var(--titulo); font: 500 var(--t-destaque) / 1.3 var(--f-titulo); } }
  @media (max-width: 760px) {
    position: fixed; inset: auto 8px calc(76px + env(safe-area-inset-bottom, 0px)) 8px; width: auto; z-index: 501;
  }
`;
const itemDoMenu = css`
  display: flex; align-items: center; gap: var(--e3); width: 100%; min-height: 48px; padding: 8px 14px; border: 0;
  border-radius: var(--raio); background: none; color: var(--texto); text-decoration: none; text-align: left; cursor: pointer;
  font: 600 var(--t-corpo) / 1.25 var(--f-texto);
  ${onda('var(--acao)')}
  svg { transition: transform ${DUR_CSS.base} ${EASE_CSS.mola}; }
  ${comMouse`&:hover { background: var(--acao-suave); color: var(--acao); }`}
  @media (hover: hover) and (prefers-reduced-motion: no-preference) { &:hover svg { transform: translateX(3px); } }
  &[aria-current='page'] { background: var(--acao-suave); color: var(--acao); box-shadow: inset 3px 0 0 var(--acao); }
`;
const LinkDoMenu = styled(NavLink)`
  ${itemDoMenu}
  ${(p) => p.$topo && css`@media (min-width: 1040px) { display: none; }`}
`;
const BotaoDoMenu = styled.button`${itemDoMenu}`;
/** A ação do app. O "+" gira ao passar o mouse. */
const Lancar = styled(Botao)`
  @media (hover: hover) and (prefers-reduced-motion: no-preference) { &:hover svg { transform: rotate(90deg) scale(1.1); } }
`;
const Pular = styled.a`
  position: absolute; left: var(--e4); top: -100px; z-index: 900; padding: 12px 18px; border-radius: var(--raio-menor);
  background: var(--titulo); color: var(--fundo); font: 700 var(--t-corpo) var(--f-texto);
  &:focus { top: var(--e2); }
`;

export default function Navegacao() {
  const { user, logout } = useContext(AuthContext);
  const { isDark, toggleTheme } = useContext(ThemeContext);
  const { eu } = useEspaco();
  const navegar = useNavigate();
  const [busca] = useSearchParams();
  const [aberto, setAberto] = useState(false);
  const [lancando, setLancando] = useState(false);
  const menuRef = useRef(null);
  const quemAbriuRef = useRef(null);

  useEffect(() => {
    if (!aberto) return undefined;
    // O primeiro que aceitar o foco: os que já estão no topo ficam escondidos no menu.
    [...menuRef.current.querySelectorAll('a, button')].some((e) => { e.focus(); return document.activeElement === e; });
    const foraDoMenu = (e) => {
      if (!menuRef.current?.contains(e.target) && !quemAbriuRef.current?.contains(e.target)) setAberto(false);
    };
    const aoTeclar = (e) => {
      if (e.key !== 'Escape') return;
      setAberto(false);
      quemAbriuRef.current?.focus();
    };
    document.addEventListener('pointerdown', foraDoMenu);
    document.addEventListener('focusin', foraDoMenu);
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('pointerdown', foraDoMenu);
      document.removeEventListener('focusin', foraDoMenu);
      document.removeEventListener('keydown', aoTeclar);
    };
  }, [aberto]);

  const alternar = (e) => { quemAbriuRef.current = e.currentTarget; setAberto((a) => !a); };
  const sair = () => { logout(); navegar('/login', { replace: true }); };

  return (
    <>
      <Pular href="#conteudo">Pular para o conteúdo</Pular>
      <Barra>
        <Marca to="/mes">Waltrix</Marca>
        <Telas aria-label="Telas">
          {[...PRINCIPAIS, ...DEMAIS.filter((d) => d.topo)].map(({ para, nome, icone, topo }) => (
            <Item key={para} to={para} $topo={topo}>{desenhar(icone)}{nome}</Item>
          ))}
          <Mais type="button" aria-expanded={aberto} onClick={alternar}>
            {desenhar(Ellipsis)}Mais
          </Mais>
        </Telas>
        <Lancar $variante="destaque" onClick={() => setLancando(true)}>
          <Plus size={20} aria-hidden="true" />Lançar
        </Lancar>
        <Conta type="button" aria-label="Sua conta" aria-expanded={aberto} onClick={alternar}>
          <Avatar pessoa={eu} decorativo />
        </Conta>

        {aberto && (
          <Menu ref={menuRef}>
            <p><strong>{eu?.nome || user?.name}</strong>{user?.email}</p>
            {DEMAIS.map(({ para, nome, icone, topo }) => (
              <LinkDoMenu key={para} to={para} $topo={topo} onClick={() => setAberto(false)}>{desenhar(icone)}{nome}</LinkDoMenu>
            ))}
            <BotaoDoMenu type="button" onClick={toggleTheme}>
              {desenhar(isDark ? Sun : Moon)}
              {isDark ? 'Usar tema claro' : 'Usar tema escuro'}
            </BotaoDoMenu>
            <BotaoDoMenu type="button" onClick={sair}>{desenhar(LogOut)}Sair</BotaoDoMenu>
          </Menu>
        )}
      </Barra>
      {lancando && (
        // Com um mês passado aberto, sugere uma data dele.
        <NovoLancamento dataInicial={dataSugerida(busca.get('mes') || '9999-12')} aoFechar={() => setLancando(false)} />
      )}
    </>
  );
}
