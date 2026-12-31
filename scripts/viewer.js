const viewer = document.querySelector('.viewer, .lightbox')
if (viewer && typeof viewer.showModal === 'function') {
  const photo = viewer.classList.contains('lightbox')
  const english = document.documentElement.lang === 'en'
  const showDetails = english ? 'Show description' : 'Показать описание'
  const hideDetails = english ? 'Hide description' : 'Скрыть описание'
  const links = [...document.querySelectorAll(photo ? 'a.photo' : 'a.screen')]
  const pane = viewer.querySelector('.viewport')
  const frame = pane.querySelector('.viewer-frame')
  const loading = viewer.querySelector('.viewer-loading')
  const error = pane.querySelector('.screen-error, .photo-error')
  const retry = error.querySelector('button')
  const title = viewer.querySelector('h2')
  const heading = viewer.querySelector('.viewer-heading')
  const toggle = viewer.querySelector('.caption-toggle')
  const description = viewer.querySelector('#screen-description')
  const counter = viewer.querySelector('.screen-count, .position')
  const previous = viewer.querySelector('.prev-screen, .previous')
  const next = viewer.querySelector('.next-screen, .following')
  const smaller = viewer.querySelector('.zoom-out')
  const larger = viewer.querySelector('.zoom')
  const fit = viewer.querySelector('.fit')
  const scale = viewer.querySelector('output')
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  const maxZoom = 4
  let opener, pending, loadingTimer, drag, touch, openerPosition
  let index = 0
  let zoom = 1
  let width, height

  previous.hidden = next.hidden = links.length < 2
  function size() {
    const unit = Math.min(1, pane.offsetWidth / width, pane.offsetHeight / height)
    frame.style.width = Math.floor(width * unit * zoom) + 'px'
    frame.style.height = Math.floor(height * unit * zoom) + 'px'
  }

  function setZoom(value, point) {
    if (!viewer.open || frame.hidden || !width) return
    const target = Math.max(1, Math.min(value, maxZoom))
    if (zoom === target) return
    frame.getAnimations().forEach(a => a.cancel())
    const before = frame.getBoundingClientRect()
    const box = pane.getBoundingClientRect()
    // Anchor the same detail under the pointer, or in the centre for buttons.
    const x = point?.clientX ?? box.left + box.width / 2
    const y = point?.clientY ?? box.top + box.height / 2
    zoom = target
    controls()
    size()
    const after = frame.getBoundingClientRect()
    pane.scrollLeft += after.left + (x - before.left) * after.width / before.width - x
    pane.scrollTop += after.top + (y - before.top) * after.height / before.height - y
    if (motion.matches) {
      const end = frame.getBoundingClientRect()
      const dx = before.left - end.left
      const dy = before.top - end.top
      frame.animate([
        {transform: `translate(${dx}px,${dy}px) scale(${before.width / end.width})`},
        {transform: 'none'}
      ], {duration: 200, easing: 'cubic-bezier(.2,.72,.24,1)'})
    }
  }
  function controls() {
    viewer.classList.toggle('zoomed', zoom > 1)
    scale.value = zoom + '×'
    const focused = document.activeElement
    fit.disabled = smaller.disabled = zoom === 1 || frame.hidden
    larger.disabled = zoom === maxZoom || frame.hidden
    pane.tabIndex = zoom > 1 ? 0 : -1
    if (focused?.disabled) {
      const navigation = next.hidden ? viewer.querySelector('.viewer-close') : next
      const fallback = frame.hidden ? navigation : larger.disabled ? smaller : larger
      fallback.focus({preventScroll: true})
    }
  }

  function prepareFrame(image) {
    width = image.naturalWidth
    height = image.naturalHeight
    // Photographs always use the complete frame, including at screen-export dimensions.
    if (photo) return
    // Two export templates include a 2px outline. Older ones also have an
    // asymmetric drop shadow (8px on the sides, 4px above and 12px below).
    const shadow = ['796x1704','1120x1824','1128x822','1128x754','2376x432',
      '2896x1836','2896x1774'].includes(width + 'x' + height)
    const outlined = shadow || width === 780 || (width === 2880 && height !== 1920)
    frame.style.setProperty('--artwork', `url("${image.src}")`)
    frame.style.backgroundSize = ''
    if (outlined) {
      const inset = shadow ? 11 : 3
      const corner = shadow ? 46 : 36
      width -= inset * 2
      height -= inset * 2
      image.className = 'outlined'
      image.style.setProperty('--cx', 100 * corner / image.naturalWidth + '%')
      image.style.setProperty('--cy', 100 * corner / image.naturalHeight + '%')
      image.style.width = 100 * image.naturalWidth / width + '%'
      image.style.height = 100 * image.naturalHeight / height + '%'
      image.style.left = -100 * inset / width + '%'
      image.style.top = -100 * (shadow ? 7 : inset) / height + '%'
      frame.style.backgroundSize = `${100 * image.naturalWidth / (width - 32)}% ${100 * image.naturalHeight / (height - 32)}%`
    }
  }

  function caption(link) {
    title.textContent = link.querySelector('img').alt
    if (description) description.textContent = link.dataset.caption
    heading.scrollTop = 0
  }

  function fitCaption() {
    if (!viewer.open) return
    // Measure the full caption first. Only offer a disclosure if it would scroll.
    if (toggle) {
      toggle.hidden = true
      toggle.setAttribute('aria-expanded','false')
      toggle.setAttribute('aria-label',showDetails)
      toggle.hidden = heading.scrollHeight <= heading.clientHeight + 1
    }
    heading.tabIndex = heading.scrollHeight > heading.clientHeight ? 0 : -1
  }

  toggle?.addEventListener('click', () => {
    const expanded = toggle.getAttribute('aria-expanded') !== 'true'
    toggle.setAttribute('aria-expanded', String(expanded))
    toggle.setAttribute('aria-label', expanded ? hideDetails : showDetails)
    heading.tabIndex = heading.scrollHeight > heading.clientHeight ? 0 : -1
    heading.scrollTop = 0
  })

  function clearLoading() {
    clearTimeout(loadingTimer)
    loading.textContent = ''
    pane.removeAttribute('aria-busy')
  }

  async function show(position, swipe = 0) {
    index = (position + links.length) % links.length
    // All slides share one history entry. Forward restores the last slide.
    const state = history.state
    if (state?.viewer && state.viewer.index !== index) {
      history.replaceState({...state, viewer: {...state.viewer, index}}, '')
    }
    const link = links[index]
    // Cloning a responsive preview can carry its pixel density over to the original.
    const preview = link.querySelector('img')
    const image = new Image(Number(preview.getAttribute('width')), Number(preview.getAttribute('height')))
    image.alt = preview.alt
    image.src = link.href
    image.draggable = false
    const retrying = document.activeElement === retry
    // The retry button disappears during the request. Keep focus in the image area.
    if (retrying) pane.focus({preventScroll:true})
    error.hidden = true
    clearLoading()
    pending = image
    pane.setAttribute('aria-busy', 'true')
    loadingTimer = setTimeout(() => {
      loading.textContent = english
        ? `Loading ${photo ? 'photo' : 'screen'} ${index + 1} of ${links.length}…`
        : `Загрузка ${photo ? 'фото' : 'макета'} ${index + 1} из ${links.length}…`
    }, 220)
    const loaded = await image.decode().then(() => true, () => false)
    // A newer selection or a closed viewer supersedes an unfinished decode.
    if (pending !== image || !viewer.open) return
    clearLoading()
    frame.getAnimations().forEach(a => a.cancel())
    frame.hidden = !loaded
    error.hidden = !frame.hidden
    caption(link)
    counter.textContent = (index + 1) + ' / ' + links.length
    fitCaption()
    drag = null
    resetSwipe()
    zoom = 1
    controls()
    if (retrying && document.activeElement === pane) {
      (loaded ? larger : retry).focus({preventScroll:true})
    }
    if (frame.hidden) return

    prepareFrame(image)
    frame.replaceChildren(image)
    size()
    pane.scrollTo(0, 0)
    if (motion.matches) frame.animate([
      {opacity: 0, transform: swipe ? `translateX(${swipe * 28}px)` : 'translateY(6px)'},
      {opacity: 1, transform: 'none'}
    ], {duration: 180, easing: 'ease-out'})
  }

  // Keep the original thumbnail in place if the page reflows during rotation.
  function thumbnailCenter(link) {
    const rect = link.getBoundingClientRect()
    return rect.top + rect.height / 2
  }

  function openViewer({origin, index: position, center}) {
    opener = links[origin]
    openerPosition = center
    frame.replaceChildren()
    frame.hidden = true
    width = height = 0
    zoom = 1
    controls()
    error.hidden = true
    counter.textContent = (position + 1) + ' / ' + links.length
    caption(links[position])
    viewer.showModal()
    show(position)
  }

  links.forEach((link, i) => link.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const entry = {origin: i, index: i, center: thumbnailCenter(link) / innerHeight}
    history.pushState({...history.state, viewer: entry}, '')
    openViewer(entry)
  }))

  function syncViewer() {
    const entry = history.state?.viewer
    if (entry && links[entry.origin] && links[entry.index]) {
      if (!viewer.open) openViewer(entry)
    } else if (viewer.open) {
      viewer.close()
    }
  }
  window.addEventListener('popstate', syncViewer)
  window.addEventListener('pageshow', syncViewer)

  previous.addEventListener('click', () => show(index - 1))
  next.addEventListener('click', () => show(index + 1))
  retry.addEventListener('click', () => show(index))
  larger.addEventListener('click', () => setZoom(zoom + 1))
  smaller.addEventListener('click', () => setZoom(zoom - 1))
  fit.addEventListener('click', () => setZoom(1))
  viewer.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === '+' || event.key === '=') setZoom(zoom + 1)
    else if (event.key === '-') setZoom(zoom - 1)
    else if (event.key === '0') setZoom(1)
    else if (links.length < 2 || (event.target === pane && zoom > 1)) return
    else if (event.key === 'ArrowLeft') show(index - 1)
    else if (event.key === 'ArrowRight') show(index + 1)
    else return
    event.preventDefault()
  })

  // A trackpad sends a stream of smaller wheel events, including momentum.
  // Consume one gesture per screen and leave native scrolling intact at 2–4×.
  let lastWheel = 0
  let distance = 0
  let turned = false
  viewer.addEventListener('wheel', event => {
    if (heading.contains(event.target) && heading.scrollHeight > heading.clientHeight) return
    if (error.contains(event.target) && error.scrollHeight > error.clientHeight) return
    if (event.ctrlKey || event.metaKey || event.altKey || zoom > 1 || links.length < 2) return
    const {deltaMode, deltaX, deltaY, timeStamp} = event
    const delta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY
    if (!delta) return
    event.preventDefault()
    if (timeStamp - lastWheel > 180 || distance * delta < 0) {
      distance = 0
      turned = false
    }
    lastWheel = timeStamp
    if (turned) return
    distance += delta
    if (deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(distance) < 32) return
    turned = true
    show(index + Math.sign(distance))
  }, {passive: false})

  // A drag moves an enlarged screen. A tap toggles between fit and detail.
  frame.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.pointerType === 'touch') return
    drag = {x: event.clientX, y: event.clientY, left: pane.scrollLeft, top: pane.scrollTop}
    frame.setPointerCapture(event.pointerId)
  })
  frame.addEventListener('pointermove', event => {
    if (!drag || !frame.hasPointerCapture(event.pointerId)) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (Math.hypot(dx,dy) > 4) drag.moved = true
    if (zoom > 1 && drag.moved) pane.scrollTo(drag.left - dx, drag.top - dy)
  })
  frame.addEventListener('pointercancel', () => { drag = null })
  frame.addEventListener('click', event => {
    if (!drag?.moved) setZoom(zoom === 1 ? 2 : 1, event)
    drag = null
  })
  function resetSwipe() {
    touch = null
    frame.style.translate = ''
  }
  pane.addEventListener('touchstart', event => {
    resetSwipe()
    if (zoom === 1 && event.touches.length === 1 && links.length > 1) {
      const {clientX, clientY} = event.touches[0]
      touch = {clientX, clientY, start: event.timeStamp}
    }
  }, {passive: true})
  pane.addEventListener('touchmove', event => {
    if (!touch || !motion.matches) return
    const dx = event.touches[0].clientX - touch.clientX
    const dy = event.touches[0].clientY - touch.clientY
    if (Math.abs(dx) > Math.abs(dy)) frame.style.translate = Math.max(-56, Math.min(56, dx * .4)) + 'px'
  }, {passive: true})
  pane.addEventListener('touchcancel', resetSwipe)
  pane.addEventListener('touchend', event => {
    if (!touch) return
    const dx = event.changedTouches[0].clientX - touch.clientX
    const dy = event.changedTouches[0].clientY - touch.clientY
    const tap = Math.hypot(dx,dy) < 8 && event.timeStamp - touch.start < 400
    touch = null
    if (Math.abs(dx) >= 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      if (event.cancelable) event.preventDefault()
      const direction = dx < 0 ? 1 : -1
      show(index + direction, direction)
      return
    }
    const offset = frame.style.translate
    resetSwipe()
    if (tap && event.cancelable && frame.contains(event.target)) {
      // A fast tap after a swipe may not produce a compatibility click.
      event.preventDefault()
      setZoom(2, event.changedTouches[0])
    } else if (offset && motion.matches) {
      frame.animate([{translate: offset}, {translate: '0px'}], {duration: 130, easing: 'ease-out'})
    }
  }, {passive: false})
  // Close through the same history traversal as Back. This lets the browser
  // restore its scroll position before we realign a thumbnail after rotation.
  function requestClose(event) {
    if (!history.state?.viewer) return viewer.close()
    event.preventDefault()
    history.back()
  }
  viewer.addEventListener('cancel', requestClose)
  viewer.addEventListener('submit', requestClose)
  viewer.addEventListener('click', event => {
    if (event.target === pane || event.target === viewer) requestClose(event)
  })
  viewer.addEventListener('close', () => {
    if (viewer.open) return
    pending = drag = null
    clearLoading()
    resetSwipe()
    distance = 0
    turned = false
    opener?.focus({preventScroll: true})
    if (opener) {
      const shift = thumbnailCenter(opener) - openerPosition * innerHeight
      if (Math.abs(shift) >= 1) window.scrollBy({top: shift, behavior: 'instant'})
    }
  })
  new ResizeObserver(fitCaption).observe(viewer)
  // A disclosure or a font-size change can resize the pane without a window resize.
  new ResizeObserver(() => {
    if (!viewer.open) return
    if (toggle?.hidden && heading.scrollHeight > heading.clientHeight + 1) fitCaption()
    if (width && !frame.hidden) size()
  }).observe(pane)
}
