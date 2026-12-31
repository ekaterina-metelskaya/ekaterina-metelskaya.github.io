(() => {
  // A static host can serve the same 404.html under both / and /en/.
  const template = document.getElementById('english-error')
  const base = new URL(document.baseURI)
  const path = location.pathname.slice(base.pathname.length)
  if (template && location.protocol !== 'file:' && /^en(\/|$)/.test(path)) {
    document.documentElement.lang = 'en'
    document.title = template.dataset.title
    document.body.replaceChildren(template.content)
  } else {
    template?.remove()
  }

  // Relative fragments should stay on the missing URL despite the document base.
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    link.href = new URL(link.getAttribute('href'), location.href).href
  }
  if (location.protocol !== 'file:' && !/^(en\/)?404\.html$/.test(path)) {
    const label = document.querySelector('[data-path]')
    let address = location.pathname
    try { address = decodeURI(address) } catch { /* Leave incomplete escape sequences as typed. */ }
    label.textContent = address
    label.title = address
    label.hidden = false
  }

  const slider = document.querySelector('.cable')
  const scene = slider.parentElement
  const lift = scene.querySelector('.lift')
  const wheels = scene.querySelector('.rollers')
  const cabin = scene.querySelector('.cabin')
  const toggle = scene.querySelector('.ride-toggle')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
  let position = slider.valueAsNumber
  let target = position
  let playing = !reduced.matches
  let visible = false, seeking = false, held = false
  let angle = 0, swing = 0, speed = 0, lastTime, animation, resumeTimer
  slider.hidden = toggle.hidden = false

  function draw() {
    // Rotate the rollers along the cable tangent, leaving the cabin hanging freely.
    const t = position / 100
    lift.setAttribute('transform', 'translate(' + 800 * t + ' ' + (246 - 164*t - 48*t*t) + ')')
    wheels.setAttribute('transform', 'rotate(' + Math.atan((-164 - 96*t) / 800) * 180 / Math.PI + ')')
    cabin.setAttribute('transform', 'rotate(' + angle + ')')
  }

  function tick(time) {
    const dt = clamp((time - lastTime) / 1000, 0, .04)
    // Ease away from rest, including after someone manually moves the cabin.
    const cruise = -110 / 12
    const nextSpeed = seeking ? clamp((target - position) * 12, -100, 100)
      : cruise + (speed - cruise) * Math.exp(-3 * dt)
    // A damped pendulum responds to acceleration, not to the inclination of the wire.
    swing += clamp((nextSpeed - speed) * .9, -60, 60) - (100 * angle + 11 * swing) * dt
    speed = nextSpeed
    position += speed * dt
    angle = clamp(angle + swing * dt, -9, 9)
    if (!seeking) {
      // Allow the entire car to clear the left edge even at its largest mobile scale.
      if (position <= -5) position += 110
      const value = clamp(Math.round(position), 0, 100)
      if (slider.valueAsNumber !== value) slider.value = value
    } else if (Math.abs(speed) + Math.abs(angle) + Math.abs(swing) < .08) {
      position = target
      speed = angle = swing = 0
      seeking = false
    }
    draw()
    animation = null
    schedule(time)
  }

  function schedule(time = performance.now()) {
    const run = visible && !document.hidden && (seeking || (playing && !held))
    if (run && !animation) {
      lastTime = time
      animation = requestAnimationFrame(tick)
    } else if (!run && animation) {
      cancelAnimationFrame(animation)
      animation = null
    }
  }

  function playback(on) {
    playing = on
    clearTimeout(resumeTimer)
    held = seeking = false
    speed = angle = swing = 0
    toggle.toggleAttribute('data-playing', playing)
    toggle.title = playing ? toggle.dataset.pause : toggle.dataset.play
    toggle.setAttribute('aria-label', toggle.title)
    draw()
    schedule()
  }

  toggle.addEventListener('click', () => playback(!playing))
  reduced.addEventListener('change', () => {
    if (reduced.matches) slider.value = position = 50
    playback(!reduced.matches)
  })
  document.addEventListener('visibilitychange', () => schedule())
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    schedule()
  }).observe(scene)

  // Give people time to inspect their chosen position before resuming the ride.
  function hold() {
    clearTimeout(resumeTimer)
    held = true
    schedule()
  }
  function release(delay = 1600) {
    clearTimeout(resumeTimer)
    resumeTimer = setTimeout(() => {
      held = false
      schedule()
    }, delay)
  }
  function move() {
    target = slider.valueAsNumber
    seeking = !reduced.matches
    if (!seeking) {
      position = target
      draw()
    }
    schedule()
  }
  slider.addEventListener('input', () => {
    hold()
    move()
    release()
  })

  // Keep vertical scrolling native. A tap or horizontal drag moves the car.
  let start
  function point(event) {
    const rect = scene.getBoundingClientRect()
    slider.value = (event.clientX - rect.left) / rect.width * 100
    move()
  }
  scene.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || toggle.contains(event.target)) return
    event.preventDefault()
    scene.setPointerCapture(event.pointerId)
    start = event.clientX
    slider.focus({preventScroll: true})
    hold()
  })
  scene.addEventListener('pointermove', event => {
    if (scene.hasPointerCapture(event.pointerId) && Math.abs(event.clientX - start) > 3) point(event)
  })
  scene.addEventListener('pointerup', event => {
    if (scene.hasPointerCapture(event.pointerId)) point(event)
  })
  scene.addEventListener('lostpointercapture', event => {
    if (event.target === scene) release()
  })
  playback(playing)
  // Let the central composition register before the first departure.
  if (playing) {
    hold()
    release(650)
  }

  // Undo an internal navigation without intercepting the slider's keyboard input.
  const internal = document.referrer && new URL(document.referrer).origin === location.origin
  document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.code !== 'KeyZ') return
    if (event.repeat || event.defaultPrevented || event.target.closest('input, textarea, [contenteditable], dialog')) return
    event.preventDefault()
    if (internal && history.length > 1) history.back()
    else location.href = document.querySelector('.missing-home').href
  })
})()
