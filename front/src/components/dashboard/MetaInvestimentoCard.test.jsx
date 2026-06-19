// Testa MetaInvestimentoCard: semântica de cores invertida (RM-4) — vermelho/déficit,
// verde/meta batida, neutro+CTA quando renda não configurada. Asserções por texto/role.

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MetaInvestimentoCard from './MetaInvestimentoCard';

describe('MetaInvestimentoCard — meta de investimento mensal', () => {
  it('mostra vermelho e "faltam R$ X" quando aportado abaixo da sugestão', () => {
    // aportou 300 de uma sugestão de 1000 → faltam 700
    render(<MetaInvestimentoCard aportadoNoMes={300} sugestaoMensal={1000} />);
    expect(screen.getByText(/faltam/i)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s?700,00/)).toBeInTheDocument();
    // estado de déficit sinalizado (semântica invertida)
    expect(document.querySelector('[data-state="vermelho"]')).toBeInTheDocument();
  });

  it('mostra verde quando aportado atinge ou passa a sugestão', () => {
    render(<MetaInvestimentoCard aportadoNoMes={1200} sugestaoMensal={1000} />);
    expect(screen.getByText(/meta de investimento batida/i)).toBeInTheDocument();
    expect(screen.queryByText(/faltam/i)).not.toBeInTheDocument();
    expect(document.querySelector('[data-state="verde"]')).toBeInTheDocument();
  });

  it('mostra estado neutro com CTA quando a renda não está configurada', async () => {
    const onConfigurarRenda = vi.fn();
    const user = userEvent.setup();
    render(<MetaInvestimentoCard aportadoNoMes={0} sugestaoMensal={0} onConfigurarRenda={onConfigurarRenda} />);

    // sem cor de déficit — não há meta a cobrar
    expect(screen.queryByText(/faltam/i)).not.toBeInTheDocument();
    expect(document.querySelector('[data-state="neutro"]')).toBeInTheDocument();

    const cta = screen.getByRole('button', { name: /informe sua renda/i });
    expect(cta).toBeInTheDocument();
    await user.click(cta);
    expect(onConfigurarRenda).toHaveBeenCalledOnce();
  });
});
