// [PL_SESS_P6] [SP_SESS_01_11] The labels of the mod by the page's language: names of the session components,
// states of a stage and of an agent, the page chrome and controls, the words of the time summary and of the
// value format (§02_12). One table (rule STRUCT-01): the drawers, the data and the help (phase 7) read it. The
// keeper's and the narrator's text is never translated.

/** [SP_SESS_01_11] The page's language. */
export type Lang = 'en' | 'uk'

/** [SP_SESS_01_11] The labels of one language. */
export type Labels = {
  /** The names of the session components, for the help and empty states. */
  components: Readonly<Record<string, string>>
  /** A stage's state. */
  stage: Readonly<Record<'planned' | 'running' | 'done' | 'skipped' | 'failed', string>>
  /** An agent's state. */
  agent: Readonly<Record<'running' | 'waiting' | 'done' | 'failed' | 'stopped', string>>
  /** The kind of the current interval in the time summary. */
  now: Readonly<Record<'work' | 'person' | 'gap', string>>
  /** [SP_SESS_01_14] The task header: the state mark by `task.state`, the place in the plan («етап 3 з 5», «виконано 2 з 5»). */
  task: { state: Readonly<Record<'working' | 'waiting' | 'turn' | 'done' | 'idle', string>>; stageOf: (k: number, n: number) => string; doneOf: (k: number, n: number) => string }
  /** [SP_SESS_02_27] The word of what the session waits for (`task.waitingFor`). */
  waitingFor: Readonly<Record<'answer' | 'permission' | 'input' | 'dialog' | 'goal' | 'sandbox' | 'worker', string>>
  /** [SP_SESS_01_14] The stage list: its caption, the closed items of a stage («3 з 5»), the notes above the shown ones («ще 4 раніше»), the hints of the unfold action ([SP_SESS_02_26]). */
  list: { plan: string; itemsOf: (k: number, m: number) => string; earlier: (n: number) => string; unfold: string; fold: string }
  /** The sum of work in the time summary: «робота 41 хв». */
  workSum: string
  /** The page chrome ([SP_SESS_02_16]): view switch (`map` — the map tab, SP_SESS_02_33), modes, levels, connection. */
  chrome: Readonly<Record<'session' | 'map' | 'visuals' | 'presentation' | 'working' | 'levelPresentation' | 'levelChoice' | 'levelFull' | 'connected' | 'disconnected', string>>
  /** Controls and marks drawn in sections. */
  controls: Readonly<Record<'expand' | 'earlierPlan' | 'fromEvents' | 'fromPlanMode' | 'outside' | 'unmatched', string>>
  /** [SP_SESS_02_16] What the page draws itself: the chrome's captions, the info panel of the map tab, `Offers`, `RequestBox`. */
  page: Readonly<Record<PageLabel, string>>
  /** [SP_SESS_01_18] A request's label in RequestView: «Варіант «…»», «Повідомлення». */
  request: { choice: (label: string) => string; message: string; about: (name: string) => string; dialog: string; choiceAny: string }
  /** «спроба 2». */
  attempt: (n: number) => string
  /** [SP_SESS_02_03] «разом з 1»: a stage whose work is counted in stage n, in the time column. */
  withStage: (n: number) => string
  /** «ще 3». */
  more: (n: number) => string
  /**
   * [SP_SESS_02_38] The resource summary card: a stage's heading («Етап 3 «Специфікація» — виконано»), the task's
   * («Завдання «…» — план завершено», without the words after the dash while the plan is open again), the columns,
   * the row «разом», the mark of a subagent at work, the lines of skills and tools, all attempts of a returned stage,
   * a stage done together with another, a stage that left the plan, the attempts of a stage in the task's table.
   */
  summary: {
    stage: (n: number, title: string, status: string) => string
    task: (title: string, finished: boolean) => string
    cols: Readonly<Record<'agent' | 'stage' | 'time' | 'tokens' | 'calls' | 'files' | 'kinds' | 'agents', string>>
    total: string
    running: string
    skills: string
    kinds: string
    all: (time: string, tokens: string, calls: string) => string
    shared: (n: number) => string
    gone: string
    attempts: (n: number) => string
  }
  /** The activity line ([SP_SESS_02_03] «Рядок «зараз»»). */
  /** [SP_SESS_02_27] `turn`: nobody works after a finished main turn; `chat`: the band's line of the host's wait in the chat. */
  line: { main: string; mainWorks: string; subagents: (n: number) => string; waiting: string; idle: string; turn: string; chat: (word: string) => string; noteAge: (age: string) => string }
  /** The author mark of a note in the working mode. */
  by: Readonly<Record<'keeper' | 'narrator', string>>
  /** The main agent in the agent tree. */
  mainAgent: string
  /** [SP_SESS_01_13] A subagent with neither a type nor a description, in an author mark. */
  subagent: string
  /** [SP_SESS_02_29] [SP_SESS_DEC_45] The reason of a subagent's stage the mod closed at the agent's end: left planned, or running when it was stopped. */
  closed: { notMarked: string; stopped: string }
  /** [SP_SESS_01_14] [SP_SESS_02_30] The caption of the running stage's trail of actions. */
  actions: string
  /** A task with no title yet. */
  noTask: string
  /** Empty states of the components. */
  empty: Readonly<Record<'stages' | 'agents' | 'notes' | 'objects' | 'timeline', string>>
  /**
   * [SP_SESS_02_24] The project map: the block's title, the summary with a map («32 об'єкти · зачеплено 9») and without
   * one, a closed group's count, the folded neighbours («ще 2: …»), the captions of the counter columns, the views.
   */
  map: {
    title: string
    noMap: string
    summary: (objects: number, touched: number) => string
    objects: (n: number) => string
    more: (n: number, names: string) => string
    reads: string
    changes: string
    views: Readonly<Record<'tree' | 'tiles' | 'graph', string>>
    /** An object's state in the text alternative. */
    state: Readonly<Record<'hot' | 'changed' | 'read' | 'named' | 'idle', string>>
  }
  /** [SP_SESS_02_35] The plan's limits in the header: the window's caption, «до 17:30», «станом на 14:05», a window that reset, a date. */
  limits: { kind: Readonly<Record<'five_hour' | 'seven_day', string>>; until: (moment: string) => string; asOf: (moment: string) => string; reset: string; day: (d: Date) => string }
  /** Tile captions of `Metrics`. */
  metrics: Readonly<Record<'time' | 'work' | 'tokens' | 'context' | 'tools' | 'agents' | 'input' | 'output' | 'cacheRead' | 'cacheWrite' | 'perMinute', string>>
  /** [SP_SESS_02_12] The words of the value format. */
  format: {
    second: string
    minute: string
    hour: string
    thousand: string
    million: string
    /** The decimal mark. */
    decimal: string
    yes: string
    no: string
  }
}

