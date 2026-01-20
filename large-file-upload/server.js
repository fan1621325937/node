import express from 'express'
import fs from 'fs'
import fse from 'fs-extra'
import path from 'path'
import crypto from 'crypto'
import mime from 'mime'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 基础上传目录
const UPLOAD_ROOT = path.resolve(__dirname, 'uploads')
// 分片子目录名称
const CHUNKS_DIRNAME = 'chunks'
// 合并锁文件名
const MERGE_LOCK_FILENAME = '.merge.lock'
// 合并完成标记文件
const COMPLETE_META_FILENAME = 'complete.json'

// 运行参数
const HOST = '127.0.0.1'
const PORT = 4010

// 内存锁，避免重复合并
const mergeLocks = new Map()

/**
 * 获取某个文件哈希对应的目录结构
 * @param {string} fileHash 文件整体MD5
 * @returns {{base:string, chunks:string, meta:string}}
 * @throws {Error} 当fileHash非法时抛出错误
 */
function getUploadPathsByHash (fileHash) {
  if (!isValidHash(fileHash)) throw new Error('非法的文件哈希')
  const base = path.join(UPLOAD_ROOT, fileHash)
  const chunks = path.join(base, CHUNKS_DIRNAME)
  const meta = path.join(base, COMPLETE_META_FILENAME)
  return { base, chunks, meta }
}

/**
 * 校验文件名，过滤危险字符
 * @param {string} name 原始文件名
 * @returns {string} 安全文件名
 */
function sanitizeFileName (name) {
  const fallback = 'unknown'
  if (typeof name !== 'string' || !name.trim()) return fallback
  // 仅保留常见安全字符
  const safe = name.replace(/[^a-zA-Z0-9_.\-\u4e00-\u9fa5]/g, '_')
  // 避免以点开头或路径跳转
  const trimmed = safe.replace(/^\.+/, '').replace(/\/+/, '')
  return trimmed || fallback
}

/**
 * 校验MD5哈希格式
 * @param {string} hash 哈希字符串
 * @returns {boolean} 是否有效
 */
function isValidHash (hash) {
  return typeof hash === 'string' && /^[a-f0-9]{32}$/i.test(hash)
}

/**
 * 统一错误响应
 * @param {express.Response} res 响应对象
 * @param {number} code HTTP状态码
 * @param {string} message 错误信息
 * @param {any} [details] 额外信息
 * @returns {void}
 */
function respondError (res, code, message, details) {
  res.status(code).json({ ok: false, message, details })
}

/**
 * 确保目录存在
 * @param {string} dir 目录路径
 * @returns {Promise<void>} 无返回
 */
async function ensureDir (dir) {
  await fse.mkdirp(dir)
}

/**
 * 列出已上传的分片索引
 * @param {string} fileHash 文件MD5
 * @returns {Promise<number[]>} 已存在的分片索引数组
 */
async function listUploadedChunks (fileHash) {
  const { chunks } = getUploadPathsByHash(fileHash)
  if (!fs.existsSync(chunks)) return []
  const files = await fse.readdir(chunks)
  return files
    .map(name => parseInt(name, 10))
    .filter(n => Number.isFinite(n) && n >= 0)
    .sort((a, b) => a - b)
}

/**
 * 读取文件并计算MD5（流式，适合大文件）
 * @param {string} filePath 文件路径
 * @returns {Promise<string>} MD5字符串
 * @throws {Error} 读文件失败时抛出
 */
async function computeFileMD5 (filePath) {
  return await new Promise((resolve, reject) => {
    const hash = crypto.createHash('md5')
    const rs = fs.createReadStream(filePath)
    rs.on('error', reject)
    rs.on('data', chunk => hash.update(chunk))
    rs.on('end', () => resolve(hash.digest('hex')))
  })
}

/**
 * 获取分片文件路径
 * @param {string} fileHash 文件MD5
 * @param {number} index 分片索引
 * @returns {string} 分片文件绝对路径
 * @throws {Error} 参数非法时抛出
 */
