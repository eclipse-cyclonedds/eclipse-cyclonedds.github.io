/* The arrow button moves on to the next section, and leaves once the last one is reached. */
(function () {
  var button = document.getElementById('cy-next');
  var sections = Array.prototype.slice.call(document.querySelectorAll('#cy > [data-scene]'));
  var goal = 0, clicked = 0;

  /* The scroll position that centres a section's content, or starts it below the navbar if it is tall. */
  function stop(section) {
    var style = getComputedStyle(section), above = parseFloat(style.paddingTop);
    var content = section.offsetHeight - above - parseFloat(style.paddingBottom);
    var y = section.getBoundingClientRect().top + window.scrollY + above - Math.max(96, (window.innerHeight - content) / 2);
    return Math.min(y, document.documentElement.scrollHeight - window.innerHeight);
  }
  function next(from) {
    for (var i = 1; i < sections.length; i++) {
      var y = stop(sections[i]);
      if (y <= from + 8) continue;
      /* First show the rest of the current section if it is taller than the screen. */
      var current = sections[i - 1], end = current.getBoundingClientRect().bottom + window.scrollY - parseFloat(getComputedStyle(current).paddingBottom);
      var rest = end - from - window.innerHeight;
      return rest > 8 ? Math.min(y, from + rest + 96, from + window.innerHeight * .8) : y;
    }
    return null;
  }
  function update() { button.classList.toggle('is-done', next(window.scrollY) === null); }

  button.addEventListener('click', function () {
    /* A quick second click continues from where the first one is still heading. */
    var target = next(Date.now() - clicked < 900 ? Math.max(goal, window.scrollY) : window.scrollY);
    if (target === null) return;
    goal = target;
    clicked = Date.now();
    window.scrollTo(0, target);
  });
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  /* Whoever swipes does not need the button, and on a phone it would cover some text. */
  window.addEventListener('touchmove', function () { button.hidden = true; }, { passive: true, once: true });
  button.hidden = false;
  update();
}());

/* The cyclone is a few thousand light streaks drawn with WebGL. Each section of the page describes a
   shape for them (a funnel, or six curves pinned to elements of that section); scrolling moves every
   streak from one shape to the next. Positions are worked out on the GPU. */
