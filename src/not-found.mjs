import { layout, right } from './layout.mjs'
import { ui } from './locale.mjs'

const copy = {
  ru: {
    heading: 'Страница не найдена', home: 'На главную',
    ride: 'Переместить кабинку канатной дороги',
    pause: 'Остановить канатную дорогу', play: 'Запустить канатную дорогу'
  },
  en: {
    heading: 'Page not found', home: 'Home',
    ride: 'Move the cable car', pause: 'Pause the cable car', play: 'Start the cable car'
  }
}

// Mirror the same half-glyph in front of the wire so the car threads the zero.
const halfZero = 'M399 14C493 14 538 78 538 180S493 346 399 346V285C443 285 464 249 464 180S443 75 399 75Z'
const tramway = `<svg class="tramway" viewBox="0 0 800 360" aria-hidden="true" focusable="false">
  <g class="fours" font-size="320" text-anchor="middle">
    <text x="152" y="257">4</text>
    <text x="648" y="338">4</text>
  </g>
  <path class="zero-side" d="${halfZero}"/>
  <path d="M0 246 Q400 164 800 34" class="wire" fill="none" stroke-width="1.5"/>
  <g class="lift" transform="translate(400 152)">
    <g class="rollers" transform="rotate(-14.84)">
      <path d="M-9 -2H9V2H-9Z" fill="#22212b"/>
      <circle cx="-6" cy="-2" r="2"/><circle cx="6" cy="-2" r="2"/>
    </g>
    <g class="cabin">
      <path d="M0 0V7L-5 13V23H1" fill="none" stroke="#191820" stroke-width="2.8"/>
      <path d="M-12 22H12L16 26H-16Z" fill="#1f1e24"/>
      <path d="M-16 25Q-20 26 -21 34L-22 47Q-22 56 -17 60L-13 62H13Q20 61 21 54L22 40Q21 25 16 25Z" fill="#7033f3" stroke="white" stroke-width="1.5"/>
      <path d="M-16 29H16Q18 29 18.5 33L19.5 44H-19.5L-18.5 33Q-18 29 -16 29Z" fill="#201533"/>
      <path d="M-18 40L-9 30H-3L-15 43H-18ZM-7 43L5 30H8L-4 43Z" fill="#7362a0"/>
      <path d="M-10 28V45M10 28V45" stroke="#9149ff" stroke-width="1.6"/>
      <path d="M-19 47H19" stroke="#c3a4ff" stroke-width="1.4"/>
      <path d="M-16 60H16L12 63H-12Z" fill="#261641"/>
      <text text-anchor="middle" y="57" font-size="8" font-weight="600" fill="white">E.M.</text>
    </g>
  </g>
  <g transform="translate(800 0) scale(-1 1)">
    <path class="zero-side" d="${halfZero}"/>
  </g>
</svg>`

function errorContent(lang) {
  const t = copy[lang]
  return {
    title: '404 — ' + t.heading,
    body: `<div class="wrap missing">
      <div class="pass">
        ${tramway}
        <input type="range" class="cable" min="0" max="100" value="50" aria-label="${t.ride}" hidden>
        <button type="button" class="ride-toggle" data-pause="${t.pause}" data-play="${t.play}" hidden>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path class="pause-icon" d="M4 2h2.5v12H4zM9.5 2H12v12H9.5z"/>
            <path class="play-icon" d="M4 1.5 14 8 4 14.5Z"/>
          </svg>
        </button>
      </div>
      <div class="missing-copy">
        <h1><span>404. </span>${t.heading}</h1>
        <code class="missing-path" data-path hidden dir="ltr"></code>
        <div class="missing-links">
          <a class="missing-home" href="index.html">${t.home} ${right}</a>
          <a class="missing-projects" href="projects.html">${ui[lang].all} ${right}</a>
        </div>
      </div>
    </div>`
  }
}

export function notFoundPage(lang) {
  return layout({
    ...errorContent(lang), lang, path:'404.html', page:'not-found',
    englishFallback: lang === 'ru' ? errorContent('en') : null
  })
}