function getChunkPath (fileHash, index) {
  if (!Number.isInteger(index) || index < 0) throw new Error('分片索引非法')
  const { chunks } = getUploadPathsByHash(fileHash)
  return path.join(chunks, String(index))
}

/**
 * 写入分片（流式），并可选校验分片MD5
 * @param {string} fileHash 文件MD5
 * @param {number} index 分片索引
 * @param {import('stream').Readable} readable 请求体流
 * @param {string|undefined} expectChunkMD5 期望的分片MD5（可选）
 * @returns {Promise<{size:number, md5:string}>} 写入结果
 */
async function writeChunkStream (fileHash, index, readable, expectChunkMD5) {
  const chunkPath = getChunkPath(fileHash, index)
  await ensureDir(path.dirname(chunkPath))

  // 若已存在且MD5一致则跳过重写，提高幂等性
  if (fs.existsSync(chunkPath)) {
    if (expectChunkMD5) {
      try {
        const existingMD5 = await computeFileMD5(chunkPath)
        if (existingMD5 === expectChunkMD5) {
          const stat = await fse.stat(chunkPath)
          return { size: stat.size, md5: existingMD5 }
        }
      } catch {
        // 忽略读取错误，走重写逻辑
      }
    }
    // 旧文件存在但校验不一致，先删除再写
    try { await fse.remove(chunkPath) } catch {}
  }

  return await new Promise((resolve, reject) => {
    const ws = fs.createWriteStream(chunkPath, { flags: 'w' })
    const hash = crypto.createHash('md5')
    let size = 0

    const cleanup = (err) => {
      ws.destroy()
      if (err) {
        // 写入失败时删除不完整分片
        fse.remove(chunkPath).finally(() => reject(err))
      }
    }

    readable.on('error', cleanup)
    ws.on('error', cleanup)

    readable.on('data', chunk => {
      size += chunk.length
      hash.update(chunk)
    })

    readable.pipe(ws)

    ws.on('finish', async () => {
      const md5 = hash.digest('hex')
      if (expectChunkMD5 && expectChunkMD5 !== md5) {
        // 校验失败，删除分片
        try { await fse.remove(chunkPath) } catch {}
        return reject(new Error('分片MD5校验失败'))
      }
      resolve({ size, md5 })
    })
  })
}

/**
 * 获取最终文件路径
 * @param {string} fileHash 文件MD5
 * @param {string} fileName 原始文件名
 * @returns {string} 合并后文件路径
 */
function getFinalFilePath (fileHash, fileName) {
  const { base } = getUploadPathsByHash(fileHash)
  return path.join(base, sanitizeFileName(fileName))
}

/**
 * 合并所有分片到最终文件（顺序合并，流式）
 * @param {string} fileHash 文件MD5
 * @param {string} fileName 文件名
 * @param {number} totalChunks 分片总数
 * @returns {Promise<{finalPath:string, md5:string, size:number}>}
 */
