// Componente: ProtectedRoute
// Responsabilidade: só mostra a tela com sessão aberta. Sem ela, leva ao login e guarda o endereço
//   pedido (`state.de`), para a pessoa voltar a ele depois de entrar. Leva a barra da cor em teste (EC-14) a
//   todas as telas de dentro; em Nossa casa, ela é a do próprio painel, com o teclado por perto.
// Depende de: AuthContext, react-router-dom, components/casa/BarraDaPrevia

import React, { useContext } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import CarregandoPagina from './CarregandoPagina';
import BarraDaPrevia from './casa/BarraDaPrevia';

export const ProtectedRoute = ({ children }) => {
    const { authenticated, loading } = useContext(AuthContext);
    const { pathname, search } = useLocation();

    if (!loading && !authenticated) return <Navigate to="/login" replace state={{ de: pathname + search }} />;
    if (loading) return <CarregandoPagina />;
    return <>{children}{pathname !== '/casa' && <BarraDaPrevia />}</>;
};
