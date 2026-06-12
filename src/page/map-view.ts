import type { Graph } from '../model/graph.ts'
import { NONE, type Outbreak } from '../model/outbreak.ts'
import { type Camera, toScreen } from './camera.ts'

/** Stands in for "never" in shaders, where Infinity isn't dependable. */
const NEVER = 1e9
const MOST_PIXELS_PER_POINT = 2

/** Width of a dot in map units, so dots shrink with the map on a small screen. */
const DOT_MAP_UNITS = 34

const KIND_UNTOUCHED = 0
const KIND_SPARED = 1
const KIND_INSTALLED = 2
const KIND_PUBLISHED = 3

const PLACE = `
uniform vec2 u_view;
uniform vec3 u_camera;
vec4 place(vec2 position) {
  vec2 screen = position * u_camera.x + u_camera.yz;
  return vec4(screen.x / u_view.x * 2.0 - 1.0, 1.0 - screen.y / u_view.y * 2.0, 0.0, 1.0);
}`

const DOT_VERTEX = `#version 300 es
in vec2 a_position;
in vec3 a_minutes;
uniform float u_minute;
uniform float u_size;
uniform float u_pulse;
uniform int u_kind;
uniform int u_untouchedLimit;
${PLACE}
void main() {
  bool published = u_minute >= a_minutes.x;
  bool installed = u_minute >= a_minutes.y;
  bool spared = u_minute >= a_minutes.z;
  int kind = published ? ${KIND_PUBLISHED} : installed ? ${KIND_INSTALLED} : spared ? ${KIND_SPARED} : ${KIND_UNTOUCHED};
  bool hidden = kind != u_kind || (kind == ${KIND_UNTOUCHED} && gl_VertexID >= u_untouchedLimit);
  float age = u_minute - min(a_minutes.x, a_minutes.y);
  float growth = kind == ${KIND_UNTOUCHED} ? 1.0 : kind == ${KIND_SPARED} ? 1.7 : 2.2 + u_pulse * 2.5 * exp(-age / 3.0);
  gl_Position = hidden ? vec4(2.0, 2.0, 0.0, 1.0) : place(a_position);
  gl_PointSize = u_size * growth;
}`

const DOT_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform int u_kind;
uniform float u_size;
out vec4 color;
void main() {
  vec2 offset = abs(gl_PointCoord - 0.5) * 2.0;
  float distance = length(offset);
  float soft = fwidth(distance);
  float disc = 1.0 - smoothstep(1.0 - soft, 1.0, distance);
  vec3 red = vec3(0.812, 0.039, 0.353);
  if (u_kind == ${KIND_UNTOUCHED}) color = vec4(0.52, 0.58, 0.65, disc * 0.62);
  else if (u_kind == ${KIND_SPARED}) color = vec4(0.122, 0.384, 0.769, 1.0);
  else if (u_kind == ${KIND_PUBLISHED}) color = vec4(red, disc);
  else color = vec4(mix(vec3(1.0), red, smoothstep(0.5 - soft, 0.5, distance)), disc);
  color.rgb *= color.a;
}`

const LINE_VERTEX = `#version 300 es
in vec2 a_position;
in float a_minute;
uniform float u_minute;
out float v_strength;
${PLACE}
void main() {
  float age = u_minute - a_minute;
  v_strength = age < 0.0 ? 0.0 : 0.09 + 0.6 * exp(-age / 9.0);
  gl_Position = age < 0.0 ? vec4(2.0, 2.0, 0.0, 1.0) : place(a_position);
}`

const LINE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in float v_strength;
out vec4 color;
void main() {
  color = vec4(vec3(0.812, 0.039, 0.353) * v_strength, v_strength);
}`

interface Frame {
  camera: Camera
  minute: number
  /** Untouched packages past this position aren't drawn. */
  untouchedLimit: number
  pulse: boolean
}

interface MapView {
  resize(width: number, height: number): void
  /** `sparedAt` holds the minute each package would have been reached without defenses. */
  showOutbreak(outbreak: Outbreak | undefined, sparedAt: Float64Array | undefined): void
  draw(frame: Frame): void
}