async function mergeChunks (fileHash, fileName, totalChunks) {
  const finalPath = getFinalFilePath(fileHash, fileName)
  const { chunks, base, meta } = getUploadPathsByHash(fileHash)

  await ensureDir(base)

  // 检查分片完整性
  for (let i = 0; i < totalChunks; i++) {
    const p = path.join(chunks, String(i))
    if (!fs.existsSync(p)) {
      throw new Error(`缺少分片: ${i}`)
    }
  }

  // 使用锁避免并发合并
  if (mergeLocks.get(fileHash)) {
    throw new Error('文件正在合并，请稍后')
  }
  mergeLocks.set(fileHash, true)
  await fse.writeFile(path.join(base, MERGE_LOCK_FILENAME), String(Date.now())).catch(() => {})

  try {
    // 若已有旧文件，先删除
    if (fs.existsSync(finalPath)) {
      await fse.remove(finalPath)
    }

    const ws = fs.createWriteStream(finalPath, { flags: 'w' })
    const md5Hash = crypto.createHash('md5')
    let totalSize = 0

    for (let i = 0; i < totalChunks; i++) {
      const chunkPath = path.join(chunks, String(i))
      await new Promise((resolve, reject) => {
        const rs = fs.createReadStream(chunkPath)
        rs.on('error', reject)
        rs.on('data', buf => {
          md5Hash.update(buf)
          totalSize += buf.length
        })
        rs.on('end', resolve)
        rs.pipe(ws, { end: false })
      })
    }

    await new Promise((resolve, reject) => {
      ws.end((err) => (err ? reject(err) : resolve()))
    })

    const md5 = md5Hash.digest('hex')
    // 写入完成元数据
    const metaData = { fileName: sanitizeFileName(fileName), md5, size: totalSize, completedAt: new Date().toISOString() }
    await fse.writeJSON(meta, metaData, { spaces: 2 }).catch(() => {})
    // 合并后可选择删除分片，保留以支持续传校验；这里保留分片，提供手动清理接口
    return { finalPath, md5, size: totalSize }
  } finally {
    mergeLocks.delete(fileHash)
    await fse.remove(path.join(base, MERGE_LOCK_FILENAME)).catch(() => {})
  }
}

/**
 * 初始化Express应用
 * @returns {express.Express} 应用实例
 */
