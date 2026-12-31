import { layout } from './layout.mjs'
import { content, ui } from './locale.mjs'

export function privacyPage(lang) {
  const t = ui[lang]
  const data = content('privacy', lang)
  return layout({
    lang, page: 'privacy', path: 'privacy.html', title: t.privacy, description: data.description,
    body: `<article class="wrap policy">
      <h1>${t.privacy}</h1>
      <p class="updated"><time datetime="2026-12-31">${data.updated}</time></p>
      <p>${data.intro}</p>
      <button type="button" class="policy-settings" data-consent-open hidden>${t.settings}</button>
      ${data.sections.map(([title,...paragraphs]) =>
        `<section><h2>${title}</h2>${paragraphs.map(text=>`<p>${text}</p>`).join('')}</section>`
      ).join('\n')}
    </article>`
  })
}
