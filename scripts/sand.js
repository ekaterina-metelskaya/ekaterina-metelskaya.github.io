// The original collage stays underneath, including when motion or WebGL is unavailable.
(() => {
  const canvas = document.querySelector('.dune canvas')
  const scriptURL = document.currentScript.src
  const surface = new Image()
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')
  const pinned = new URLSearchParams(location.search).get('t')
  const frozen = pinned !== null && Number.isFinite(+pinned)
  let visible = false
  let gl, render, request, lastTime
  let seconds = frozen ? Math.max(0, +pinned) : 0

  function loadTexture() {
    if (location.protocol !== 'file:') {
      surface.src = canvas.dataset.surface
      return
    }
    // A script can supply the same bytes locally without tainting the WebGL canvas.
    const local = document.createElement('script')
    local.src = new URL('dune-surface.js', scriptURL).href
    local.onload = () => {
      surface.src = local.dataset.surface
      local.remove()
    }
    document.head.append(local)
  }

  function animate(now) {
    // Skip redundant draws on high-refresh displays.
    if (lastTime === undefined || now - lastTime >= 15) {
      if (lastTime !== undefined) seconds += Math.min((now - lastTime) / 1000, .05)
      lastTime = now
      render(seconds)
    }
    request = requestAnimationFrame(animate)
  }

  function update() {
    cancelAnimationFrame(request)
    lastTime = undefined
    if (!visible || document.hidden || !motion.matches) return
    if (!gl) {
      gl = canvas.getContext('webgl2', {antialias: false, depth: false, powerPreference: 'low-power'})
      if (gl) loadTexture()
      return
    }
    if (!surface.naturalWidth || gl.isContextLost()) return
    render ??= sandRenderer(gl, surface)
    if (!render) return
    if (frozen) render(seconds)
    else request = requestAnimationFrame(animate)
  }

  surface.addEventListener('load', update)
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    update()
  })
  observer.observe(canvas)
  motion.addEventListener('change', update)
  document.addEventListener('visibilitychange', update)
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    cancelAnimationFrame(request)
    render = null
  })
  canvas.addEventListener('webglcontextrestored', update)
})()

