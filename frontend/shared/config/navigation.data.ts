// ARQUIVO GERADO por scripts/generate-navigation.mjs a partir de docs/plano/navegacao.json.
// Não edite à mão: altere o JSON e rode `npm run nav:generate`.
import type { NavigationData } from './navigation.types';

export const NAVIGATION_DATA: NavigationData = {
  version: '2026-11-17',
  tabs: [
    {
      id: 'panorama',
      label: 'Panorama',
      question: 'Como está agora?',
    },
    {
      id: 'carteira',
      label: 'Carteira',
      question: 'O que tem dentro?',
    },
    {
      id: 'analise',
      label: 'Análise',
      question: 'O que pensamos?',
    },
    {
      id: 'resultados',
      label: 'Resultados',
      question: 'Quanto rendeu?',
    },
    {
      id: 'risco',
      label: 'Risco',
      question: 'O que pode dar errado?',
    },
    {
      id: 'governanca',
      label: 'Governança',
      question: 'O que foi decidido?',
    },
    {
      id: 'cadastro',
      label: 'Cadastro',
      question: 'Quem é?',
    },
  ],
  desks: [
    {
      id: 'credito',
      label: 'Crédito Privado',
    },
    {
      id: 'real-estate',
      label: 'Real Estate',
    },
    {
      id: 'renda-fixa',
      label: 'Renda Fixa e Caixa',
    },
    {
      id: 'renda-variavel',
      label: 'Renda Variável e Fundos',
    },
    {
      id: 'derivativos',
      label: 'Derivativos',
    },
  ],
  sections: [
    {
      id: 'dashboard',
      label: 'Dashboard Geral',
      icon: 'LayoutDashboard',
      description: 'Os números da gestora, o mercado e as operações do dia.',
      domain: null,
      entryRoute: '/inicio',
      hasDeskSelector: false,
      hasReferenceDate: false,
      groups: [
        {
          label: null,
          pages: [
            {
              id: 'visao-gestora',
              label: 'Asset',
              route: '/inicio',
              question: 'Como está a casa hoje, e o que mudou desde ontem?',
              content:
                'AUM total e por gestora, mesa e tipo de fundo; receita de gestão; captação líquida; maiores variações do dia; contadores de pendência',
              actions: ['Trocar gestora e data', 'Exportar'],
            },
            {
              id: 'mercado',
              label: 'Mercado',
              route: '/inicio/mercado',
              question: 'O que o mercado fez e espera?',
              content: 'Curvas DI, pré e IPCA; CDI, Selic, IPCA, câmbio; Focus; calendário macro',
              actions: ['Comparar duas datas'],
            },
            {
              id: 'dia-operacao',
              label: 'Operações',
              route: '/inicio/dia',
              question: 'O dia fechou?',
              content:
                'Arquivos recebidos contra esperados; cota oficial contra gerencial; quebras abertas; eventos, liquidações e resgates do dia',
              actions: ['Abrir a pendência', 'Cobrar arquivo atrasado'],
            },
          ],
        },
      ],
    },
    {
      id: 'atividades',
      label: 'Atividades',
      icon: 'CheckSquare',
      description: 'O trabalho de cada um, as filas e o que espera aprovação.',
      domain: 'task',
      entryRoute: '/atividades',
      hasDeskSelector: false,
      hasReferenceDate: false,
      groups: [
        {
          label: null,
          pages: [
            {
              id: 'minhas-tarefas',
              label: 'Minhas Tarefas',
              route: '/atividades',
              question: 'O que é meu, e até quando?',
              content:
                'Tarefas, etapas da esteira, aprovações e pendências atribuídas à pessoa; lista ou quadro',
              actions: ['Concluir', 'Delegar', 'Devolver à fila'],
            },
            {
              id: 'filas',
              label: 'Filas por Área',
              route: '/atividades/filas',
              question: 'O que está esperando alguém pegar?',
              content: 'Uma coluna por área; espera máxima; SLA',
              actions: ['Puxar', 'Redistribuir'],
            },
            {
              id: 'pendencias',
              label: 'Pendências de Dados',
              route: '/atividades/pendencias',
              question: 'O que não fechou no dado?',
              content:
                'Exceções de ingestão, quebras, cadastros sem par, conflitos de fonte, preços faltando',
              actions: ['Resolver', 'Reprocessar'],
            },
            {
              id: 'aprovacoes',
              label: 'Aprovações',
              route: '/atividades/aprovacoes',
              question: 'O que espera o meu segundo olho?',
              content:
                'Evento manual, preço manual, estorno, metodologia, operação na alçada; antes e depois',
              actions: ['Aprovar', 'Devolver com motivo'],
            },
            {
              id: 'agenda',
              label: 'Agenda',
              route: '/atividades/agenda',
              question: 'O que vence ou acontece nos próximos dias?',
              content:
                'Obrigações regulatórias, assembleias, contratos a vencer, eventos de ativos, liquidações',
              actions: ['Nova obrigação', 'Anexar evidência'],
            },
            {
              id: 'solicitacoes',
              label: 'Solicitações',
              route: '/atividades/solicitacoes',
              question: 'O que outras áreas e pessoas de fora pediram?',
              content: 'Pedidos internos e externos com triagem, responsável e prazo',
              actions: ['Nova solicitação', 'Converter em tarefa'],
            },
          ],
        },
      ],
    },
    {
      id: 'cadastro',
      label: 'Cadastro',
      icon: 'Contact',
      description: 'O dado mestre: instrumentos, emissores, pessoas, fundos e réguas.',
      domain: 'registration',
      entryRoute: '/cadastro/instrumentos',
      hasDeskSelector: false,
      hasReferenceDate: false,
      groups: [
        {
          label: null,
          pages: [
            {
              id: 'instrumentos',
              label: 'Instrumentos',
              route: '/cadastro/instrumentos',
              question: 'O que é cada papel?',
              content:
                'Instrumentos por molde e categoria, identificadores, emissor, mesa, qualidade do cadastro',
              actions: ['Novo instrumento', 'Unir', 'Separar'],
            },
            {
              id: 'emissores',
              label: 'Emissores e Grupos',
              route: '/cadastro/emissores',
              question: 'Quem deve o quê, e a que grupo pertence?',
              content: 'Emissores, grupos econômicos, setor, rating público',
              actions: ['Novo emissor', 'Mover para grupo'],
            },
            {
              id: 'pessoas',
              label: 'Pessoas',
              route: '/cadastro/pessoas',
              question: 'Quem é esta pessoa para a gestora?',
              content:
                'PF e PJ com papéis (cotista, devedor, contraparte, prestador, contato), documentos, KYC',
              actions: ['Nova pessoa', 'Atribuir papel'],
            },
            {
              id: 'fundos-classes',
              label: 'Fundos e Classes',
              route: '/cadastro/fundos',
              question: 'Como cada fundo está estruturado?',
              content: 'Fundo, classes e subclasses da 175; prestadores; taxas; prazos; gestora',
              actions: ['Novo fundo', 'Nova classe'],
            },
          ],
        },
      ],
    },
    {
      id: 'oportunidades',
      label: 'Oportunidades',
      icon: 'Target',
      description: 'O que ainda não é carteira, e o que a gestora mostra para fora.',
      domain: 'opportunity',
      entryRoute: '/oportunidades/investment-solutions',
      hasDeskSelector: false,
      hasReferenceDate: false,
      groups: [
        {
          label: null,
          pages: [
            {
              id: 'investment-solutions',
              label: 'Investment Solutions',
              route: '/oportunidades/investment-solutions',
              question: 'Que fundos novos estamos desenhando?',
              content:
                'Funil de fundos (originação, viabilidade, até a proposta aprovada), estruturação e leitura do funil',
              actions: ['Nova oportunidade de fundo', 'Levar à estruturação'],
            },
            {
              id: 'discricionarios',
              label: 'Fundos Discricionários',
              route: '/oportunidades/discricionarios',
              question: 'Que fundos novos estamos desenhando?',
              content:
                'O mesmo processo de Investment Solutions, tocado por outra área: funil de fundos e estruturação',
              actions: ['Nova oportunidade de fundo', 'Levar à estruturação'],
            },
            {
              id: 'novos-ativos',
              label: 'Novos Ativos',
              route: '/oportunidades/novos-ativos',
              question: 'O que estamos analisando para comprar?',
              content:
                'Esteiras de análise por tipo de ativo (crédito estruturado, cotas de fundos), com checklist e critérios, até a recomendação; depois, Cadastro e esteira de Trading',
              actions: ['Novo ativo em análise', 'Levar à esteira'],
            },
            {
              id: 'investidores',
              label: 'Relações com Investidores',
              route: '/oportunidades/investidores',
              question: 'Em que etapa está cada investidor?',
              content:
                'Funil de investidores (escritórios de investimento e pessoas físicas); depois, relatórios mensais, cartas, informes de rendimento, portal do cotista',
              actions: ['Nova oportunidade', 'Mover etapa'],
            },
          ],
        },
      ],
    },
    {
      id: 'operacao',
      label: 'Operação',
      icon: 'Cog',
      description: 'Fundos, ativos e o trabalho das mesas.',
      domain: 'investment',
      entryRoute: '/operacao/fundos',
      hasDeskSelector: true,
      hasReferenceDate: true,
      groups: [
        {
          label: 'Carteiras',
          pages: [
            {
              id: 'fundos',
              label: 'Fundos',
              route: '/operacao/fundos',
              question: 'Como está cada fundo hoje (PL, cota, retorno, estado do dia)?',
              actions: [],
              entity: 'fundo',
            },
            {
              id: 'gestoras',
              label: 'Gestoras',
              route: '/operacao/gestoras',
              question: 'Quanto cada gestora da casa administra?',
              actions: [],
              entity: 'gestora',
              parent: 'fundos',
            },
            {
              id: 'ativos',
              label: 'Ativos',
              route: '/operacao/ativos',
              question: 'O que os fundos têm, por mesa, categoria e emissor?',
              actions: [],
              entity: 'ativo',
            },
            {
              id: 'emissores-carteira',
              label: 'Emissores',
              route: '/operacao/emissores',
              question: 'Quanto devemos a cada emissor e grupo, somando todos os fundos?',
              actions: [],
              entity: 'emissor',
              parent: 'ativos',
            },
            {
              id: 'lastros',
              label: 'Lastros',
              route: '/operacao/lastros',
              question: 'O que está por trás dos ativos (CCI, CCB, imóvel, unidade)?',
              actions: [],
              entity: 'lastro',
              parent: 'ativos',
            },
            {
              id: 'portfolios',
              label: 'Portfólios',
              route: '/operacao/portfolios',
              question: 'Como vão as teses e os books?',
              actions: [],
              entity: 'portfolio',
            },
            {
              id: 'cotistas',
              label: 'Cotistas',
              route: '/operacao/cotistas',
              question: 'Quem investe em quê, e quanto?',
              actions: [],
              entity: 'cotista',
            },
          ],
        },
        {
          label: 'Mesas',
          pages: [
            {
              id: 'mesas',
              label: 'Visão das Mesas',
              route: '/operacao/mesas',
              question: 'Como está cada mesa?',
              content:
                'As cinco mesas lado a lado; com uma mesa escolhida no seletor, abre direto a página dela',
              actions: [],
            },
            {
              id: 'mesa-credito',
              label: 'Crédito Privado',
              route: '/operacao/mesas/credito',
              question: 'Como está a carteira de crédito?',
              actions: [],
              desk: 'credito',
              parent: 'mesas',
              tools: [
                {
                  label: 'Rating e PDD',
                  route: '/operacao/mesas/credito/rating',
                },
                {
                  label: 'Cobrança e Execução',
                  route: '/operacao/mesas/credito/cobranca',
                },
                {
                  label: 'Base da Servicer',
                  route: '/operacao/mesas/credito/servicer',
                },
                {
                  label: 'Colaterais',
                  route: '/operacao/mesas/credito/colaterais',
                },
              ],
            },
            {
              id: 'mesa-real-estate',
              label: 'Real Estate',
              route: '/operacao/mesas/real-estate',
              question: 'Como estão os imóveis e as incorporações?',
              actions: [],
              desk: 'real-estate',
              parent: 'mesas',
              tools: [
                {
                  label: 'Empreendimentos',
                  route: '/operacao/mesas/real-estate/empreendimentos',
                },
                {
                  label: 'Books',
                  route: '/operacao/mesas/real-estate/books',
                },
                {
                  label: 'Estoque e Comercial',
                  route: '/operacao/mesas/real-estate/estoque',
                },
                {
                  label: 'Organograma',
                  route: '/operacao/mesas/real-estate/organograma',
                },
              ],
            },
            {
              id: 'mesa-renda-fixa',
              label: 'Renda Fixa e Caixa',
              route: '/operacao/mesas/renda-fixa',
              question: 'Como estão os títulos e o caixa?',
              actions: [],
              desk: 'renda-fixa',
              parent: 'mesas',
              tools: [
                {
                  label: 'Curvas e Marcação',
                  route: '/operacao/mesas/renda-fixa/curvas',
                },
                {
                  label: 'Caixa e Compromissadas',
                  route: '/operacao/mesas/renda-fixa/caixa',
                },
                {
                  label: 'Vencimentos e Fluxos',
                  route: '/operacao/mesas/renda-fixa/vencimentos',
                },
              ],
            },
            {
              id: 'mesa-renda-variavel',
              label: 'Renda Variável e Fundos',
              route: '/operacao/mesas/renda-variavel',
              question: 'Como estão ações, FIIs e fundos investidos?',
              actions: [],
              desk: 'renda-variavel',
              parent: 'mesas',
              tools: [
                {
                  label: 'Fundos Investidos',
                  route: '/operacao/mesas/renda-variavel/fundos-investidos',
                },
                {
                  label: 'Liquidez de Bolsa',
                  route: '/operacao/mesas/renda-variavel/liquidez',
                },
                {
                  label: 'Proventos',
                  route: '/operacao/mesas/renda-variavel/proventos',
                },
              ],
            },
            {
              id: 'mesa-derivativos',
              label: 'Derivativos',
              route: '/operacao/mesas/derivativos',
              question: 'Qual a exposição em derivativos?',
              actions: [],
              desk: 'derivativos',
              parent: 'mesas',
              tools: [
                {
                  label: 'Gregas e Sensibilidades',
                  route: '/operacao/mesas/derivativos/gregas',
                },
                {
                  label: 'Margem e Ajustes',
                  route: '/operacao/mesas/derivativos/margem',
                },
                {
                  label: 'Vencimentos e Rolagem',
                  route: '/operacao/mesas/derivativos/rolagem',
                },
              ],
            },
          ],
        },
        {
          label: 'Trading',
          pages: [
            {
              id: 'esteira',
              label: 'Esteira',
              route: '/operacao/trading/esteira',
              question: 'Onde está cada operação?',
              content:
                'Operações por etapa (análise, pré-operação, aprovação, ordem, execução, liquidação, reconciliação), com quem está e há quanto tempo',
              actions: ['Nova operação', 'Registrar etapa'],
              detailRoute: '/operacao/trading/operacoes/:id',
            },
            {
              id: 'ideias',
              label: 'Ideias',
              route: '/operacao/trading/ideias',
              question: 'O que a mesa quer fazer?',
              content: 'Teses ainda sem operação, com instrumento, fundo-alvo e dono',
              actions: ['Nova ideia', 'Abrir operação'],
              parent: 'esteira',
            },
            {
              id: 'simulador',
              label: 'Simulador',
              route: '/operacao/trading/simulador',
              question: 'Se eu fizer isto, o fundo continua dentro das regras?',
              content: 'Carteira projetada; enquadramento, risco e liquidez antes e depois',
              actions: ['Simular', 'Salvar cenário', 'Levar à esteira'],
              parent: 'esteira',
            },
            {
              id: 'boletas',
              label: 'Boletas e Rateio',
              route: '/operacao/trading/boletas',
              question: 'O que foi executado hoje, e para qual fundo?',
              content: 'Ordens-mãe, execuções, rateio entre fundos, confirmação de liquidação',
              actions: ['Nova boleta', 'Ratear', 'Importar nota de corretagem'],
            },
            {
              id: 'comite',
              label: 'Comitê',
              route: '/operacao/trading/comite',
              question: 'O que o comitê decidiu?',
              content: 'Reuniões, pautas e atas com o impacto congelado',
              actions: ['Nova reunião', 'Registrar decisão', 'Gerar PDF'],
              detailRoute: '/operacao/trading/comite/:id',
            },
          ],
        },
        {
          label: 'Controle',
          pages: [
            {
              id: 'risco',
              label: 'Risco',
              route: '/operacao/controle/risco',
              question: 'Quanto podemos perder, e onde?',
              content: 'VaR e stress por fundo e mesa; maiores contribuições; cenários',
              actions: [],
            },
            {
              id: 'enquadramento',
              label: 'Enquadramento',
              route: '/operacao/controle/enquadramento',
              question: 'Alguém está fora das regras?',
              content:
                'Violações ativas e alertas por fundo, regra e severidade; regras CVM, ANBIMA, regulamento e internas',
              actions: [],
            },
            {
              id: 'liquidez',
              label: 'Liquidez',
              route: '/operacao/controle/liquidez',
              question: 'Pagamos os resgates?',
              content: 'Escada de liquidez contra passivo programado por fundo; fundos sob pressão',
              actions: [],
            },
            {
              id: 'performance',
              label: 'Performance',
              route: '/operacao/controle/performance',
              question: 'Quem rendeu quanto contra o benchmark?',
              content: 'Ranking de fundos por janela; atribuição por mesa e por classe de ativo',
              actions: [],
            },
          ],
        },
        {
          label: 'Backoffice',
          pages: [
            {
              id: 'fechamento',
              label: 'Fechamento do Dia',
              route: '/operacao/backoffice/fechamento',
              question: 'O dia de cada fundo fechou?',
              content:
                'Checklist por fundo: arquivos, preços, eventos, reconciliação, cota; quem fechou e quando',
              actions: ['Fechar o dia', 'Reabrir com motivo'],
            },
            {
              id: 'ingestao',
              label: 'Ingestão',
              route: '/operacao/backoffice/ingestao',
              question: 'O que entrou, e o que falhou?',
              content:
                'Arquivos recebidos por fonte, execuções do parser, linhas aceitas e rejeitadas',
              actions: ['Enviar arquivo', 'Reprocessar'],
              bandLabel: 'Ingestão e Reconciliação',
            },
            {
              id: 'reconciliacao',
              label: 'Reconciliação',
              route: '/operacao/backoffice/reconciliacao',
              question: 'O nosso livro bate com o do administrador?',
              content: 'Quebras IBOR × ABOR por fundo, linha e valor; idade da quebra; causa',
              actions: ['Resolver', 'Justificar', 'Abrir chamado'],
              parent: 'ingestao',
            },
            {
              id: 'lancamentos',
              label: 'Livro de Transações',
              route: '/operacao/backoffice/lancamentos',
              question: 'O que movimentou cada fundo?',
              content:
                'Lançamentos de todos os fundos com filtro por tipo, fundo, ativo e data; estornos ligados ao original',
              actions: ['Lançar', 'Estornar'],
            },
            {
              id: 'eventos',
              label: 'Eventos',
              route: '/operacao/backoffice/eventos',
              question: 'Que eventos vêm aí, e quais faltam confirmar?',
              content:
                'Calendário de juros, amortizações, proventos, grupamentos e chamadas de capital, por fonte e estado',
              actions: ['Lançar evento', 'Aprovar'],
              bandLabel: 'Eventos e Preços',
            },
            {
              id: 'precos',
              label: 'Preços',
              route: '/operacao/backoffice/precos',
              question: 'Todo ativo tem preço hoje, e de qual fonte?',
              content: 'Preços por hierarquia, faltantes, variações fora do padrão, preço manual',
              actions: ['Informar preço', 'Trocar fonte'],
              parent: 'eventos',
            },
            {
              id: 'passivo',
              label: 'Passivo',
              route: '/operacao/backoffice/passivo',
              question: 'Quem aplicou e resgatou, e o que está para sair?',
              content:
                'Aplicações, resgates, cotização e liquidação por fundo; fila de resgates programados',
              actions: ['Lançar movimentação', 'Importar do escriturador'],
            },
          ],
        },
      ],
    },
    {
      id: 'gestao',
      label: 'Gestão',
      icon: 'Users2',
      description: 'Usuários, metodologias e a regulação da plataforma.',
      domain: 'management',
      entryRoute: '/gestao/usuarios',
      hasDeskSelector: false,
      hasReferenceDate: false,
      groups: [
        {
          label: null,
          pages: [
            {
              id: 'usuarios',
              label: 'Usuários e Acessos',
              route: '/gestao/usuarios',
              question: 'Quem pode fazer o quê, e sobre o quê?',
              content:
                'Usuários; papéis; matriz papel × capacidade; exceções por pessoa; escopo (fundos e mesas); áreas das filas',
              actions: ['Convidar', 'Mudar papel', 'Definir escopo'],
            },
            {
              id: 'metodologias',
              label: 'Metodologias',
              route: '/gestao/metodologias',
              question: 'Com que regra cada número é calculado?',
              content:
                'Versões de rating, PDD, stress, hierarquia de preços, alçadas e tolerâncias; quem aprovou; o que mudou',
              actions: ['Nova versão', 'Comparar versões'],
            },
            {
              id: 'metricas',
              label: 'Catálogo de Métricas',
              route: '/gestao/metricas',
              question: 'O que significa este número?',
              content: 'Cada métrica com nome, fórmula, unidade, fonte, dono e as telas que a usam',
              actions: ['Propor métrica'],
            },
            {
              id: 'relatorios',
              label: 'Relatórios',
              route: '/gestao/relatorios',
              question: 'Que relatórios existem, e quando saem?',
              content:
                'Modelos de PDF e planilha (relatório mensal, risco, cotistas, ata, lâmina); agendamentos; histórico de envios',
              actions: ['Gerar', 'Agendar'],
            },
            {
              id: 'auditoria',
              label: 'Auditoria',
              route: '/gestao/auditoria',
              question: 'Quem fez o quê, e quando?',
              content: 'Trilha de ações e acessos, filtrável por pessoa, entidade e período',
              actions: ['Exportar'],
            },
            {
              id: 'configuracoes',
              label: 'Configurações',
              route: '/gestao/configuracoes',
              question: 'Como a plataforma está regulada?',
              content: 'Calendários, SLAs das filas e das fontes, notificações, integrações',
              actions: ['Editar'],
            },
            {
              id: 'pessoas-org',
              label: 'Organização',
              route: '/gestao/organizacao',
              question: 'Como a casa está organizada?',
              content:
                'Organograma do grupo: gestoras, áreas, mesas, cargos e pessoas; o que é de cada mesa (fundos, classes de ativo, posições)',
              actions: ['Editar estrutura', 'Atribuir à mesa'],
            },
          ],
        },
      ],
    },
  ],
  entities: [
    {
      id: 'gestora',
      label: 'Gestora',
      route: '/operacao/gestoras/:id/:aba',
      tabs: ['panorama', 'carteira', 'analise', 'resultados', 'risco', 'governanca', 'cadastro'],
      subTabs: {},
    },
    {
      id: 'fundo',
      label: 'Fundo',
      route: '/operacao/fundos/:id/:aba',
      shortRoute: '/f/:id',
      tabs: ['panorama', 'carteira', 'analise', 'resultados', 'risco', 'governanca', 'cadastro'],
      subTabs: {
        carteira: ['Posição do dia', 'Extrato', 'Passivo'],
        analise: ['Composição', 'Look-through'],
        resultados: ['Performance', 'Contábil', 'Gerencial'],
        risco: ['Indicadores', 'Liquidez', 'Enquadramento', 'Subordinação e covenants (FIDC)'],
      },
    },
    {
      id: 'classe',
      label: 'Classe',
      route: '/operacao/fundos/:id/classes/:classe/:aba',
      tabs: ['panorama', 'carteira', 'analise', 'resultados', 'risco', 'governanca', 'cadastro'],
      subTabs: {},
    },
    {
      id: 'ativo',
      label: 'Ativo',
      route: '/operacao/ativos/:id/:aba',
      shortRoute: '/a/:id',
      tabs: ['panorama', 'carteira', 'analise', 'resultados', 'risco', 'governanca', 'cadastro'],
      subTabs: {
        carteira: ['Detido por', 'Lastros', 'Negociações'],
      },
    },
    {
      id: 'lastro',
      label: 'Lastro',
      route: '/operacao/lastros/:id/:aba',
      shortRoute: '/l/:id',
      tabs: ['panorama', 'carteira', 'analise', 'resultados', 'risco', 'governanca', 'cadastro'],
      subTabs: {
        risco: ['Inadimplência e PDD', 'Simulador de PDD', 'Execução 9.514 (CCI)'],
        carteira: ['Unidades', 'Extrato do colateral', 'Quem carrega'],
      },
    },
    {
      id: 'emissor',
      label: 'Emissor',
      route: '/operacao/emissores/:id/:aba',
      tabs: ['panorama', 'carteira', 'analise', 'risco', 'governanca', 'cadastro'],
      subTabs: {},
    },
    {
      id: 'portfolio',
      label: 'Portfólio',
      route: '/operacao/portfolios/:id/:aba',
      tabs: ['panorama', 'carteira', 'resultados', 'risco', 'governanca'],
      subTabs: {},
    },
    {
      id: 'cotista',
      label: 'Cotista',
      route: '/operacao/cotistas/:id/:aba',
      tabs: ['panorama', 'carteira', 'resultados', 'governanca', 'cadastro'],
      subTabs: {},
    },
  ],
  devPanel: {
    label: 'Painel de Desenvolvimento',
    entryRoute: '/desenvolvimento/classificacoes',
    pages: [
      {
        id: 'classificacoes',
        label: 'Classificações',
        route: '/desenvolvimento/classificacoes',
        question: 'Em que classe de ativo cada coisa entra?',
        content:
          'Classes de ativo e subclasses (versionadas); estratégia, listagem, indexador, setor, região; padrão por categoria e exceções por ativo; mandato do fundo ao lado da classificação ANBIMA e CVM',
        actions: ['Nova versão', 'Classificar ativo'],
      },
      {
        id: 'mercado-referencias',
        label: 'Índices, Curvas e Calendários',
        route: '/desenvolvimento/mercado',
        question: 'Com que réguas o sistema calcula?',
        content: 'Índices, curvas, feriados por praça, convenções de contagem',
        actions: ['Nova série', 'Corrigir ponto', 'Lançar feriado'],
      },
      {
        id: 'fontes',
        label: 'Fontes e Correspondências',
        route: '/desenvolvimento/fontes',
        question: 'De onde vem cada dado, e como cada fonte chama cada coisa?',
        content:
          'Contrato de cada fonte, com a saúde ao vivo; tabela de correspondência de códigos; linhas de carteira sem par',
        actions: ['Nova correspondência', 'Ligar linha sem par'],
      },
    ],
  },
  flows: [
    {
      id: 'nova-operacao',
      label: 'Nova Operação',
      steps: ['Instrumento', 'Fundo e classe', 'Lado e tamanho', 'Tese', 'Pré-operação'],
    },
    {
      id: 'nova-boleta',
      label: 'Boleta e Rateio',
      steps: ['Ordem-mãe', 'Execuções', 'Regra de rateio', 'Conferência por fundo'],
    },
    {
      id: 'lancar-evento',
      label: 'Lançar Evento',
      steps: ['Tipo', 'Data e valor', 'Fonte e evidência', 'Impacto na cota'],
    },
    {
      id: 'movimentacao-passivo',
      label: 'Aplicação ou Resgate',
      steps: ['Cotista', 'Classe', 'Valor ou cotas', 'Datas de cotização e liquidação'],
    },
    {
      id: 'novo-instrumento',
      label: 'Novo Instrumento',
      steps: ['Molde', 'Identificadores', 'Emissor', 'Características do molde', 'Mesa'],
    },
    {
      id: 'enviar-arquivo',
      label: 'Enviar Arquivo',
      steps: ['Fonte', 'Arquivo', 'Prévia do parser', 'Confirmar'],
    },
    {
      id: 'resolver-quebra',
      label: 'Resolver Quebra',
      steps: ['IBOR × administrador', 'Causa', 'Ação'],
    },
    {
      id: 'aprovar',
      label: 'Aprovar',
      steps: ['Antes e depois', 'Evidência', 'Decisão'],
    },
    {
      id: 'nova-metodologia',
      label: 'Nova Versão de Metodologia',
      steps: ['Parâmetros', 'Simulação do impacto', 'Justificativa'],
    },
    {
      id: 'decisao-comite',
      label: 'Decisão de Comitê',
      steps: ['Pauta', 'Impacto congelado', 'Votos', 'Decisão'],
    },
    {
      id: 'unir-cadastros',
      label: 'Unir ou Separar Cadastros',
      steps: ['Registros lado a lado', 'Campo a campo', 'Efeito nas posições'],
    },
    {
      id: 'fechar-dia',
      label: 'Fechar o Dia',
      steps: ['Checklist do fundo', 'Pendências que impedem', 'Confirmação'],
    },
  ],
  routesOutsideSidebar: [
    {
      route: '/conta',
      label: 'Minha Conta',
    },
    {
      route: '/desenvolvimento',
      label: 'Painel de Desenvolvimento',
    },
    {
      route: '/login',
      label: 'Entrar',
    },
  ],
};