/** [SP_SESS_02_16] The keys of the page's own words (they share one record with `chrome` and `controls` in the snapshot). */
export type PageLabel =
  | 'mode' | 'level' | 'about' | 'binding' | 'stagesSeen' | 'agentsSeen' | 'notesSeen' | 'reads' | 'changes' | 'close'
  | 'messagePlaceholder' | 'send' | 'needChoice' | 'needFull' | 'noOffers' | 'requests' | 'layoutError' | 'warnings'
  // [SP_SESS_02_16] RequestBox: the requests behind the newest three, `{n}` — their count (PL_SESS phase 12).
  | 'moreRequests'
  // [SP_SESS_04_04] The words of a request's state; «відповідь у чаті»; the request field about an object (PL_SESS phase 9; the info panel since phase 18).
  | 'reqSent' | 'reqQueued' | 'reqTaken' | 'reqDone' | 'reqDialog' | 'reqRejected' | 'inChat' | 'askObject' | 'askNeedsMap'
  // [SP_SESS_02_22] The dialog of AskUserQuestion: its own answer field, and the note of a dialog without a race (PL_SESS phase 10).
  | 'dialogOwn' | 'dialogInChat'
  // [SP_SESS_02_33] The info panel of the map tab: its links, the links to objects not shown (`{n}`), the hint with nothing picked (PL_SESS phase 18).
  | 'links' | 'moreLinks' | 'mapPick'
  // [SP_SESS_02_43] The strip of a device nobody confirmed: what it may do, the code, why it was refused; the authority's certificate (PL_SESS phase 28).
  | 'viewOnly' | 'control' | 'codeAsk' | 'codeSend' | 'codeWrong' | 'codeOver' | 'codeWait' | 'codeFailed' | 'needDevice' | 'certificate'

/** «1 object», «5 objects». */
const enObjects = (n: number): string => `${n} ${n === 1 ? 'object' : 'objects'}`

/** «1 об'єкт», «32 об'єкти», «10 об'єктів»: the form by the last digits of the count. */
function ukObjects(n: number): string {
  const ones = n % 10
  const tens = n % 100
  const word = ones === 1 && tens !== 11 ? "об'єкт" : ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? "об'єкти" : "об'єктів"
  return `${n} ${word}`
}

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

