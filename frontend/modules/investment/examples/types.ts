import type { Figure } from '@/shared/components/ui/FiguresBand';
import type { DataStatus } from '@/shared/components/ui/StatusSeal';
import type { EntityTypeId } from '@/shared/config/navigation';

/** Referência a outra entidade de exemplo, para o caminho na cadeia. */
export interface ExampleEntityRef {
  type: EntityTypeId;
  id: string;
}

/** Entidade fictícia do rascunho. Todo dado aqui é exemplo e aparece com o selo "exemplo". */
export interface ExampleEntity {
  type: EntityTypeId;
  id: string;
  name: string;
  /** Classe: o fundo dono dela. */
  parentId?: string;
  /** Acima desta entidade na cadeia Gestora › Fundo › Ativo › Lastro. */
  chain: ExampleEntityRef[];
  category: string;
  desk?: string;
  status: DataStatus;
  figures: Figure[];
  holders: string[];
  upcomingEvents: string[];
  pending: string[];
  lastOperations: string[];
}

export interface ExampleFundRow {
  id: string;
  name: string;
  category: string;
  netAssets: number;
  quotaReturnMonth: number;
  status: DataStatus;
}

export interface ExampleAssetRow {
  id: string;
  name: string;
  category: string;
  desk: string;
  issuer: string;
  value: number;
  status: DataStatus;
}
