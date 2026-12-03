import { describe, expect, it, vi } from 'vitest'
import {
  classificar,
  coletarMarcacoes,
  ehDaLousa,
  ehLacoFechado,
  elementoDaForma,
  marcacoesNaFrente,
  pontoNoPoligono,
  reclassificar,
  type Caixa,
  type Ponto,
} from '../../../web/src/interaction/markups.ts'

const caixa = (minX: number, minY: number, maxX: number, maxY: number): Caixa => ({ minX, minY, maxX, maxY })

/** Elipse de pontos (um "círculo" desenhado à mão). */
function elipse(cx: number, cy: number, rx: number, ry: number, n = 32): Ponto[] {
  return Array.from({ length: n + 1 }, (_, i) => ({
    x: cx + rx * Math.cos((2 * Math.PI * i) / n),
    y: cy + ry * Math.sin((2 * Math.PI * i) / n),
  }))
}
const caixaDe = (pts: Ponto[]) =>
  caixa(
    Math.min(...pts.map((p) => p.x)),
    Math.min(...pts.map((p) => p.y)),
    Math.max(...pts.map((p) => p.x)),
    Math.max(...pts.map((p) => p.y)),
  )

describe('ids e prefixos', () => {
  it('mapeia formas da LousIA para ids de elementos', () => {
    expect(elementoDaForma('shape:lousa_no_api')).toBe('api')
    expect(elementoDaForma('shape:lousa_nota_nota_1')).toBe('nota_1')
    expect(elementoDaForma('shape:lousa_leg_sol')).toBe('sol')
    expect(elementoDaForma('shape:lousa_lig_a__b')).toBeNull()
    expect(elementoDaForma('shape:lousa_tmp_123')).toBeNull()
    expect(ehDaLousa('shape:lousa_tmp_1')).toBe(true)
    expect(ehDaLousa('shape:xyz')).toBe(false)
  })
})

describe('classificar', () => {
  it('cobre = elemento inteiro dentro; toca = só cruza', () => {
    const r = classificar({ caixa: caixa(0, 0, 100, 100) }, [
      { id: 'dentro', caixa: caixa(10, 10, 50, 50) },
      { id: 'cruza', caixa: caixa(80, 80, 150, 150) },
      { id: 'longe', caixa: caixa(500, 500, 600, 600) },
    ])
    expect(r).toEqual({ cobre: ['dentro'], toca: ['cruza'], perto: [] })
  })

  it('BUG: círculo fechado ao redor do retrato, sem encostar → cobre', () => {
    const retrato = caixa(0, 110, 150, 414)
    const laco = elipse(75, 262, 130, 230)
    expect(ehLacoFechado(laco)).toBe(true)
    const r = classificar({ caixa: caixaDe(laco), pontos: laco }, [{ id: 'jesus', caixa: retrato }])
    expect(r.cobre).toEqual(['jesus'])
  })

  it('laço fechado UM POUCO MENOR que o elemento ainda conta como cobre (centro dentro)', () => {
    const retrato = caixa(0, 0, 150, 300)
    const laco = elipse(75, 150, 70, 140) // caixa do laço: 5..145 x 10..290, menor que o retrato
    const r = classificar({ caixa: caixaDe(laco), pontos: laco }, [{ id: 'jesus', caixa: retrato }])
    expect(r).toEqual({ cobre: ['jesus'], toca: [], perto: [] })
  })

  it('traço aberto (só um risco) ao lado: perto = o mais próximo dentro do limite', () => {
    const risco = [
      { x: 200, y: 0 },
      { x: 210, y: 100 },
    ]
    const r = classificar({ caixa: caixaDe(risco), pontos: risco }, [
      { id: 'a', caixa: caixa(0, 0, 150, 100) },
      { id: 'b', caixa: caixa(400, 0, 500, 100) },
    ])
    expect(r).toEqual({ cobre: [], toca: [], perto: ['a'] })
    expect(classificar({ caixa: caixaDe(risco) }, [{ id: 'a', caixa: caixa(0, 0, 150, 100) }], 10).perto).toEqual([])
  })

  it('imagem com legenda: se uma parte está coberta, conta como coberta', () => {
    const r = classificar({ caixa: caixa(0, 0, 100, 100) }, [
      { id: 'sol', caixa: caixa(10, 10, 90, 90) },
      { id: 'sol', caixa: caixa(10, 90, 200, 120) },
    ])
    expect(r).toEqual({ cobre: ['sol'], toca: [], perto: [] })
  })

  it('pontoNoPoligono', () => {
    const quadrado = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]
    expect(pontoNoPoligono({ x: 5, y: 5 }, quadrado)).toBe(true)
    expect(pontoNoPoligono({ x: 15, y: 5 }, quadrado)).toBe(false)
  })
})

/** Editor falso com formas da lousa (caixas) e um traço do usuário (pontos). */
function fakeEditor(retrato: Caixa, laco: Ponto[]) {
  const shapes = [
    { id: 'shape:lousa_no_jesus', type: 'image' },
    { id: 'shape:user1', type: 'draw', index: 'a5', props: {} },
  ]
  const bounds: Record<string, Caixa> = { 'shape:lousa_no_jesus': retrato, 'shape:user1': caixaDe(laco) }
  return {
    bounds,
    shapes,
    bringToFront: vi.fn(),
    store: { mergeRemoteChanges: vi.fn((fn: () => void) => fn()) },
    getCurrentPageShapes: () => shapes,
    getShapePageBounds: (id: string) => bounds[id],
    getShapeUtil: () => ({ getText: () => undefined }),
    getShapeGeometry: () => ({ vertices: laco }),
    getShapePageTransform: () => ({ applyToPoints: (p: Ponto[]) => p }),
  }
}

describe('cenários do bug', () => {
  it('imagem renderizada depois do traço: o traço volta para a frente, sem disparar o observador', () => {
    const ed = fakeEditor(caixa(0, 0, 10, 10), elipse(5, 5, 20, 20))
    marcacoesNaFrente(ed as never)
    expect(ed.store.mergeRemoteChanges).toHaveBeenCalled()
    expect(ed.bringToFront).toHaveBeenCalledWith(['shape:user1'])
  })

  it('relayout depois do traço: a âncora guarda o alvo e a reclassificação acompanha', () => {
    const laco = elipse(75, 262, 130, 230)
    const ed = fakeEditor(caixa(0, 110, 150, 414), laco)
    const primeira = coletarMarcacoes(ed as never, [], () => 1000)
    expect(primeira[0]).toMatchObject({ cobre: ['jesus'], ancora: ['jesus'], criadaEm: 1000 })
    expect(primeira[0].shape).not.toHaveProperty('index') // camada não é guardada: restaura sempre na frente

    // o layout move o retrato para longe do traço
    ed.bounds['shape:lousa_no_jesus'] = caixa(900, 900, 1050, 1200)
    const depois = reclassificar(ed as never, primeira)
    expect(depois).not.toBeNull()
    expect(depois![0]).toMatchObject({ cobre: [], ancora: ['jesus'], criadaEm: 1000 })

    // nada mudou → não reenvia
    expect(reclassificar(ed as never, depois!)).toBeNull()
  })
})
