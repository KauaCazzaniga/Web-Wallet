// Constantes: assinaturas
// Responsabilidade: serviços conhecidos. A chave vira a categoria (`assinaturas.<chave>`) e `tipo` escolhe o
//   ícone, que é local: buscar o logo de cada serviço contaria a um terceiro o que a casa assina.
// Depende de: nada

export const ASSINATURAS_PREFIX = 'assinaturas.';

export const ASSINATURAS = [
  { key: 'spotify', label: 'Spotify', tipo: 'musica' },
  { key: 'netflix', label: 'Netflix', tipo: 'video' },
  { key: 'amazonprime', label: 'Amazon Prime', tipo: 'video' },
  { key: 'disneyplus', label: 'Disney+', tipo: 'video' },
  { key: 'max', label: 'Max', tipo: 'video' },
  { key: 'youtubepremium', label: 'YouTube Premium', tipo: 'video' },
  { key: 'applemusic', label: 'Apple Music', tipo: 'musica' },
  { key: 'chatgptplus', label: 'ChatGPT Plus', tipo: 'ia' },
  { key: 'googleone', label: 'Google One', tipo: 'nuvem' },
  { key: 'adobe', label: 'Adobe', tipo: 'criacao' },
];

export const CATEGORIA_OUTRA_ASSINATURA = `${ASSINATURAS_PREFIX}outros`;
