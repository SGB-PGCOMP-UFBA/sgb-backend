const LAYERS_DOC = 'Veja docs/CONVENTIONS.md#4-dependências-entre-camadas'

/**
 * Arquivos que já usavam o repositório de outro domínio quando a regra entrou.
 * A lista só diminui: ao corrigir um, apague-o daqui.
 */
const KNOWN_CROSS_DOMAIN_REPOSITORIES = [
  { file: 'src/auth/auth.service.ts', modules: ['user'] },
  {
    file: 'src/cron-tasks/scholarship-monthly-report.service.ts',
    modules: ['scholarship', 'user']
  },
  { file: 'src/enrollment/enrollment.service.ts', modules: ['user'] },
  {
    file: 'src/password-recovery/password-recovery.service.ts',
    modules: ['auth', 'user']
  },
  {
    file: 'src/scholarship/scholarship.service.ts',
    modules: ['embed-notification', 'user']
  },
  { file: 'src/user/user-account.service.ts', modules: ['auth'] },
  { file: 'src/user/user-management.service.ts', modules: ['enrollment'] },
  { file: 'src/user/user-records.service.ts', modules: ['embed-notification'] }
]

const fromLayer = (category) => ({ from: { file: { categories: category } } })

const toLayers = (categories) => ({
  to: { file: { categories: { anyOf: categories } } }
})

const architectureSettings = {
  // O node vem primeiro porque o alias falha em pacotes cujo "main" é uma pasta.
  'import/resolver': {
    node: { extensions: ['.ts', '.js'] },
    alias: { map: [['@', './src']], extensions: ['.ts'] }
  },
  'boundaries/elements': [
    {
      type: 'module',
      pattern: 'src/*',
      partialMatch: false,
      capture: ['module']
    }
  ],
  'boundaries/files': [
    { pattern: '**/*.controller.ts', category: 'controller' },
    { pattern: '**/*.service.ts', category: 'service' },
    { pattern: '**/repositories/*.repository.ts', category: 'repository' },
    { pattern: '**/*.entity.ts', category: 'entity' },
    { pattern: '**/*.dto.ts', category: 'dto' },
    { pattern: '**/*.mapper.ts', category: 'mapper' },
    { pattern: '**/*.spec.ts', category: 'test' }
  ]
}

const architectureRules = {
  'boundaries/dependencies': [
    'error',
    {
      default: 'allow',
      checkInternals: true,
      policies: [
        {
          ...fromLayer('controller'),
          disallow: toLayers(['repository', 'entity']),
          message: `[arquitetura] Controller não importa repositório nem entidade. Chame o service da feature e devolva a resposta pelo mapper. ${LAYERS_DOC}`
        },
        {
          ...fromLayer('entity'),
          disallow: toLayers([
            'controller',
            'service',
            'repository',
            'dto',
            'mapper'
          ]),
          message: `[arquitetura] Entidade não importa controller, service, repositório, DTO nem mapper: ela é a camada de baixo. Mova o que ela precisa para a própria entidade ou para common/. ${LAYERS_DOC}`
        },
        {
          ...fromLayer('repository'),
          disallow: toLayers(['controller', 'service', 'mapper']),
          message: `[arquitetura] Repositório não importa controller, service nem mapper. Receba os dados por parâmetro e devolva entidades ou linhas; quem converte a resposta é o mapper. ${LAYERS_DOC}`
        },
        {
          ...fromLayer('dto'),
          disallow: toLayers(['controller', 'service', 'repository', 'mapper']),
          message: `[arquitetura] DTO só descreve a forma do corpo ou da query. Tire dele o import de controller, service, repositório ou mapper. ${LAYERS_DOC}`
        },
        {
          ...fromLayer('mapper'),
          disallow: toLayers(['controller', 'service']),
          message: `[arquitetura] Mapper só converte dados: não importa controller nem service. Receba a entidade pronta por parâmetro. ${LAYERS_DOC}`
        },
        {
          from: { element: { captured: { module: '!(common|config)' } } },
          disallow: {
            to: {
              file: { categories: { anyOf: ['repository', 'controller'] } },
              element: {
                captured: { module: '!{{ from.element.captured.module }}' }
              }
            }
          },
          message: `[arquitetura] O módulo {{ from.element.captured.module }} não acessa o repositório nem o controller do módulo {{ to.element.captured.module }}: um domínio só fala com outro pelo service. Injete o service de {{ to.element.captured.module }}, exportado pelo módulo dele e importado no módulo de {{ from.element.captured.module }}. ${LAYERS_DOC}`
        },
        {
          from: { file: { categories: 'test' } },
          allow: { to: { file: { categories: { anyOf: ['repository'] } } } }
        },
        ...KNOWN_CROSS_DOMAIN_REPOSITORIES.map(({ file, modules }) => ({
          from: { file: { path: file } },
          allow: {
            to: {
              file: { categories: 'repository' },
              element: { captured: modules.map((module) => ({ module })) }
            }
          }
        }))
      ]
    }
  ]
}

const typeormOutsideRepositories = (message) => ({
  'no-restricted-imports': [
    'error',
    {
      paths: [
        { name: 'typeorm', message },
        { name: '@nestjs/typeorm', message }
      ]
    }
  ]
})

const architectureOverrides = [
  {
    files: ['src/**/*.controller.ts'],
    rules: typeormOutsideRepositories(
      `[arquitetura] Controller não usa o TypeORM. Chame o service da feature. ${LAYERS_DOC}`
    )
  },
  {
    files: ['src/**/*.service.ts'],
    rules: typeormOutsideRepositories(
      `[arquitetura] Service não usa o TypeORM direto. Injete a classe abstrata em repositories/<feature>.repository.ts e ponha a consulta em typeorm-<feature>.repository.ts. ${LAYERS_DOC}`
    )
  }
]

module.exports = {
  architectureSettings,
  architectureRules,
  architectureOverrides
}
