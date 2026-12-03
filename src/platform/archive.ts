import { createHash, randomUUID } from 'node:crypto'
import { linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function createArchive(dataDir: string) {
  const root = join(dataDir, 'archive', 'objects')

  return {
    writeMarkdown(markdown: string) {
      const bytes = Buffer.from(markdown, 'utf8')
      const contentHash = createHash('sha256').update(bytes).digest('hex')
      const archivePath = contentHash + '.md'
      const temporaryPath = join(root, randomUUID() + '.tmp')

      mkdirSync(root, { recursive: true })
      try {
        writeFileSync(temporaryPath, bytes, { flag: 'wx' })
        // Publish atomically. A concurrent writer may already have stored the same bytes.
        linkSync(temporaryPath, join(root, archivePath))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      } finally {
        rmSync(temporaryPath, { force: true })
      }

      return { contentHash, archivePath }
    },
    readMarkdown(archivePath: string) {
      if (!/^[a-f0-9]{64}\.md$/.test(archivePath)) {
        throw new Error('Invalid Markdown archive path')
      }
      return readFileSync(join(root, archivePath), 'utf8')
    },
  }
}
