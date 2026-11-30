import { blob } from 'hub:blob'
import { createError, eventHandler, getRequestHeader, getRouterParam, setResponseHeader, setResponseHeaders, setResponseStatus } from 'h3'

export default eventHandler(async (event) => {
  const pathname = getRouterParam(event, 'pathname')
  if (!pathname) {
    throw createError({ statusCode: 404, message: 'Not Found' })
  }

  // video players fetch in byte ranges to seek, and Safari won't play a video at all without them
  setResponseHeader(event, 'Accept-Ranges', 'bytes')
  const range = getRequestHeader(event, 'range')?.trim()
  // anything but a single byte range (multiple ranges, other units, junk) just gets the whole file, as the spec allows
  if (!range || !/^bytes=\d*-\d*$/.test(range)) return blob.serve(event, pathname)

  const file = await blob.get(pathname)
  if (!file) {
    throw createError({ statusCode: 404, message: 'Not Found' })
  }

  const bytes = parseRange(range, file.size)
  if (!bytes) {
    setResponseHeader(event, 'Content-Range', `bytes */${file.size}`)
    throw createError({ statusCode: 416, message: 'Range Not Satisfiable' })
  }

  const [start, end] = bytes
  setResponseStatus(event, 206)
  setResponseHeaders(event, {
    'Content-Type': file.type || 'application/octet-stream',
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
