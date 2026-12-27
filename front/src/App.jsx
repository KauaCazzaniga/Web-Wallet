import React, { lazy, Suspense, useContext } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

import { AuthProvider } from './contexts/AuthContext';
import { AuthContext } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { EspacoProvider } from './contexts/EspacoContext';
import { AvisoProvider } from './contexts/AvisoContext';
import EstiloGlobal from './styles/EstiloGlobal';
import { ProtectedRoute } from './components/ProtectedRoute';
import { FinanceProvider } from './context/FinanceContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import CarregandoPagina from './components/CarregandoPagina';
import { carregarPagina } from './utils/carregarPagina';

// Cada página é um pedaço próprio, baixado ao entrar na rota.
const Index = lazy(carregarPagina(() => import('./pages/Index')));
const Login = lazy(carregarPagina(() => import('./pages/Login')));
const Register = lazy(carregarPagina(() => import('./pages/Register')));
const ForgotPassword = lazy(carregarPagina(() => import('./pages/ForgotPassword')));
const VerifyEmail = lazy(carregarPagina(() => import('./pages/VerifyEmail')));
const Dashboard = lazy(carregarPagina(() => import('./pages/Dashboard')));
const Relatorios = lazy(carregarPagina(() => import('./pages/Relatorios')));
const Configuracoes = lazy(carregarPagina(() => import('./pages/Configuracoes')));
const Investimentos = lazy(carregarPagina(() => import('./pages/Investimentos')));

// Um Suspense por rota, com `key`: o roteador navega em transição e, com um só, a tela antiga
// ficaria parada, sem nenhum sinal, enquanto a próxima é baixada.
const tela = (nome, pagina) => (
    <Suspense key={nome} fallback={<CarregandoPagina />}>{pagina}</Suspense>
);

function FinanceGate({ children }) {
    const { user } = useContext(AuthContext);
    const financeKey = user?._id || user?.email || 'anon';

    return (
        <FinanceProvider userKey={financeKey}>
            {children}
        </FinanceProvider>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <ThemeProvider>
                <EstiloGlobal />
                <AuthProvider>
                    <FinanceGate>
                    <EspacoProvider>
                    <AvisoProvider>
                        <ErrorBoundary>
                        <Routes>
                            <Route path="/" element={tela('Index', <Index />)} />
                            <Route path="/login" element={tela('Login', <Login />)} />
                            <Route path="/register" element={tela('Register', <Register />)} />
                            <Route path="/forgot-password" element={tela('ForgotPassword', <ForgotPassword />)} />
                            <Route path="/verify-email" element={tela('VerifyEmail', <VerifyEmail />)} />
                            {/* Rota legada de link por token aposentada — fluxo agora é por código em /forgot-password */}
                            <Route path="/reset-password" element={<Navigate to="/forgot-password" replace />} />

                            <Route
                                path="/dashboard"
                                element={
                                    <ProtectedRoute>
                                        {tela('Dashboard', <Dashboard />)}
                                    </ProtectedRoute>
                                }
                            />

                            <Route
                                path="/investimentos"
                                element={
                                    <ProtectedRoute>
                                        {tela('Investimentos', <Investimentos />)}
                                    </ProtectedRoute>
                                }
                            />

                            <Route
                                path="/relatorios"
                                element={
                                    <ProtectedRoute>
                                        {tela('Relatorios', <Relatorios />)}
                                    </ProtectedRoute>
                                }
                            />

                            <Route
                                path="/configuracoes"
                                element={
                                    <ProtectedRoute>
                                        {tela('Configuracoes', <Configuracoes />)}
                                    </ProtectedRoute>
                                }
                            />

                            <Route path="*" element={<Navigate to="/" replace />} />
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