const EN: Labels = {
  components: {
    TaskHeader: 'Task', StageBand: 'Stages', StageList: 'Plan', NowLine: 'Now', AgentTree: 'Agents', NoteFeed: 'Notes', ObjectMap: 'Project map',
    Timeline: 'Timeline', Metrics: 'Metrics', Offers: 'Offers', RequestBox: 'Message', Script: 'Script',
  },
  stage: { planned: 'planned', running: 'running', done: 'done', skipped: 'skipped', failed: 'failed' },
  agent: { running: 'running', waiting: 'waiting', done: 'done', failed: 'failed', stopped: 'stopped' },
  now: { work: 'working', person: 'waiting for you', gap: 'pause' },
  task: {
    state: { working: 'working', waiting: 'waiting for you', turn: 'your turn', done: 'done', idle: 'paused' },
    stageOf: (k, n) => `stage ${k} of ${n}`, doneOf: (k, n) => `done ${k} of ${n}`,
  },
  waitingFor: { answer: 'answer', permission: 'permission', input: 'input', dialog: 'dialog', goal: 'goal', sandbox: 'sandbox', worker: 'worker request' },
  list: { plan: 'Plan', itemsOf: (k, m) => `${k} of ${m}`, earlier: n => `${n} earlier`, unfold: 'show the whole stage', fold: 'fold the stage' },
  workSum: 'work',
  chrome: {
    session: 'Session', map: 'Project map', visuals: 'Visuals', presentation: 'Presentation', working: 'Working', levelPresentation: 'view only',
    levelChoice: 'choices', levelFull: 'full', connected: 'connected', disconnected: 'disconnected',
  },
  controls: {
    expand: 'expand', earlierPlan: 'from the earlier plan', fromEvents: 'from events',
    fromPlanMode: "from the agent's plan", outside: 'outside the map', unmatched: 'no match',
  },
  page: {
    mode: 'Mode', level: 'Level', about: 'About', binding: 'Binding', stagesSeen: 'Stages', agentsSeen: 'Agents', notesSeen: 'Notes',
    reads: 'reads', changes: 'changes', close: 'Close', messagePlaceholder: 'A message to the agent', send: 'Send',
    needChoice: 'available at the level «choices»', needFull: 'available at the level «full»', noOffers: 'no offers',
    requests: 'Requests', moreRequests: '{n} more', layoutError: 'The project layout is not in force:', warnings: 'Warnings',
    reqSent: 'sent', reqQueued: 'queued', reqTaken: 'the agent took it', reqDone: 'done', reqDialog: 'passed to the dialog',
    reqRejected: 'rejected', inChat: 'the answer is in the chat', askObject: 'Ask the agent about this object',
    askNeedsMap: 'a request about an object needs a map (.session-view/map.json or the task map)',
    dialogOwn: 'Your own answer', dialogInChat: 'answer in the chat',
    links: 'Links', moreLinks: '{n} more with objects not shown', mapPick: 'Pick an object on the map to see its details',
    viewOnly: 'View only', control: 'Take control', codeAsk: 'The code is in the Claude Code chat on the computer', codeSend: 'Confirm',
    codeWrong: 'Wrong code', codeOver: 'The code is no longer good', codeWait: 'A new code in half a minute', codeFailed: 'Not done',
    needDevice: 'confirm this device first', certificate: 'Certificate',
  },
  request: {
    choice: label => `Option "${label}"`, message: 'Message',
    about: name => `About "${name}"`, dialog: 'Dialog answer', choiceAny: 'Option',
  },
  attempt: n => `attempt ${n}`,
  withStage: n => `with ${n}`,
  more: n => `${n} more`,
  summary: {
    stage: (n, title, status) => `Stage ${n} "${title}" — ${status}`,
    task: (title, finished) => `Task "${title}"${finished ? ' — plan finished' : ''}`,
    cols: { agent: 'Agent', stage: 'Stage', time: 'Time', tokens: 'Tokens', calls: 'Calls', files: 'Files: read / changed', kinds: 'Tools', agents: 'Subagents' },
    total: 'total',
    running: 'running',
    skills: 'Skills',
    kinds: 'Tools',
    all: (time, tokens, calls) => `All attempts: ${time} · tokens ${tokens} · calls ${calls}`,
    shared: n => `done together with stage ${n}`,
    gone: 'the stage is no longer in the plan',
    attempts: n => `attempts: ${n}`,
  },
  line: { main: 'main', mainWorks: 'main is working', subagents: n => `subagents running: ${n}`, waiting: 'waiting for your answer', idle: 'nobody is working', turn: 'your turn', chat: word => `The session waits for you in the chat: ${word}`, noteAge: age => `last note ${age} ago` },
  by: { keeper: 'agent', narrator: 'narrator' },
  mainAgent: 'main',
  subagent: 'subagent',
  closed: { notMarked: 'not marked by the agent before it ended', stopped: 'the agent was stopped' },
  actions: 'actions:',
  noTask: 'no task yet',
  empty: { stages: 'no stages yet', agents: 'no agents yet', notes: 'no notes yet', objects: 'no objects yet', timeline: 'nothing measured yet' },
  map: {
    title: 'Project map', noMap: 'no map: touched folders',
    summary: (n, k) => `${enObjects(n)} · ${k} touched`, objects: enObjects, more: (n, names) => `${n} more: ${names}`,
    reads: 'reads', changes: 'changes', views: { tree: 'Tree', tiles: 'Tiles', graph: 'Graph' },
    state: { hot: 'in work', changed: 'changed', read: 'read', named: 'named', idle: 'untouched' },
  },
  limits: {
    kind: { five_hour: '5 h', seven_day: 'week' }, until: m => `until ${m}`, asOf: m => `as of ${m}`, reset: 'window reset',
    day: d => `${EN_MONTHS[d.getMonth()]} ${d.getDate()}`,
  },
  metrics: {
    time: 'time', work: 'work', tokens: 'tokens', context: 'context', tools: 'tool calls', agents: 'subagents', input: 'input', output: 'output',
    cacheRead: 'cache read', cacheWrite: 'cache write', perMinute: 'tokens per minute',
  },
  format: { second: 's', minute: 'min', hour: 'h', thousand: 'k', million: 'M', decimal: '.', yes: 'yes', no: 'no' },
}

