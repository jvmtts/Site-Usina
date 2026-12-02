export type Embalagem = {
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  reference?: string;
};

export interface Produto {
  id: number | string;
  aliases?: string[];
  sku?: string;
  availableQuantity?: number;
  opcoesEstoque?: { id: string; label: string; price: number | null; availableQuantity?: number; sku?: string; color?: string; size?: string; images?: string[]; embalagem?: Embalagem }[];
  embalagem?: Embalagem;
  nome: string;
  categoria: string | string[];
  preco: string | number | null;
  descricao?: string;
  fichaTecnica?: Record<string, string>;
  imagens: string[];
  variacoes?: Record<string, string[]>;
  tamanhosPorCor?: Record<string, string[]>;
  lentesPorCor?: Record<string, string[]>;
  imagensPorCor?: Record<string, string[]>;
  linkwhatsapp?: string;
  linkWhatsapp?: string;
  linkMercadoLivre?: string;
  disponivel: boolean;
}

export { produtos } from './produtos-base.mjs'
