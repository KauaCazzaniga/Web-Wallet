/* eslint-disable react-refresh/only-export-components */
// Componente: IconeCategoria
// Responsabilidade: ícone de uma categoria no traço do sistema. Categoria criada pela pessoa usa o
//   emoji que ela escolheu.
// Depende de: lucide-react, FinanceContext (visibleCatIcons), utils/mes (grupos)

import React from 'react';
import {
  ArrowLeftRight, Banknote, Building2, Car, CreditCard, Droplet, Flame, GraduationCap, HeartPulse, House, KeyRound,
  Layers, Lightbulb, Package, PawPrint, Receipt, ReceiptText, Repeat, Shield, ShieldCheck, Shirt, ShoppingBag,
  Smartphone, Stethoscope, Ticket, TrendingUp, Utensils, Wifi, Wrench,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { GRUPO_FIXAS, GRUPO_OUTRAS } from '../../utils/mes';

export const ICONES = {
  'Alimentação': Utensils, 'Transporte': Car, 'Lazer': Ticket, 'Saúde': HeartPulse, 'Compras': ShoppingBag,
  'Vestuário': Shirt, 'Casa': House, 'Educação': GraduationCap, 'Pet': PawPrint, 'Serviços': Wrench,
  'Seguros': Shield, 'Impostos e Taxas': Receipt, 'Salário': Banknote, 'Receita': Banknote,
  'Investimentos': TrendingUp, 'Outros': Package, 'Assinaturas Online': Repeat, 'Transferência': ArrowLeftRight,
  'gastos_fixos.aluguel': KeyRound, 'gastos_fixos.energia': Lightbulb, 'gastos_fixos.agua': Droplet,
  'gastos_fixos.internet': Wifi, 'gastos_fixos.celular': Smartphone, 'gastos_fixos.gas': Flame,
  'gastos_fixos.cartaoCredito': CreditCard, 'gastos_fixos.planoSaude': Stethoscope,
  'gastos_fixos.seguroCarro': ShieldCheck, 'gastos_fixos.condominio': Building2,
  [GRUPO_FIXAS]: ReceiptText, [GRUPO_OUTRAS]: Layers,
};

export default function IconeCategoria({ categoria, tamanho = 20 }) {
  const { visibleCatIcons } = useFinance();
  const Icone = ICONES[categoria] || (String(categoria).startsWith('assinaturas.') ? Repeat : null);
  if (Icone) return <Icone size={tamanho} strokeWidth={1.7} aria-hidden="true" />;
  const emoji = visibleCatIcons?.[categoria];
  return emoji
    ? <span aria-hidden="true" style={{ fontSize: tamanho - 3, lineHeight: 1 }}>{emoji}</span>
    : <Package size={tamanho} strokeWidth={1.7} aria-hidden="true" />;
}