function createApp () {
  const app = express()

  // 安全响应头（简单示例）
  app.disable('x-powered-by')
  app.set('etag', 'weak')

  // 健康检查
  app.get('/health', (req, res) => {
    res.json({ ok: true, uptime: process.uptime() })
  })

  // 初始化上传：返回已存在分片与完成状态
  app.post('/upload/init', express.json({ limit: '1mb' }), async (req, res) => {
    try {
      const { fileName, fileSize, fileHash, chunkSize } = req.body || {}
      if (!isValidHash(fileHash)) return respondError(res, 400, 'fileHash非法')
      if (!Number.isFinite(fileSize) || fileSize <= 0) return respondError(res, 400, 'fileSize非法')
      const safeName = sanitizeFileName(fileName)
      const { base, chunks, meta } = getUploadPathsByHash(fileHash)

      await ensureDir(chunks)
      const existingChunks = await listUploadedChunks(fileHash)
      const completed = fs.existsSync(meta)
      let completeInfo = null
      if (completed) {
        try { completeInfo = await fse.readJSON(meta) } catch {}
      }

      res.json({ ok: true, fileName: safeName, fileHash, fileSize, chunkSize: Number(chunkSize) || null, uploaded: existingChunks, completed, completeInfo })
    } catch (e) {
      respondError(res, 500, '初始化失败', String(e?.message || e))
    }
  })

  // 分片上传（原始流），通过查询参数传递元数据
  app.post('/upload/chunk', async (req, res) => {
    try {
      const { fileHash, chunkIndex, totalChunks, chunkMD5 } = req.query
      if (!isValidHash(String(fileHash))) return respondError(res, 400, 'fileHash非法')
      const idx = Number(chunkIndex)
      const t = Number(totalChunks)
      if (!Number.isInteger(idx) || idx < 0) return respondError(res, 400, 'chunkIndex非法')
      if (!Number.isInteger(t) || t <= 0) return respondError(res, 400, 'totalChunks非法')
      const expectMD5 = chunkMD5 && String(chunkMD5)
      const contentLength = Number(req.headers['content-length'] || 0)
      if (!Number.isFinite(contentLength) || contentLength <= 0) return respondError(res, 400, 'Content-Length缺失或非法')

      const result = await writeChunkStream(String(fileHash), idx, req, expectMD5)
      res.json({ ok: true, index: idx, size: result.size, md5: result.md5 })
    } catch (e) {
      respondError(res, 500, '分片上传失败', String(e?.message || e))
    }
  })

  // 合并所有分片
  app.post('/upload/merge', express.json({ limit: '1mb' }), async (req, res) => {
    try {
      const { fileHash, fileName, totalChunks, expectFileMD5 } = req.body || {}
      if (!isValidHash(fileHash)) return respondError(res, 400, 'fileHash非法')
      const t = Number(totalChunks)
      if (!Number.isInteger(t) || t <= 0) return respondError(res, 400, 'totalChunks非法')
      const safeName = sanitizeFileName(fileName)

      const { finalPath, md5, size } = await mergeChunks(fileHash, safeName, t)
      // 校验整体MD5
      if (expectFileMD5 && String(expectFileMD5) !== md5) {
        return respondError(res, 409, '文件MD5校验失败', { serverMD5: md5 })
      }
      res.json({ ok: true, fileHash, fileName: safeName, md5, size, url: `/upload/file/${fileHash}` })
    } catch (e) {
      respondError(res, 500, '合并失败', String(e?.message || e))
    }
  })

  // 查询上传状态
  app.get('/upload/status', async (req, res) => {
    try {
      const fileHash = String(req.query.fileHash || '')
      if (!isValidHash(fileHash)) return respondError(res, 400, 'fileHash非法')
      const { base, meta } = getUploadPathsByHash(fileHash)
      const uploaded = await listUploadedChunks(fileHash)
      let completed = false
      let completeInfo = null
      if (fs.existsSync(meta)) {
        completed = true
        try { completeInfo = await fse.readJSON(meta) } catch {}
      }
      res.json({ ok: true, uploaded, completed, completeInfo })
    } catch (e) {
      respondError(res, 500, '查询状态失败', String(e?.message || e))
    }
  })

  // 取消并清理（删除分片与最终文件）
  app.post('/upload/cancel', express.json({ limit: '1mb' }), async (req, res) => {
    try {
      const { fileHash } = req.body || {}
      if (!isValidHash(fileHash)) return respondError(res, 400, 'fileHash非法')
      const { base } = getUploadPathsByHash(fileHash)
      await fse.remove(base)
      res.json({ ok: true })
    } catch (e) {
      respondError(res, 500, '取消失败', String(e?.message || e))
    }
  })

  // 下载或预览最终文件
  app.get('/upload/file/:fileHash', async (req, res) => {
    try {
      const fileHash = String(req.params.fileHash || '')
      if (!isValidHash(fileHash)) return respondError(res, 400, 'fileHash非法')
      const { base, meta } = getUploadPathsByHash(fileHash)
      if (!fs.existsSync(meta)) return respondError(res, 404, '文件未合并完成')
      const info = await fse.readJSON(meta).catch(() => null)
      if (!info) return respondError(res, 500, '读取元数据失败')
      const finalPath = path.join(base, sanitizeFileName(info.fileName))
      if (!fs.existsSync(finalPath)) return respondError(res, 404, '文件不存在')
      const mimeType = mime.getType(finalPath) || 'application/octet-stream'
      res.setHeader('Content-Type', mimeType)
      res.setHeader('Content-Length', String((await fse.stat(finalPath)).size))
      const rs = fs.createReadStream(finalPath)
      rs.on('error', () => respondError(res, 500, '读取文件失败'))
      rs.pipe(res)
    } catch (e) {
      respondError(res, 500, '下载失败', String(e?.message || e))
    }
  })

  // 简单静态资源：演示客户端
  app.use('/demo', express.static(path.join(__dirname)))

  // 全局未捕获错误保护
  app.use((err, req, res, next) => {
    // 兜底错误处理
    respondError(res, 500, '服务器内部错误', String(err?.message || err))
  })

  return app
}

/**
 * 启动HTTP服务器
 * @returns {Promise<void>} 无返回
 */
async function startServer () {
  await ensureDir(UPLOAD_ROOT)
  const app = createApp()
  await new Promise(resolve => {
    app.listen(PORT, HOST, () => {
      console.log(`大文件上传服务已启动: http://${HOST}:${PORT}`)
      console.log('演示页面: /demo/client.html')
      resolve()
    })
  })
}

// 仅在直接运行时启动服务
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename
if (isDirectRun) {
  startServer().catch(err => {
    console.error('启动失败:', err)
    process.exit(1)
  })
}

