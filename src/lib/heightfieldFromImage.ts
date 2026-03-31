import * as THREE from 'three'

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load image'))
    img.src = url
  })
}

export type HeightfieldResult = {
  geometry: THREE.BufferGeometry
  albedoTexture: THREE.CanvasTexture
  width: number
  height: number
}

/**
 * Builds a heightfield mesh from a 2D scan (X-ray / MRI slice / stack projection).
 * This is a visual prototype: intensity drives elevation and tissue-like coloring.
 */
export function buildHeightfieldFromImage(
  img: HTMLImageElement,
  options?: { segments?: number; heightScale?: number; sampleSize?: number }
): HeightfieldResult {
  const segments = options?.segments ?? 112
  const heightScale = options?.heightScale ?? 0.42
  const sampleSize = options?.sampleSize ?? 256

  const canvas = document.createElement('canvas')
  canvas.width = sampleSize
  canvas.height = sampleSize
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, sampleSize, sampleSize)
  const imageData = ctx.getImageData(0, 0, sampleSize, sampleSize)
  const { data, width: w, height: h } = imageData

  const sample = (u: number, v: number) => {
    const x = Math.min(w - 1, Math.max(0, Math.floor(u * (w - 1))))
    const y = Math.min(h - 1, Math.max(0, Math.floor((1 - v) * (h - 1))))
    const i = (y * w + x) * 4
    const r = data[i] / 255
    const g = data[i + 1] / 255
    const b = data[i + 2] / 255
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return { lum, r, g, b }
  }

  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const seg = segments

  for (let j = 0; j <= seg; j++) {
    for (let i = 0; i <= seg; i++) {
      const u = i / seg
      const vv = j / seg
      const { lum, r, g, b } = sample(u, vv)
      const x = (u - 0.5) * 2
      const z = (vv - 0.5) * 2
      const y = lum * heightScale
      positions.push(x, y, z)
      uvs.push(u, vv)
      // Tissue-style false color: cool base + warm highlights (soft tissue / fluid)
      const cool = new THREE.Color(0x1a6b7a).lerp(new THREE.Color(0x3ee8c8), lum)
      const warm = new THREE.Color(0xc97a4a).multiplyScalar(0.35 * lum)
      cool.r += warm.r
      cool.g += warm.g * 0.5
      cool.b += warm.b * 0.3
      cool.r = THREE.MathUtils.clamp(cool.r * (0.85 + 0.15 * r), 0, 1)
      cool.g = THREE.MathUtils.clamp(cool.g * (0.85 + 0.15 * g), 0, 1)
      cool.b = THREE.MathUtils.clamp(cool.b * (0.85 + 0.15 * b), 0, 1)
      colors.push(cool.r, cool.g, cool.b)
    }
  }

  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i
      const b = a + 1
      const c = a + seg + 1
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  const albedoTexture = new THREE.CanvasTexture(canvas)
  albedoTexture.colorSpace = THREE.SRGBColorSpace
  albedoTexture.anisotropy = 4

  return { geometry, albedoTexture, width: w, height: h }
}

export function createSyntheticScanDataUrl(): string {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(256, 256, 40, 256, 256, 220)
  g.addColorStop(0, 'rgba(180, 220, 255, 0.95)')
  g.addColorStop(0.35, 'rgba(60, 120, 140, 0.85)')
  g.addColorStop(0.65, 'rgba(30, 70, 90, 0.9)')
  g.addColorStop(1, 'rgba(10, 25, 35, 1)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 512)

  for (let k = 0; k < 180; k++) {
    const cx = 256 + (Math.random() - 0.5) * 200
    const cy = 256 + (Math.random() - 0.5) * 200
    const rr = 8 + Math.random() * 45
    const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr)
    grd.addColorStop(0, `rgba(255,255,255,${0.04 + Math.random() * 0.12})`)
    grd.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grd
    ctx.beginPath()
    ctx.arc(cx, cy, rr, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.lineWidth = 1
  for (let i = 0; i < 24; i++) {
    ctx.beginPath()
    ctx.moveTo(0, (i / 24) * 512)
    ctx.lineTo(512, (i / 24) * 512)
    ctx.stroke()
  }

  return c.toDataURL('image/png')
}
