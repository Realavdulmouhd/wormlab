import { ASSUMPTIONS } from '../model/assumptions.ts'
import { type Graph, MAP_SIZE } from '../model/graph.ts'
import { DEFENSES, type Outbreak, reachedAt } from '../model/outbreak.ts'
import { countAccounts, countReached } from '../model/repeat.ts'
import { fitCamera, toScreen } from './camera.ts'
import type { Run } from './share-link.ts'
import { count, counted, hours, listDefenses } from './wording.ts'

const WIDTH = 1200
const HEIGHT = 630
const TEXT_WIDTH = 520
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

export async function drawShareImage(graph: Graph, run: Run, outbreak: Outbreak): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const pen = canvas.getContext('2d')
  if (pen === null) throw new Error('This browser could not draw the image. Copy the link instead.')
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, WIDTH, HEIGHT)
  drawMap(pen, graph, outbreak)
  drawText(pen, graph, run, outbreak)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('This browser could not save the image. Copy the link instead.'))
    }, 'image/png')
  })
}

function drawMap(pen: CanvasRenderingContext2D, graph: Graph, outbreak: Outbreak): void {
  const camera = fitCamera({ width: WIDTH, height: HEIGHT }, MAP_SIZE, { top: 14, right: 14, bottom: 14, left: TEXT_WIDTH + 50 })
  const dot = (item: number, radius: number) => {
    const place = toScreen(camera, graph.x[item]!, graph.y[item]!)
    pen.beginPath()
    pen.arc(place.x, place.y, radius, 0, Math.PI * 2)
    pen.fill()
  }
  const reached = graph.names.map((_, item) => reachedAt(outbreak, item) !== Infinity)
  pen.fillStyle = 'rgba(133, 148, 166, 0.55)'
  reached.forEach((hit, item) => hit || dot(item, 0.9))
  pen.fillStyle = '#cf0a5a'
  reached.forEach((hit, item) => hit && dot(item, 2.4))
}

function drawText(pen: CanvasRenderingContext2D, graph: Graph, run: Run, outbreak: Outbreak): void {
  const left = 50
  const write = (text: string, y: number, size: number, weight: number, color: string) => {
    pen.fillStyle = color
    pen.font = `${weight} ${size}px ${FONT}`
    pen.fillText(text, left, y, TEXT_WIDTH)
  }
  pen.strokeStyle = '#17202b'
  pen.lineWidth = 2
  pen.font = `700 24px ${FONT}`
  pen.strokeRect(left, 46, pen.measureText('SIMULATED').width + 24, 40)
  pen.fillStyle = '#17202b'
  pen.fillText('SIMULATED', left + 12, 75)

  write('A worm starts at', 140, 26, 400, '#4a5768')
  write(graph.names[run.start]!, 184, sizeToFit(pen, graph.names[run.start]!), 700, '#17202b')
  write(count(countReached(outbreak)), 312, 112, 700, '#cf0a5a')
  write('npm packages reached', 352, 28, 400, '#17202b')
  write(`${counted(countAccounts(outbreak), 'account', 'accounts')} taken in ${hours(ASSUMPTIONS.windowMinutes)} of simulated time`, 392, 24, 400, '#4a5768')

  const used = DEFENSES.filter((defense) => run.defenses.has(defense))
  wrap(pen, `Defenses: ${used.length === 0 ? 'none switched on' : listDefenses(used)}`, left, 452)
  write(`WormLab, run ${run.seed}, npm data from ${graph.collected}`, 584, 20, 400, '#4a5768')
}

function sizeToFit(pen: CanvasRenderingContext2D, name: string): number {
  const LARGEST = 40
  const SMALLEST = 14
  pen.font = `700 ${LARGEST}px ${FONT}`
  return Math.max(SMALLEST, Math.min(LARGEST, Math.floor((LARGEST * TEXT_WIDTH) / pen.measureText(name).width)))
}

function wrap(pen: CanvasRenderingContext2D, text: string, left: number, top: number): void {
  pen.fillStyle = '#17202b'
  pen.font = `600 24px ${FONT}`
  let line = ''
  let y = top
  for (const word of text.split(' ')) {
    const longer = line === '' ? word : `${line} ${word}`
    if (pen.measureText(longer).width > TEXT_WIDTH) {
      pen.fillText(line, left, y)
      y += 32
      line = word
    } else line = longer
  }
  pen.fillText(line, left, y)
}