(function () {
  var root = document.getElementById('cy');
  var canvas = document.getElementById('cy-canvas');
  var gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'low-power' });

  var STRANDS = 6;
  var small = window.matchMedia('(max-width: 767.98px)');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  var vertexSource = [
    'precision highp float;',
    'attribute vec4 seed;',       // four random numbers per streak
    'attribute vec2 extra;',      // another random number, and 0 for the head or 1 for the tail
    'uniform vec2 view; uniform float time, blend, still, points, dpr;',
    'uniform vec4 shapeA, shapeB;',   // funnel: centre x, tip y, height, radius
    'uniform vec4 styleA, styleB;',   // is funnel, stream width, brightness, streak length
    'uniform vec2 pathA[24], pathB[24];',
    'varying vec3 tint;',
    'const float TAU = 6.2831853;',

    'vec4 funnel(vec4 s, vec4 style) {',
    '  float climb = fract(seed.x + time * .018 * (.5 + seed.z));',
    '  float h = pow(climb, .72);',
    '  float r = .012 + .30 * pow(h, 1.15) + .70 * pow(h, 4.2);',
    '  bool band = seed.w < .55;',
    '  float wall = band ? 1. : .55 + .6 * seed.z;',
    '  float arm = floor(seed.y * 3.) / 3. * TAU;',
    '  float spread = band ? (fract(seed.y * 3.) - .5) * 1.1 * fract(seed.w * 37.) : seed.y * TAU;',
    '  float spin = time * (.35 + .5 * (1. - h)) ;',
    '  float angle = (band ? arm - h * 8.5 : 0.) + spread + spin - extra.y * style.w * (.10 + .16 * seed.z);',
    '  if (seed.w > .97) wall = 1.1 + .45 * seed.z;',
    '  float sway = sin(h * 4.2 + time * .45) * .05 * (1. - h) + sin(h * 9. - time * .3) * .012;',
    '  float depth = sin(angle);',
    '  vec2 p = vec2(s.x + s.w * (cos(angle) * r * wall + sway), s.y - s.z * h + s.w * r * wall * depth * .2);',
    '  float light = (band ? 1. : .42) * (.38 + .62 * smoothstep(-1., 1., depth));',
    '  light *= smoothstep(0., .03, climb) * smoothstep(1., .9, climb);',
    '  return vec4(p, light, band ? 1. : 0.);',
    '}',

    'vec4 curve(vec2 a, vec2 b, vec2 c, vec2 d, vec4 style) {',
    '  float along = fract(seed.x + time * .055 * (.6 + .8 * seed.z));',
    '  float t = max(0., along - extra.y * style.w * (.02 + .05 * extra.x));',
    '  float u = 1. - t;',
    '  vec2 p = u*u*u*a + 3.*u*u*t*b + 3.*u*t*t*c + t*t*t*d;',
    '  vec2 dir = 3.*u*u*(b-a) + 6.*u*t*(c-b) + 3.*t*t*(d-c);',
    '  vec2 side = normalize(vec2(-dir.y, dir.x) + 1e-4);',
    '  float o = seed.w * 2. - 1.;',
    '  float offset = o * o * o * style.y * (1. + .5 * sin(t * 7. + seed.z * TAU + time * .6));',
    '  p += side * offset;',
    '  float core = 1. - abs(o);',
    '  float light = (.3 + .7 * core) * smoothstep(0., .06, along) * smoothstep(1., .96, along);',
    '  return vec4(p, light, core);',
    '}',

    'void main() {',
    '  int k = int(min(floor(seed.y * 6.), 5.)) * 4;',
    '  vec4 a, b;',
    '  if (styleA.x > .5) a = funnel(shapeA, styleA); else a = curve(pathA[k], pathA[k + 1], pathA[k + 2], pathA[k + 3], styleA);',
    '  if (styleB.x > .5) b = funnel(shapeB, styleB); else b = curve(pathB[k], pathB[k + 1], pathB[k + 2], pathB[k + 3], styleB);',
    '  a.z *= styleA.z; b.z *= styleB.z;',
    '  float m = smoothstep(0., 1., clamp(blend * 1.7 - extra.x * .7, 0., 1.));',
    '  float inFlight = sin(m * 3.14159);',
    '  vec4 r = mix(a, b, m);',
    '  r.xy += vec2(cos(seed.z * TAU), sin(seed.z * TAU)) * inFlight * 90. * seed.w;',
    '  if (still > .5) { r = blend < .5 ? a : b; r.z *= abs(blend * 2. - 1.); }',   // reduced motion: fade instead of fly
    '  vec3 deep = vec3(.06, .22, .95), sky = vec3(.30, .74, 1.), violet = vec3(.50, .32, 1.), ember = vec3(1., .55, .25);',
    '  vec3 c = mix(deep, sky, clamp(r.w * .75 + (seed.z - .5) * .7, 0., 1.));',
    '  float rare = fract(extra.x * 57.);',
    '  if (rare > .90) c = violet;',
    '  if (rare > .985) c = ember * 1.5;',
    '  tint = c * r.z * (1. - extra.y);',
    '  gl_Position = vec4(r.x / view.x * 2. - 1., 1. - r.y / view.y * 2., 0., 1.);',
    '  gl_PointSize = 1.;',
    '  if (points > .5) {',
    '    gl_PointSize = dpr * (1.4 + 2.6 * seed.z * seed.z);',
    '  }',
    '}'
  ].join('\n');
  var fragmentSource = [
    'precision mediump float;',
    'uniform mediump float dotted; varying vec3 tint;',
    'void main() {',
    '  float f = 1.;',
    '  if (dotted > .5) f = smoothstep(.5, .0, length(gl_PointCoord - .5)) * 1.6;',
    '  gl_FragColor = vec4(tint * f, 1.);',
    '}'
  ].join('\n');

  function shader(type, source) {
    var s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  var program, uniforms, streaks, lines, dots;
  function buffer(numbers) {
    var b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(numbers), gl.STATIC_DRAW);
    return { buffer: b, count: numbers.length / 6 };
  }
  function drawBuffer(source, mode, count) {
    gl.bindBuffer(gl.ARRAY_BUFFER, source.buffer);
    [['seed', 4, 0], ['extra', 2, 16]].forEach(function (a) {
      var at = gl.getAttribLocation(program, a[0]);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, a[1], gl.FLOAT, false, 24, a[2]);
    });
    gl.drawArrays(mode, 0, count);
  }
  function setup() {
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vertexSource));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragmentSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);

    /* Every streak is a line from head to tail; the brighter ones also get a dot at the head. */
    streaks = small.matches ? 12000 : 32000;
    var lineData = [], dotData = [];
    for (var i = 0; i < streaks; i++) {
      var a = Math.random(), b = Math.random(), c = Math.random(), d = Math.random(), e = Math.random();
      lineData.push(a, b, c, d, e, 0, a, b, c, d, e, 1);
      if (c > .72) dotData.push(a, b, c, d, e, 0);
    }
    lines = buffer(lineData);
    dots = buffer(dotData);

    uniforms = {};
    ['view', 'time', 'blend', 'still', 'points', 'dpr', 'shapeA', 'shapeB', 'styleA', 'styleB', 'pathA', 'pathB', 'dotted']
      .forEach(function (name) { uniforms[name] = gl.getUniformLocation(program, name); });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(5 / 255, 12 / 255, 42 / 255, 1);
  }

  var width, height, ratio;
  function box(element) { return element.getBoundingClientRect(); }
  function all(section, selector) { return Array.prototype.slice.call(section.querySelectorAll(selector)); }
  function curves(make) {
    var out = [];
    for (var i = 0; i < STRANDS; i++) out = out.concat(make(i));
    return out;
  }

  /* One shape per section, in pixels of the current viewport. */
  var scenes = {
    cyclone: function (section) {
      var s = box(section), phone = small.matches;
      var tip = phone ? box(section.querySelector('.cy-hero-title')).top - 16 : s.bottom - 84;   // just above the arrow button
      var top = s.top + (phone ? 10 : s.height * .07);
      return { funnel: [width / 2, tip, tip - top, width * (phone ? .56 : .5)], style: [1, 0, .95, 1.5] };
    },
    fan: function (section) {
      var writer = box(section.querySelector('[data-writer]')), topic = box(section.querySelector('[data-topic]'));
      var readers = all(section, '[data-reader]').map(box);
      var pair = gl ? 5 : 0;   // two streams side by side, or one still line
      function middle(b) { return b.left + b.width / 2; }
      function down(x1, y1, x2, y2) { var bend = (y2 - y1) / 2; return [x1, y1, x1, y1 + bend, x2, y2 - bend, x2, y2]; }
      var top = small.matches ? writer.top - 70 : box(section).top + 20;
      return {
        path: curves(function (i) {
          if (i === 0) return down(small.matches ? middle(writer) : width / 2, top, middle(writer), writer.top + 10);
          if (i < 3) return down(middle(writer) + (i * 2 - 3) * pair, writer.bottom - 10, middle(topic) + (i * 2 - 3) * pair, topic.top + 10);
          return down(middle(topic) + (i - 4) * 24, topic.bottom - 10, middle(readers[i - 3]), readers[i - 3].top + 10);
        }),
        style: [0, small.matches ? 9 : 14, .34, 1]
      };
    },
    pour: function (section) {
      var s = box(section), t = box(section.querySelector('[data-target]'));
      return {
        path: curves(function (i) {
          var x = t.left + t.width * (i + .5) / STRANDS;
          if (small.matches) return [width + 30, t.top - 84 + i * 8, Math.max(width * .8, x + 20), t.top - 80 + i * 8, x, t.top - 50, x, t.top + 14];
          return [width + 30, s.top - 60 + i * 16, Math.max(width * .8, x + 30), s.top - 40 + i * 16, x, s.top, x, t.top + 14];
        }),
        style: [0, small.matches ? 5 : 16, .36, 1]
      };
    },
    columns: function (section) {
      var s = box(section), columns = all(section, '[data-column]').map(box);
      return {
        path: curves(function (i) {
          /* Even streams run down beside a column, odd ones lead into it from the screenshot above. */
          var c = columns[i >> 1], x = c.left, top = c.top - 40, bottom = c.bottom + 20;
          if (i % 2 === 0 || small.matches) return [x, top, x, top + (bottom - top) / 3, x, bottom - (bottom - top) / 3, x, bottom];
          var from = width * (.48 + .18 * (i >> 1)), start = s.top - 110, bend = (c.top - start) * .55;
          return [from, start, from, start + bend, x, c.top - bend, x, c.top];
        }),
        style: [0, 9, .3, 1]
      };
    },
    branches: function (section) {
      var core = box(section.querySelector('[data-core] strong')), items = all(section, '[data-branch]').map(box);
      return {
        path: curves(function (i) {
          var b = items[i], y = b.top + b.height / 2;
          if (small.matches) return [b.left + 10, core.bottom + 60, b.left + 10, y - 20, b.left + 10, y, b.left + 56, y];
          var x = core.right + 10, gap = b.left - x, middle = core.top + core.height / 2;
          return [x, middle + (i - 2.5) * 7, x + gap * .55, middle + (i - 2.5) * 7, x + gap * .45, y, b.left, y];
        }),
        style: [0, 11, .36, 1]
      };
    },
    rows: function (section) {
      var groups = all(section, '[data-group]').map(box), rows = all(section, '[data-row]').map(box);
      function across(y) { return [-30, y, width * .33, y, width * .66, y, width + 30, y]; }
      function down(x) {
        var from = groups[0].top + 34, to = rows[0].top - 34, third = (to - from) / 3;
        return [x, from, x, from + third, x, to - third, x, to];
      }
      var end = across(rows[1].bottom);
      return {
        path: [].concat(
          across(groups[0].top),
          small.matches ? across(groups[1].top) : down(groups[1].left),
          small.matches ? across(groups[2].top) : down(groups[2].left),
          across(rows[0].top), across(rows[1].top), end),
        style: [0, 5, .13, 1]
      };
    },
    regather: function (section) {
      var f = box(section.querySelector('[data-field]'));
      return { funnel: [f.left + f.width / 2, f.bottom - f.height * .08, f.height * .84, Math.min(f.width * .5, f.height * .5)], style: [1, 0, .34, 1] };
    }
  };
  var sections = all(root, '[data-scene]');

  /* Without WebGL, the two diagrams get still lines along the same curves. */
  function drawStill() {
    width = root.clientWidth;
    sections.forEach(function (section) {
      var name = section.dataset.scene;
      if (name !== 'fan' && name !== 'branches') return;
      var s = box(section), path = scenes[name](section).path, d = '';
      for (var i = name === 'fan' ? 2 : 0; i < STRANDS; i++) {
        var p = path.slice(i * 8, i * 8 + 8).map(function (v, n) { return Math.round((v - (n % 2 ? s.top : s.left)) * 10) / 10; });
        d += 'M' + p.slice(0, 2) + 'C' + p.slice(2);
      }
      var svg = section.querySelector('.cy-still-lines');
      if (!svg) {
        section.insertAdjacentHTML('afterbegin', '<svg class="cy-still-lines" aria-hidden="true"><path/></svg>');
        svg = section.firstElementChild;
      }
      svg.firstElementChild.setAttribute('d', d);
    });
  }
  if (!gl) {
    root.classList.add('no-gl');
    drawStill();
    window.addEventListener('resize', drawStill);
    window.addEventListener('load', drawStill);
    return;
  }

  var noPath = new Array(STRANDS * 8).fill(0);

  function send(name, scene) {
    gl.uniform4fv(uniforms['shape' + name], scene.funnel || [0, 0, 0, 0]);
    gl.uniform4fv(uniforms['style' + name], scene.style);
    gl.uniform2fv(uniforms['path' + name], scene.path || noPath);
  }

  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function draw(time) {
    /* The streaks leave a section while its lower edge travels up the middle of the screen. */
    var index = 0, blend = 0;
    for (var i = 0; i < sections.length - 1; i++) {
      var progress = (height * .92 - box(sections[i]).bottom) / (height * .6);
      if (progress <= 0) break;
      index = i;
      blend = Math.min(progress, 1);
    }
    send('A', scenes[sections[index].dataset.scene](sections[index]));
    send('B', scenes[sections[index + 1].dataset.scene](sections[index + 1]));
    gl.uniform2f(uniforms.view, width, height);
    gl.uniform1f(uniforms.time, time);
    gl.uniform1f(uniforms.blend, blend);
    gl.uniform1f(uniforms.still, reduced.matches ? 1 : 0);
    gl.uniform1f(uniforms.dpr, ratio);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uniforms.points, 0);
    gl.uniform1f(uniforms.dotted, 0);
    drawBuffer(lines, gl.LINES, 2 * Math.floor(streaks * share));
    gl.uniform1f(uniforms.points, 1);
    gl.uniform1f(uniforms.dotted, 1);
    drawBuffer(dots, gl.POINTS, Math.floor(dots.count * share));
  }

  var playing = !reduced.matches, clock = 20, last = 0, frame = 0;
  var share = 1, slow = 0;
  function tick(now) {
    frame = 0;
    /* Draw fewer streaks when the device cannot keep up (long gaps are paused tabs, not slowness). */
    var gap = now - last;
    if (playing && gap < 250) slow = gap > 26 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 30 && share > .3) { share *= .7; slow = 0; }
    if (playing) clock += Math.min((now - last) / 1000, .05);
    last = now;
    draw(clock);
    if (playing) request();
  }
  function request() { if (!frame) frame = requestAnimationFrame(tick); }
  function setPlaying(value) {
    playing = value;
    request();
  }

  setup();
  resize();
  setPlaying(playing);
  reduced.addEventListener('change', function () { setPlaying(!reduced.matches); });
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', function () { resize(); request(); });
  window.addEventListener('load', request);
  canvas.addEventListener('webglcontextlost', function (event) { event.preventDefault(); cancelAnimationFrame(frame); frame = 1; });
  canvas.addEventListener('webglcontextrestored', function () { frame = 0; setup(); resize(); request(); });
}());
