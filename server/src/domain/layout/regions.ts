import type { Box } from '../../../../shared/board.ts'

/** Fixed board areas (tldraw page coordinates). */
export const TITLE: Box = { x: 0, y: 0, w: 900, h: 70 }
export const GAP = 64
export const NOTES_W = 320

/** The diagram starts right below the title. */
export const DIAGRAM_ORIGIN = { x: 0, y: TITLE.h + 40 }

/** Minimum size of the diagram area: avoids extreme zoom at the start of the lesson. */
const DIAGRAM_MIN = { w: 760, h: 420 }

/** Width of the "Correções" column (languages mode). */
const CORRECTIONS_W = 360

/** Builds the areas (title, diagram, notes and, in languages mode, corrections) from the diagram's real size. */
export function areas(
  diagram: { w: number; h: number },
  withCorrections = false,
): { title: Box; diagram: Box; notes: Box; corrections?: Box } {
  // lesson without a diagram (e.g. languages mode): the columns start on the left, with no empty space reserved
  const noDiagram = diagram.w === 0
  const d: Box = {
    ...DIAGRAM_ORIGIN,
    w: noDiagram ? 0 : Math.max(DIAGRAM_MIN.w, diagram.w),
    h: Math.max(DIAGRAM_MIN.h, diagram.h),
  }
  const notes: Box = { x: noDiagram ? d.x : d.x + d.w + GAP, y: d.y, w: NOTES_W, h: d.h }
  // languages mode: "Correções" column to the right of the notes (only exists when there are corrections)
  const corrections: Box | undefined = withCorrections ? { x: notes.x + notes.w + GAP, y: d.y, w: CORRECTIONS_W, h: d.h } : undefined
  const right = corrections ? corrections.x + corrections.w : notes.x + notes.w
  return {
    title: { ...TITLE, w: Math.max(TITLE.w, right) },
    diagram: d,
    notes: notes,
    ...(corrections ? { corrections: corrections } : {}),
  }
}
