// Único lugar do front que lê variável de ambiente e conhece o endereço padrão da API.
export const API_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:4000'