/** Returns undefined when the browser can't give the page WebGL 2. */
export function createMapView(canvas: HTMLCanvasElement, graph: Graph, onRestored: () => void): MapView | undefined {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false })
  if (context === null) return undefined
  const gl = context
  const size = graph.names.length
  let width = 1
  let height = 1
  let shown: { outbreak: Outbreak | undefined; sparedAt: Float64Array | undefined } = { outbreak: undefined, sparedAt: undefined }
  let resources = prepare()

  function prepare() {
    const dots = linkProgram(gl, DOT_VERTEX, DOT_FRAGMENT)
    const lines = linkProgram(gl, LINE_VERTEX, LINE_FRAGMENT)

    const positions = new Float32Array(size * 2)
    for (let item = 0; item < size; item += 1) positions.set([graph.x[item]!, graph.y[item]!], item * 2)

    const dotArray = gl.createVertexArray()
    gl.bindVertexArray(dotArray)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW)
    connect(dots, 'a_position', 2, 0, 0)
    const minutes = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, minutes)
    connect(dots, 'a_minutes', 3, 0, 0)

    const lineArray = gl.createVertexArray()
    const lineEnds = gl.createBuffer()
    gl.bindVertexArray(lineArray)
    gl.bindBuffer(gl.ARRAY_BUFFER, lineEnds)
    connect(lines, 'a_position', 2, 12, 0)
    connect(lines, 'a_minute', 1, 12, 8)

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(1, 1, 1, 1)
    return { dots, lines, dotArray, minutes, lineArray, lineEnds, lineVertices: 0 }
  }

  function connect(program: WebGLProgram, name: string, parts: number, stride: number, offset: number): void {
    const place = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(place)
    gl.vertexAttribPointer(place, parts, gl.FLOAT, false, stride, offset)
  }

  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault())
  canvas.addEventListener('webglcontextrestored', () => {
    resources = prepare()
    showOutbreak(shown.outbreak, shown.sparedAt)
    onRestored()
  })

  function showOutbreak(outbreak: Outbreak | undefined, sparedAt: Float64Array | undefined): void {
    shown = { outbreak, sparedAt }
    const minutes = new Float32Array(size * 3).fill(NEVER)
    for (let item = 0; outbreak && item < size; item += 1) {
      minutes[item * 3] = Math.min(outbreak.publishedAt[item]!, NEVER)
      minutes[item * 3 + 1] = Math.min(outbreak.installedAt[item]!, NEVER)
      minutes[item * 3 + 2] = Math.min(sparedAt?.[item] ?? NEVER, NEVER)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, resources.minutes)
    gl.bufferData(gl.ARRAY_BUFFER, minutes, gl.DYNAMIC_DRAW)

    const ends = outbreak ? carryingLines(graph, outbreak) : new Float32Array()
    gl.bindBuffer(gl.ARRAY_BUFFER, resources.lineEnds)
    gl.bufferData(gl.ARRAY_BUFFER, ends, gl.DYNAMIC_DRAW)
    resources.lineVertices = ends.length / 3
  }

  function resize(newWidth: number, newHeight: number): void {
    width = newWidth
    height = newHeight
    const ratio = Math.min(window.devicePixelRatio, MOST_PIXELS_PER_POINT)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    gl.viewport(0, 0, canvas.width, canvas.height)
  }

  function draw({ camera, minute, untouchedLimit, pulse }: Frame): void {
    gl.clear(gl.COLOR_BUFFER_BIT)
    const { dots, lines } = resources

    gl.useProgram(lines)
    setPlace(lines, camera)
    gl.uniform1f(gl.getUniformLocation(lines, 'u_minute'), minute)

    gl.useProgram(dots)
    setPlace(dots, camera)
    gl.uniform1f(gl.getUniformLocation(dots, 'u_minute'), minute)
    gl.uniform1f(gl.getUniformLocation(dots, 'u_pulse'), pulse ? 1 : 0)
    gl.uniform1i(gl.getUniformLocation(dots, 'u_untouchedLimit'), untouchedLimit)
    const zoom = camera.scale / camera.fitScale
    const fittedSize = Math.min(Math.max(camera.fitScale * DOT_MAP_UNITS, 1.2), 2.6)
    const dotSize = Math.min(fittedSize * Math.sqrt(zoom), 9) * (canvas.width / width)
    gl.uniform1f(gl.getUniformLocation(dots, 'u_size'), dotSize)

    drawDots(KIND_UNTOUCHED)
    gl.useProgram(lines)
    gl.bindVertexArray(resources.lineArray)
    gl.drawArrays(gl.LINES, 0, resources.lineVertices)
    gl.useProgram(dots)
    for (const kind of [KIND_SPARED, KIND_INSTALLED, KIND_PUBLISHED]) drawDots(kind)
  }

  function setPlace(program: WebGLProgram, camera: Camera): void {
    gl.uniform2f(gl.getUniformLocation(program, 'u_view'), width, height)
    gl.uniform3f(gl.getUniformLocation(program, 'u_camera'), camera.scale, camera.offsetX, camera.offsetY)
  }

  function drawDots(kind: number): void {
    gl.uniform1i(gl.getUniformLocation(resources.dots, 'u_kind'), kind)
    gl.bindVertexArray(resources.dotArray)
    gl.drawArrays(gl.POINTS, 0, size)
  }

  showOutbreak(undefined, undefined)
  return { resize, showOutbreak, draw }
}

function linkProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (shader === null) throw new Error('WebGL could not create a shader. Reload the page.')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`The map's shaders did not link: ${gl.getProgramInfoLog(program)}`)
  }
  return program
}

/** One line for each link that carried something: x, y and minute for both ends. */
function carryingLines(graph: Graph, outbreak: Outbreak): Float32Array {
  const ends: number[] = []
  const join = (from: number, to: number, minute: number) =>
    ends.push(graph.x[from]!, graph.y[from]!, minute, graph.x[to]!, graph.y[to]!, minute)
  for (const event of outbreak.events) {
    if (event.kind === 'installed') {
      join(graph.linkTarget[outbreak.carriedLink[event.package]!]!, event.package, event.minute)
    } else if (event.kind === 'published' && event.account !== NONE) {
      const project = outbreak.accountTakenIn[event.account]!
      join(project === NONE ? outbreak.start : project, event.package, event.minute)
    }
  }
  return Float32Array.from(ends)
}

/** The package drawn nearest a point on the screen, preferring reached ones. NONE when nothing is close. */
export function packageAt(graph: Graph, camera: Camera, x: number, y: number, isReached: (item: number) => boolean, limit: number): number {
  const REACH = 14
  let best = NONE
  let bestDistance = REACH
  for (let item = 0; item < graph.names.length; item += 1) {
    const reached = isReached(item)
    if (!reached && item >= limit) continue
    const place = toScreen(camera, graph.x[item]!, graph.y[item]!)
    const distance = Math.hypot(place.x - x, place.y - y) + (reached ? 0 : 6)
    if (distance < bestDistance) {
      best = item
      bestDistance = distance
    }
  }
  return best
}