function sandRenderer(gl, surface) {
  // The mesh and the grains share one height field, in dune.png coordinates.
  // Viewed at an angle, the changing height moves the silhouette and the slip face.
  const terrain = `#version 300 es
    uniform float time;
    const vec2 origin = vec2(193,122), span = vec2(437,370);

    float envelope(vec2 p) {
      vec2 edge = min(p - origin, origin + span - p);
      float strip = (1. - smoothstep(277., 392., p.x)) * (1. - smoothstep(401., 475., p.y));
      return smoothstep(5., 110., edge.x) * smoothstep(5., 68., edge.y) * (1. - strip);
    }

    float bell(float x) { return exp(-x * x); }

    // Uneven gusts. Each has a short onset and a longer tail.
    float gust(float t) {
      float cycle = t / 4.6;
      float seed = fract(floor(cycle) * .618034 + .31);
      float age = fract(cycle) * 4.6 - 1.25 * seed;
      float pulse = smoothstep(0., .65, age) * (1. - smoothstep(.74, 3.25, age));
      return pulse * (.55 + .45 * fract(seed * 7.7));
    }

    // A slip on the steeper face travels downhill after the lip sheds sand.
    float release(vec2 p) {
      float drop = p.y - 200.;
      float elapsed = .69 + (615. - p.x) * .006 + drop * (.029 - .000057 * drop);
      float channel = p.x + .75 * p.y;
      return mix(gust(time - elapsed - 1.3), gust(time - elapsed),
                 smoothstep(675., 742., channel));
    }

    float lip(vec2 p) {
      return bell((p.y - 218. + .45 * (p.x - 458.)) / 61.);
    }

    float migration() { return 1. - exp(-.14 * time); }

    float heightAt(vec2 p) {
      // The wind wears down the exposed shoulder and builds up the lee side.
      // The base stays put. Later slips affect only small pockets of the face.
      float x = p.x - 458.;
      float lee = bell((x + 68.) / 65.);
      float shoulder = bell((x - 34.) / 54.);
      float ridge = 5.2 * migration() * (lee - .87 * shoulder);
      ridge -= 1.55 * gust(time - .35) * shoulder + 1.1 * gust(time - 1.7) * lee;
      float channel = p.x + .75 * p.y - 737.;
      float slump = bell((p.y - 300.) / 74.) * release(p);
      float shift = .95 * bell((channel + 28.) / 32.) - 1.2 * bell(channel / 23.);
      return (ridge * lip(p) + slump * shift) * envelope(p);
    }

    vec4 project(vec2 p, float height) {
      float drift = 7. * migration() * lip(p) * envelope(p);
      vec2 uv = (p - vec2(drift, height) - origin) / span;
      return vec4(uv * vec2(2,-2) + vec2(-1,1), 0., 1.);
    }
  `
  function program(vertex, fragment) {
    const result = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, terrain + vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const stage = gl.createShader(type)
      gl.shaderSource(stage, source)
      gl.compileShader(stage)
      gl.attachShader(result, stage)
      gl.deleteShader(stage)
    }
    gl.linkProgram(result)
    if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
      console.warn('Sand shader:', gl.getProgramInfoLog(result))
      gl.deleteProgram(result)
      return null
    }
    const clock = gl.getUniformLocation(result, 'time')
    return seconds => {
      gl.useProgram(result)
      gl.uniform1f(clock, seconds)
    }
  }

  const columns = 104, rows = 88
  const mesh = program(`
    const int columns = ${columns}, rows = ${rows};
    out vec2 uv;
    out float light;
    out float coverage;
    out float activity;
    void main() {
      uv = vec2(gl_VertexID % (columns+1), gl_VertexID / (columns+1)) / vec2(columns,rows);
      vec2 p = origin + span * uv;
      float h = heightAt(p);
      vec2 gradient = vec2(heightAt(p + vec2(2,0)) - h, heightAt(p + vec2(0,2)) - h) * .5;
      vec3 normal = normalize(vec3(-gradient, 1.));
      vec3 sun = normalize(vec3(.55, -.85, .74));
      float horizon = 218. - .45 * (p.x - 458.) - .11 * max(0., p.x - 469.);
      light = (dot(normal, sun) - sun.z) * smoothstep(-3., 22., p.y - horizon);
      coverage = smoothstep(0., .065, envelope(p));
      activity = release(p);
      gl_Position = project(p, h);
    }
  `, `#version 300 es
    precision highp float;
    uniform sampler2D albedo;
    uniform float time;
    in vec2 uv;
    in float light;
    in float coverage;
    in float activity;
    out vec4 pixel;

    // Continuous sand texture in coordinates along and across the flow.
    // Neighbouring samples travel together without a looping crossfade.
    float noiseAt(vec2 p) {
      vec2 cell = floor(p);
      vec2 f = smoothstep(vec2(0.), vec2(1.), fract(p));
      vec4 n = cell.x + cell.y * 131. + vec4(0., 1., 131., 132.);
      n = fract(n * .1031);
      n *= n + 33.33;
      n = fract(n * (n + n));
      vec2 row = mix(n.xz, n.yw, f.x);
      return mix(row.x, row.y, f.y) - .5;
    }

    // The source contains a dense spray halfway down the face. Sample the
    // shading along the curved slope so that spray doesn't stay in one spot.
    vec3 slopeColor(vec2 p, float x, float dx) {
      float dy = -dx * (.51 + .00135 * (2. * x + dx));
      return textureLod(albedo, (p + vec2(dx, dy)) / vec2(437,370), 2.8).rgb;
    }

    void main() {
      vec2 p = uv * vec2(437,370);
      float x = p.x - 157.;
      float crosswind = p.y - (286. - .51 * x - .00135 * x * x);
      vec2 bed = vec2((p.x - 214.) / 195., crosswind / 83.);
      float flow = (1. - smoothstep(.14, 1.23, dot(bed,bed))) * smoothstep(84., 123., p.y);
      flow *= 1. - smoothstep(244., 327., p.y);
      vec3 color = textureLod(albedo, uv, 0.).rgb;
      // Stay above the sharp ridge of the foreground dune.
      float clearance = 330. - .36 * (p.x - 200.) - p.y;
      vec2 patchUV = vec2((p.x - 224.) / 201., (p.y - 249. + .28 * (p.x - 224.)) / 113.);
      float slope = (1. - smoothstep(.16, 1.12, dot(patchUV, patchUV)))
                  * smoothstep(10., 45., clearance);
      if (flow > 0. || slope > 0.) {
        // Log spacing slows the stream as the slope flattens near the foot.
        float along = 255. * log(.30 + p.x / 250.) - .47 * crosswind;
        vec2 stream = vec2(along + time * 31., crosswind * .84);
        float fine = noiseAt(stream);
        float coarse = noiseAt((stream + vec2(time * 6., 0.)) * .46);
        vec3 sand = vec3(1., .87, .83) * (.26 * fine + .16 * coarse);
        vec3 base = textureLod(albedo, uv, 1.9).rgb;
        float carried = .36 + .55 * activity;
        vec3 grains = mix(.7 * (color - base), sand, carried);
        color = mix(color, base + grains, flow);
        if (slope > 0.) {
          vec3 shade = .30 * slopeColor(p, x, 0.)
                     + .23 * (slopeColor(p, x, -10.) + slopeColor(p, x, 10.))
                     + .12 * (slopeColor(p, x, -20.) + slopeColor(p, x, 20.));
          // Keep a continuous fine grain as the larger particles settle.
          float density = (.27 + .38 * flow) * (.82 + .32 * activity);
          color = mix(color, shade + sand * density, slope);
        }
      }
      color *= exp2(light);
      pixel = vec4(color, coverage);
    }
  `)

  const particles = program(`
    out vec4 grain;
    out vec2 crossSlope;

    // Stable particle seeds. Only the clock advances, not the random field.
    vec4 seeds(uint id) {
      uvec4 x = id * 4u + uvec4(43, 44, 45, 46);
      x = (x ^ (x >> 16)) * 0x7feb352du;
      x = (x ^ (x >> 15)) * 0x846ca68bu;
      return vec4(x ^ (x >> 16)) / 4294967296.;
    }

    void main() {
      vec4 a = seeds(uint(gl_VertexID));
      vec4 b = seeds(uint(gl_VertexID) + 60000u);
      // Cubic paths in dune.png coordinates, from the lip down to the base.
      vec2 start = vec2(615,200), c1 = vec2(540,250);
      vec2 c2 = vec2(511,393), end = vec2(221,453);
      float spread = 1., speed = .15, light = .92, delay = .35;
      if (a.x < .27) {
        start = vec2(517,208); c1 = vec2(450,259);
        c2 = vec2(466,372); end = vec2(209,442);
        spread = 1.1; speed = .158; light = .58; delay = 2.6;
      } else if (a.x < .38) {
        start = vec2(644,345); c1 = vec2(520,405);
        c2 = vec2(350,441); end = vec2(199,505);
        spread = .48; speed = .106; light = .32; delay = 1.95;
      } else if (a.x < .53) {
        start = vec2(636,194); c1 = vec2(554,211);
        c2 = vec2(495,201); end = vec2(378,251);
        spread = .26; speed = .32; light = .72; delay = 0.;
      }

      float rate = speed * mix(.86, 1.14, a.y);
      float age = fract(a.z + time * rate);
      float t = age * (.81 + .19 * age);
      vec2 ab = mix(start, c1, t), bc = mix(c1, c2, t), cd = mix(c2, end, t);
      vec2 left = mix(ab, bc, t), right = mix(bc, cd, t);
      vec2 p = mix(left, right, t);
      vec2 tangent = normalize(right - left);
      vec2 normal = vec2(-tangent.y, tangent.x);

      // Keep the strength of the gust at takeoff throughout a grain's flight.
      float born = time - age / rate;
      float lane = (b.x + b.y + b.z - 1.5) * 2.;
      float wind = gust(born - delay + .32 * lane);
      float width = spread * (6. + 24. * t);
      p += normal * lane * width;

      // Short ballistic hops, with the longest hops along the exposed crest.
      float hop = fract(age * (16. + 17. * b.x) + b.z);
      float lift = (1. - spread * .67) * (1. + 5. * b.w) * (.48 + wind);
      p.y -= lift * 4. * hop * (1. - hop);

      float settle = .62 + .31 * b.y;
      float fade = smoothstep(0., .13, age) * (1. - smoothstep(settle - .27, settle, age));
      fade *= smoothstep(266., 397., p.x) * (1. - smoothstep(606., 628., p.x));
      fade *= 1. - smoothstep(308., 398., p.y);

      float sun = .62 - abs(lane) * .12 + (b.w - .5) * .77;
      sun = mix(sun, .85, 1. - smoothstep(201., 230., p.y));
      vec3 color = mix(vec3(.19,.016,.43), vec3(.69,.23,1.), smoothstep(.08,.56,sun));
      color = mix(color, vec3(1.,.88,1.), smoothstep(.56,.98,sun));
      float size = mix(1.3, 3.05, a.w);
      float alpha = (.14 + .40 * wind) * fade * light * mix(.27, 1., smoothstep(207., 242., p.y));
      crossSlope = normal * (1.1 + .55 * t);
      grain = vec4(color, alpha);
      gl_PointSize = size * 1.5;
      gl_Position = project(p, heightAt(p));
    }`, `#version 300 es
    precision mediump float;
    in vec4 grain;
    in vec2 crossSlope;
    out vec4 pixel;
    void main() {
      vec2 q = gl_PointCoord * 2. - 1.;
      float across = dot(q, crossSlope);
      float mask = max(0., 1. - dot(q,q) - across * across);
      pixel = vec4(grain.rgb, grain.a * mask);
    }`)
  if (!mesh || !particles) return null
  const indices = new Uint16Array(columns * rows * 6)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const a = y * (columns + 1) + x
      const b = a + columns + 1
      indices.set([a, b, a + 1, b, b + 1, a + 1], (y * columns + x) * 6)
    }
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, surface)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.enable(gl.BLEND)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  return seconds => {
    gl.clear(gl.COLOR_BUFFER_BIT)
    mesh(seconds)
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0)
    particles(seconds)
    gl.drawArrays(gl.POINTS, 0, 16400)
  }
}