const UK: Labels = {
  components: {
    TaskHeader: 'Завдання', StageBand: 'Етапи', StageList: 'План', NowLine: 'Зараз', AgentTree: 'Агенти', NoteFeed: 'Нотатки', ObjectMap: 'Карта проєкту',
    Timeline: 'Шкала часу', Metrics: 'Метрики', Offers: 'Пропозиції', RequestBox: 'Повідомлення', Script: 'Скрипт',
  },
  stage: { planned: 'заплановано', running: 'виконується', done: 'виконано', skipped: 'пропущено', failed: 'невдало' },
  agent: { running: 'працює', waiting: 'чекає', done: 'завершив', failed: 'збій', stopped: 'зупинено' },
  now: { work: 'працює', person: 'чекає на вас', gap: 'перерва' },
  task: {
    state: { working: 'працює', waiting: 'чекає на вас', turn: 'ваш хід', done: 'завершено', idle: 'пауза' },
    stageOf: (k, n) => `етап ${k} з ${n}`, doneOf: (k, n) => `виконано ${k} з ${n}`,
  },
  waitingFor: { answer: 'відповідь', permission: 'дозвіл', input: 'введення', dialog: 'діалог', goal: 'ціль', sandbox: 'пісочниця', worker: 'запит воркера' },
  list: { plan: 'План', itemsOf: (k, m) => `${k} з ${m}`, earlier: n => `ще ${n} раніше`, unfold: 'показати етап повністю', fold: 'згорнути етап' },
  workSum: 'робота',
  chrome: {
    session: 'Сесія', map: 'Карта проєкту', visuals: 'Візуалізації', presentation: 'Презентація', working: 'Робочий', levelPresentation: 'лише перегляд',
    levelChoice: 'вибір', levelFull: 'повний', connected: "з'єднано", disconnected: "немає з'єднання",
  },
  controls: {
    expand: 'розгорнути', earlierPlan: 'з попереднього плану', fromEvents: 'з подій',
    fromPlanMode: 'з плану агента', outside: 'поза картою', unmatched: 'без збігу',
  },
  page: {
    mode: 'Режим', level: 'Рівень', about: 'Пояснення', binding: "Прив'язка", stagesSeen: 'Етапи', agentsSeen: 'Агенти', notesSeen: 'Нотатки',
    reads: 'читань', changes: 'змін', close: 'Закрити', messagePlaceholder: 'Повідомлення агентові', send: 'Надіслати',
    needChoice: 'доступно на рівні «вибір»', needFull: 'доступно на рівні «повний»', noOffers: 'пропозицій немає',
    requests: 'Запити', moreRequests: 'ще {n}', layoutError: 'Макет проєкту не діє:', warnings: 'Попередження',
    reqSent: 'надіслано', reqQueued: 'у черзі', reqTaken: 'агент узяв', reqDone: 'завершено', reqDialog: 'передано в діалог',
    reqRejected: 'відхилено', inChat: 'відповідь у чаті', askObject: 'Запитати агента про цей об\'єкт',
    askNeedsMap: 'запит про об\'єкт потребує карти (.session-view/map.json чи карти завдання)',
    dialogOwn: 'Своя відповідь', dialogInChat: 'відповісти в чаті',
    links: "Зв'язки", moreLinks: "ще {n} з непоказаними об'єктами", mapPick: "Виберіть об'єкт на карті, щоб побачити його деталі",
    viewOnly: 'Лише перегляд', control: 'Керувати', codeAsk: "Код — у чаті Claude Code на комп'ютері", codeSend: 'Підтвердити',
    codeWrong: 'Код не підходить', codeOver: 'Код більше не діє', codeWait: 'Новий код — за пів хвилини', codeFailed: 'Не вдалося',
    needDevice: 'спершу підтвердьте пристрій', certificate: 'Сертифікат',
  },
  request: {
    choice: label => `Варіант «${label}»`, message: 'Повідомлення',
    about: name => `Про «${name}»`, dialog: 'Відповідь на діалог', choiceAny: 'Варіант',
  },
  attempt: n => `спроба ${n}`,
  withStage: n => `разом з ${n}`,
  more: n => `ще ${n}`,
  summary: {
    stage: (n, title, status) => `Етап ${n} «${title}» — ${status}`,
    task: (title, finished) => `Завдання «${title}»${finished ? ' — план завершено' : ''}`,
    cols: { agent: 'Агент', stage: 'Етап', time: 'Час', tokens: 'Токени', calls: 'Виклики', files: 'Файли: читано / змінено', kinds: 'Інструменти', agents: 'Субагенти' },
    total: 'разом',
    running: 'працює',
    skills: 'Навички',
    kinds: 'Інструменти',
    all: (time, tokens, calls) => `Усі спроби: ${time} · токенів ${tokens} · викликів ${calls}`,
    shared: n => `зроблено разом з етапом ${n}`,
    gone: 'етапу вже немає в плані',
    attempts: n => `спроб: ${n}`,
  },
  line: { main: 'головний', mainWorks: 'головний працює', subagents: n => `субагентів працює: ${n}`, waiting: 'чекає на вашу відповідь', idle: 'ніхто не працює', turn: 'ваш хід', chat: word => `Сесія чекає на вас у чаті: ${word}`, noteAge: age => `остання нотатка ${age} тому` },
  by: { keeper: 'агент', narrator: 'оповідач' },
  mainAgent: 'головний',
  subagent: 'субагент',
  closed: { notMarked: 'агент не позначив до кінця', stopped: 'агента зупинено' },
  actions: 'дії:',
  noTask: 'завдання ще не названо',
  empty: { stages: 'етапів ще немає', agents: 'агентів ще немає', notes: 'нотаток ще немає', objects: "об'єктів ще немає", timeline: 'ще нічого не виміряно' },
  map: {
    title: 'Карта проєкту', noMap: 'без карти: зачеплені теки',
    summary: (n, k) => `${ukObjects(n)} · зачеплено ${k}`, objects: ukObjects, more: (n, names) => `ще ${n}: ${names}`,
    reads: 'читань', changes: 'змін', views: { tree: 'Дерево', tiles: 'Плитки', graph: 'Граф' },
    state: { hot: 'у роботі', changed: 'змінено', read: 'читано', named: 'названо', idle: 'не чіпано' },
  },
  limits: {
    kind: { five_hour: '5 год', seven_day: 'тиждень' }, until: m => `до ${m}`, asOf: m => `станом на ${m}`, reset: 'вікно скинулося',
    day: d => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`,
  },
  metrics: {
    time: 'час', work: 'робота', tokens: 'токени', context: 'контекст', tools: 'виклики', agents: 'субагенти', input: 'вхід', output: 'вихід',
    cacheRead: 'читання кешу', cacheWrite: 'запис кешу', perMinute: 'токени за хвилину',
  },
  format: { second: 'с', minute: 'хв', hour: 'год', thousand: ' тис.', million: ' млн', decimal: ',', yes: 'так', no: 'ні' },
}

/** [SP_SESS_01_11] The table of labels, one row per language. */
export const LABELS: Readonly<Record<Lang, Labels>> = { en: EN, uk: UK }
