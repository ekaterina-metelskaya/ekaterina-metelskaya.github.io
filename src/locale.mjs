import { readFileSync } from 'node:fs'

export function content(name, lang = 'ru') {
  const path = './content/' + (lang === 'en' ? 'en/' : '') + name + '.json'
  return JSON.parse(readFileSync(new URL(path, import.meta.url),'utf8'))
}

export const projectsByLanguage = { ru: content('projects'), en: content('projects','en') }

// Keep the same filter when the reader switches languages, including translated tags.
const alternateTags = { ru: new Map(), en: new Map() }
for (const [slug, project] of Object.entries(projectsByLanguage.ru)) {
  project.tags.forEach((tag, i) => {
    const other = projectsByLanguage.en[slug].tags[i]
    if (tag !== other) {
      alternateTags.ru.set(tag,other)
      alternateTags.en.set(other,tag)
    }
  })
}
export function alternateTag(tag, lang) {
  return alternateTags[lang].get(tag)
}

// One stable fragment for both languages, including translated tags.
export function tagId(tag, lang) {
  const english = lang === 'ru' ? alternateTag(tag, lang) || tag : tag
  return 'tag-' + english.slice(1).toLowerCase().replace(/[^a-z0-9]+/g, '-')
}

export const ui = {
  ru: {
    name: 'Екатерина Метельская', initials: 'Е.М.', home: 'на главную', available: 'Открыта к предложениям',
    nav: 'Основная навигация', projects: 'Проекты', all: 'Все проекты', about: 'Обо мне', contact: 'Контакты',
    skip: 'К содержанию', top: 'Вернуться наверх', talk: 'Обсудим?', plugin: 'Открыть в Figma Community',
    filters: 'Фильтры проектов', showTag: 'Показать проекты с тегом', reset: 'Сбросить фильтр',
    tagHint: 'Сейчас показаны все проекты. Чтобы увидеть подборку, выберите тег под названием проекта.',
    noResults: 'Нет совпадений', emptyTag: 'По тегу «#%s» проектов нет',
    caseNav: 'Навигация по проектам', next: 'Следующий кейс', enlarge: 'Увеличить',
    photography: 'Фотография', photos: 'Все фото', open: 'Открыть галерею',
    photoDescription: 'Авторские фотографии Екатерины Метельской.', emptyGallery: 'В галерее пока нет фотографий.',
    experience: 'Опыт работы', years: 'лет в продуктовом дизайне', process: 'Как я работаю', personal: 'Личные проекты',
    privacy: 'Политика конфиденциальности', settings: 'Настройки аналитики',
    consent: {
      title: 'Разрешить аналитику?',
      body: 'Google Analytics и Яндекс Метрика используют cookie, чтобы я видела, какие проекты вам интересны. Вебвизор записывает клики, движения курсора и прокрутку.',
      details: 'Как обрабатываются данные', deny: 'Отклонить', allow: 'Разрешить',
      on: 'Аналитика включена', off: 'Аналитика отключена', revoke: 'Отозвать согласие', keep: 'Оставить как есть'
    },
    viewer: {
      description: 'Описание', close: 'Закрыть', zoom: 'Масштаб', out: 'Уменьшить масштаб', in: 'Увеличить масштаб',
      scale: 'Масштаб относительно размера в окне', area: 'Область просмотра', retry: 'Загрузить ещё раз',
      photo: ['Показать фото целиком','Предыдущее фото','Следующее фото','Не удалось загрузить фотографию.'],
      screen: ['Показать макет целиком','Предыдущий экран','Следующий экран','Не удалось загрузить макет.']
    }
  },
  en: {
    name: 'Ekaterina Metelskaya', initials: 'E.M.', home: 'home', available: 'Open to work',
    nav: 'Main navigation', projects: 'Projects', all: 'All Projects', about: 'About Me', contact: 'Contact',
    skip: 'Skip to content', top: 'Back to top', talk: 'Let’s talk', plugin: 'View plugin on Figma Community',
    filters: 'Project filters', showTag: 'Show projects tagged', reset: 'Clear filter',
    tagHint: 'Showing all projects. Select a tag under a project title to filter the list.',
    noResults: 'No matches', emptyTag: 'No projects tagged #%s',
    caseNav: 'Project navigation', next: 'Next case study', enlarge: 'Enlarge',
    photography: 'Photography', photos: 'All Photos', open: 'Open gallery',
    photoDescription: 'Photography by Ekaterina Metelskaya.', emptyGallery: 'No photos yet.',
    experience: 'Experience', years: 'years in product design', process: 'How I work', personal: 'Personal projects',
    privacy: 'Privacy Policy', settings: 'Analytics settings',
    consent: {
      title: 'Allow analytics?',
      body: 'Google Analytics and Yandex Metrica use cookies to show me which projects you’re interested in. Session Replay records clicks, pointer movements and scrolling.',
      details: 'How I use your data', deny: 'Decline', allow: 'Allow',
      on: 'Analytics is on', off: 'Analytics is off', revoke: 'Withdraw consent', keep: 'Keep my settings'
    },
    viewer: {
      description: 'Details', close: 'Close', zoom: 'Zoom', out: 'Zoom out', in: 'Zoom in',
      scale: 'Zoom level', area: 'Image viewer', retry: 'Try again',
      photo: ['Fit photo to window','Previous photo','Next photo','Couldn’t load the photo.'],
      screen: ['Fit design to window','Previous screen','Next screen','Couldn’t load this image.']
    }
  }
}
