/**
 * Archiving lessons is OFF by default: board_clear simply starts a new lesson and board_archive is not
 * offered. LOUSA_ARCHIVE=1 (or "true") turns it back on: the previous lesson is saved to the archive
 * folder before clearing, and board_archive lists/deletes archived lessons.
 */
export function isArchiveEnabled(value: string | undefined = process.env.LOUSA_ARCHIVE): boolean {
  const v = value?.trim().toLowerCase()
  return v === '1' || v === 'true'
}
