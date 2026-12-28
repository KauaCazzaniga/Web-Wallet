import React, { lazy, Suspense, useContext } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

import { AuthProvider } from './contexts/AuthContext';
import { AuthContext } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { EspacoProvider } from './contexts/EspacoContext';
import { AvisoProvider } from './contexts/AvisoContext';
import EstiloDaCasa from './styles/EstiloDaCasa';
import EstiloGlobal from './styles/EstiloGlobal';
import EstiloPublico from './styles/EstiloPublico';
import { ProtectedRoute } from './components/ProtectedRoute';
import { FinanceProvider } from './context/FinanceContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import CarregandoPagina from './components/CarregandoPagina';
import { carregarPagina } from './utils/carregarPagina';

// Cada página é um pedaço próprio, baixado ao entrar na rota.
const Inicio = lazy(carregarPagina(() => import('./pages/Inicio')));
const Login = lazy(carregarPagina(() => import('./pages/Login')));
const Register = lazy(carregarPagina(() => import('./pages/Register')));
const ForgotPassword = lazy(carregarPagina(() => import('./pages/ForgotPassword')));
const VerifyEmail = lazy(carregarPagina(() => import('./pages/VerifyEmail')));
const Mes = lazy(carregarPagina(() => import('./pages/Mes')));
const Lancamentos = lazy(carregarPagina(() => import('./pages/Lancamentos')));
const Calendario = lazy(carregarPagina(() => import('./pages/Calendario')));
const Casa = lazy(carregarPagina(() => import('./pages/Casa')));
const AceitarConvite = lazy(carregarPagina(() => import('./pages/AceitarConvite')));
const Assinaturas = lazy(carregarPagina(() => import('./pages/Assinaturas')));
const Relatorios = lazy(carregarPagina(() => import('./pages/Relatorios')));
const Configuracoes = lazy(carregarPagina(() => import('./pages/Configuracoes')));
const Investimentos = lazy(carregarPagina(() => import('./pages/Investimentos')));

// Um Suspense por rota, com `key`: o roteador navega em transição e, com um só, a tela antiga
// ficaria parada, sem nenhum sinal, enquanto a próxima é baixada.
const tela = (nome, pagina) => (
    <Suspense key={nome} fallback={<CarregandoPagina />}>{pagina}</Suspense>
);

const protegida = (nome, pagina) => <ProtectedRoute>{tela(nome, pagina)}</ProtectedRoute>;

function FinanceGate({ children }) {
    const { user } = useContext(AuthContext);
    const financeKey = user?._id || user?.email || 'anon';

    return (
        <FinanceProvider userKey={financeKey}>
            {children}
        </FinanceProvider>
    );
}

/** Quem já entrou vai ao Mês; os demais veem `children`. Espera a sessão ser lida, para nada piscar. */
function ForaDaSessao({ children }) {
    const { authenticated, loading } = useContext(AuthContext);
    if (loading) return <CarregandoPagina />;
    return authenticated ? <Navigate to="/mes" replace /> : children;
}

export default function App() {
    return (
        <BrowserRouter>
            <ThemeProvider>
                <EstiloGlobal />
                <AuthProvider>
                    <FinanceGate>
                    <EspacoProvider>
                    <EstiloDaCasa />
                    <AvisoProvider>
                        <ErrorBoundary>
                        <Routes>
                            <Route path="/" element={(
                                // O estilo fica fora do Suspense: a espera já é clara, mesmo com o app no escuro.
                                <ForaDaSessao><EstiloPublico />{tela('Inicio', <Inicio />)}</ForaDaSessao>
                            )} />
                            <Route path="/login" element={tela('Login', <Login />)} />
                            <Route path="/register" element={tela('Register', <Register />)} />
                            <Route path="/forgot-password" element={tela('ForgotPassword', <ForgotPassword />)} />
                            <Route path="/verify-email" element={tela('VerifyEmail', <VerifyEmail />)} />
                            {/* Rota legada de link por token aposentada — fluxo agora é por código em /forgot-password */}
                            <Route path="/reset-password" element={<Navigate to="/forgot-password" replace />} />

                            {/* Aberta por quem ainda não entrou: o link do convite. */}
                            <Route path="/convite" element={tela('AceitarConvite', <AceitarConvite />)} />

                            <Route path="/mes" element={protegida('Mes', <Mes />)} />
                            <Route path="/lancamentos" element={protegida('Lancamentos', <Lancamentos />)} />
                            <Route path="/calendario" element={protegida('Calendario', <Calendario />)} />
                            <Route path="/casa" element={protegida('Casa', <Casa />)} />
                            <Route path="/assinaturas" element={protegida('Assinaturas', <Assinaturas />)} />
                            <Route path="/investimentos" element={protegida('Investimentos', <Investimentos />)} />
                            <Route path="/relatorios" element={protegida('Relatorios', <Relatorios />)} />
                            <Route path="/configuracoes" element={protegida('Configuracoes', <Configuracoes />)} />
                            {/* Endereço antigo, guardado em favoritos e no app instalado */}
                            <Route path="/dashboard" element={<Navigate to="/mes" replace />} />

                            <Route path="*" element={<ForaDaSessao><Navigate to="/login" replace /></ForaDaSessao>} />
                        </Routes>
                        </ErrorBoundary>
                    </AvisoProvider>
                    </EspacoProvider>
                    </FinanceGate>
                </AuthProvider>
            </ThemeProvider>
        </BrowserRouter>
    );
}
