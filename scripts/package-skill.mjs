// Builds dist/professor-lousia.zip to upload in Claude Desktop (Settings → Capabilities → Skills).
// Windows: the system tar.exe (bsdtar creates .zip with -a; Git Bash's tar does not). Others: the `zip` command.
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const raiz = resolve(import.meta.dirname, '..')
const pastaSkills = resolve(raiz, 'skills')
const destino = resolve(raiz, 'dist', 'professor-lousia.zip')
mkdirSync(resolve(raiz, 'dist'), { recursive: true })
rmSync(destino, { force: true })

if (process.platform === 'win32') {
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
  execFileSync(tar, ['-a', '-c', '-f', destino, 'professor-lousia'], { cwd: pastaSkills, stdio: 'inherit' })
} else {
  execFileSync('zip', ['-r', destino, 'professor-lousia'], { cwd: pastaSkills, stdio: 'inherit' })
}
console.log(`Skill empacotada em ${destino}`)
