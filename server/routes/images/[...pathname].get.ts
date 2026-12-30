import { blob } from 'hub:blob'
import { createError, eventHandler, getRequestHeader, getRouterParam, setResponseHeader, setResponseHeaders, setResponseStatus } from 'h3'
import { ATTACHMENT_TYPES } from '~~/shared/utils/attachments'

// only serve non-executable media types inline; anything else (e.g. text/html, image/svg+xml, malformed types) falls back to octet-stream
const SAFE_CONTENT_TYPES = new Set([
  ...Object.keys(ATTACHMENT_TYPES),
  'image/gif',
  'image/avif',
])

export default eventHandler(async (event) => {
  const pathname = getRouterParam(event, 'pathname')
  if (!pathname) {
    throw createError({ statusCode: 404, message: 'Not Found' })
  }

  // one request to storage per image (blob.serve made two: the file, then its metadata).
  // if storage can't be reached, answer 502 with the reason instead of an unhandled 500
  let file: Blob | null
  try {
    file = await blob.get(pathname)
  } catch (err) {
    const cause = (err as { cause?: { code?: string } })?.cause?.code ?? (err as Error)?.message
    throw createError({ statusCode: 502, message: `Image storage is unreachable (${cause})` })
  }
  if (!file) {
    throw createError({ statusCode: 404, message: 'Not Found' })
  }

  const range = getRequestHeader(event, 'range')?.trim()
  // anything but a single byte range (multiple ranges, other units, junk) just gets the whole file, as the spec allows
  const wantsRange = !!range && /^bytes=\d*-\d*$/.test(range)
  const bytes = wantsRange ? parseRange(range!, file.size) : undefined
  if (wantsRange && !bytes) {
    setResponseHeader(event, 'Content-Range', `bytes */${file.size}`)
    throw createError({ statusCode: 416, message: 'Range Not Satisfiable' })
  }

  const mime = file.type.split(';')[0]?.trim().toLowerCase() ?? ''
  const contentType = SAFE_CONTENT_TYPES.has(mime) ? mime : 'application/octet-stream'

  // every upload gets a random suffix, so a path never points at different bytes: browsers can keep it forever
  // and stop asking. only set on success, so an error is never cached
  setResponseHeaders(event, {
    'Cache-Control': 'public, max-age=31536000, immutable',
    // video players fetch in byte ranges to seek, and Safari won't play a video at all without them
    'Accept-Ranges': 'bytes',
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
  })

  if (!bytes) {
    setResponseHeader(event, 'Content-Length', file.size)
    return new Uint8Array(await file.arrayBuffer())
  }

  const [start, end] = bytes
  setResponseStatus(event, 206)
  setResponseHeaders(event, {
    'Content-Range': `bytes ${start}-${end}/${file.size}`,
    'Content-Length': end - start + 1,
  })
  return new Uint8Array(await file.slice(start, end + 1).arrayBuffer())
})

// a single "bytes=start-end", "bytes=start-" or "bytes=-suffix" range, as [start, end] inclusive
function parseRange(header: string, size: number): [number, number] | undefined {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || (!match[1] && !match[2]) || size === 0) return

  const [, from, to] = match
  const start = from ? Number(from) : Math.max(0, size - Number(to))
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1
  if (start > end) return
  return [start, end]
}
