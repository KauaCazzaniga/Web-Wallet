// Componente: ProtectedRoute
// Responsabilidade: só mostra a tela com sessão aberta. Sem ela, leva ao login e guarda o endereço
//   pedido (`state.de`), para a pessoa voltar a ele depois de entrar.
// Depende de: AuthContext, react-router-dom

import React, { useContext } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import CarregandoPagina from './CarregandoPagina';

export const ProtectedRoute = ({ children }) => {
    const { authenticated, loading } = useContext(AuthContext);
    const { pathname, search } = useLocation();

    if (loading) return <CarregandoPagina />;
    if (!authenticated) return <Navigate to="/login" replace state={{ de: pathname + search }} />;
    return children;
};
