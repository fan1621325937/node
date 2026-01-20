/*
 * 上传演示脚本
 * 说明：所有函数均附中文注释，包含参数、返回值和异常说明
 */

// 基础请求函数
/**
 * 发送JSON请求
 * @param {string} url 请求地址
 * @param {any} body 请求体对象
 * @param {number} timeoutMs 超时时间（毫秒）
 * @returns {Promise<any>} 响应JSON
 * @throws {Error} 网络错误或非ok返回
 */
async function postJSON(url, body, timeoutMs) {
  const controller = new AbortController()
  const t = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    })
    const data = await resp.json().catch(() => ({}))
    if (!resp.ok || data?.ok === false) {
      throw new Error(data?.message || `HTTP ${resp.status}`)
    }
    return data
  } finally {
    clearTimeout(t)
  }
}

/**
 * 计算文件整体MD5（增量读取，避免占用过多内存）
 * @param {File} file 文件对象
 * @param {number} chunkSize 分片大小（字节）
 * @returns {Promise<string>} MD5字符串
 * @throws {Error} 读文件失败
 */
async function computeFileMD5(file, chunkSize) {
  const spark = new self.SparkMD5.ArrayBuffer()
  const totalChunks = Math.ceil(file.size / chunkSize)
  let current = 0
  while (current < totalChunks) {
    const start = current * chunkSize
    const end = Math.min(file.size, start + chunkSize)
    const buf = await file.slice(start, end).arrayBuffer()
    spark.append(buf)
    current++
    updateStatus(`MD5计算中：${((current / totalChunks) * 100).toFixed(1)}%`)
  }
  return spark.end()
}

/**
 * 计算单个分片MD5
 * @param {Blob} blob 文件分片
 * @returns {Promise<string>} MD5字符串
 */
async function md5Blob(blob) {
  const spark = new self.SparkMD5.ArrayBuffer()
  const buf = await blob.arrayBuffer()
  spark.append(buf)
  return spark.end()
}

/**
 * 切割文件为分片描述列表
 * @param {File} file 文件对象
 * @param {number} chunkSize 分片大小（字节）
 * @returns {{index:number, start:number, end:number, blob:Blob}[]} 分片列表
 */
function sliceFile(file, chunkSize) {
  const list = []
  const total = Math.ceil(file.size / chunkSize)
  for (let i = 0; i < total; i++) {
    const start = i * chunkSize
    const end = Math.min(file.size, start + chunkSize)
    list.push({ index: i, start, end, blob: file.slice(start, end) })
  }
  return list
}

/**
 * 上传单个分片（带重试与超时）
 * @param {string} fileHash 文件MD5
 * @param {number} totalChunks 分片总数
 * @param {{index:number, blob:Blob}} part 分片信息
 * @param {number} timeoutMs 超时时间
 * @param {number} maxRetry 最大重试次数
 * @returns {Promise<void>} 无返回
 * @throws {Error} 重试后仍失败
 */
async function uploadChunk(fileHash, totalChunks, part, timeoutMs, maxRetry) {
  const chunkMD5 = await md5Blob(part.blob)
  let attempt = 0
  let lastErr = null
  while (attempt <= maxRetry) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const resp = await fetch(`/upload/chunk?fileHash=${fileHash}&chunkIndex=${part.index}&totalChunks=${totalChunks}&chunkMD5=${chunkMD5}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: part.blob,
        signal: controller.signal
      })
      const data = await resp.json().catch(() => ({}))
      if (!resp.ok || data?.ok === false) throw new Error(data?.message || `HTTP ${resp.status}`)
      log(`分片#${part.index} 上传成功 size=${data.size} md5=${data.md5}`)
      return
    } catch (e) {
      lastErr = e
      const backoff = Math.min(1000 * (2 ** attempt), 8000)
      log(`分片#${part.index} 失败：${String(e)}，${attempt < maxRetry ? `重试等待${backoff}ms` : '不再重试'}`)
      if (attempt >= maxRetry) break
      await new Promise(r => setTimeout(r, backoff))
    } finally {
      clearTimeout(timer)
    }
    attempt++
  }
  throw lastErr || new Error('分片上传失败')
}

/**
 * 并发上传所有缺失分片，支持暂停/恢复
 * @param {File} file 文件对象
 * @param {string} fileHash 文件MD5
 * @param {number} chunkSize 分片大小（字节）
 * @param {number[]} existing 已存在的分片索引
 * @param {number} concurrency 并发数
 * @param {number} timeoutMs 超时时间
 * @param {number} retry 重试次数
 * @returns {Promise<void>} 无返回
 */
async function uploadAllChunks(file, fileHash, chunkSize, existing, concurrency, timeoutMs, retry) {
  const parts = sliceFile(file, chunkSize)
  const total = parts.length
  const missing = new Set(parts.map(p => p.index))
  existing.forEach(i => missing.delete(i))

  let uploadedCount = total - missing.size
  updateProgress(uploadedCount, total)

  // 队列控制
  const queue = [...missing.values()].sort((a, b) => a - b)
  const controllers = []
  let paused = false

  /**
   * 暂停上传
   * @returns {void}
   */
  function pause() {
    paused = true
    controllers.forEach(c => c.abort())
    log('上传已暂停')
  }

  /**
   * 恢复上传
   * @returns {Promise<void>}
   */
  async function resume() {
    if (!paused) return
    paused = false
    log('继续上传')
    await schedule()
  }

  // 挂到全局，供按钮控制
  window.__uploadCtl = { pause, resume }

  async function worker() {
    while (!paused) {
      const next = queue.shift()
      if (next === undefined) return
      const part = parts[next]
      const ctl = new AbortController()
      controllers.push(ctl)
      try {
        await uploadChunk(fileHash, total, part, timeoutMs, retry)
        uploadedCount++
        updateProgress(uploadedCount, total)
      } catch (e) {
        if (paused) return // 被外部中断
        // 失败后重新加入队列，等待下一轮重试（uploadChunk已包含重试，这里仅作为兜底）
        queue.push(next)
        log(`分片#${next} 任务入队重试：${String(e)}`)
      } finally {
        const idx = controllers.indexOf(ctl)
        if (idx >= 0) controllers.splice(idx, 1)
      }
    }
  }

  async function schedule() {
    const workers = []
    for (let i = 0; i < concurrency; i++) {
      workers.push(worker())
    }
    await Promise.all(workers)
  }

  await schedule()
  if (uploadedCount !== total) {
    throw new Error(`上传未完成：${uploadedCount}/${total}`)
  }
}

/**
 * 合并分片
 * @param {string} fileHash 文件MD5
 * @param {string} fileName 文件名
 * @param {number} totalChunks 分片总数
 * @param {number} timeoutMs 超时时间
 * @returns {Promise<{url:string, md5:string}>} 合并结果
 */
async function mergeRequest(fileHash, fileName, totalChunks, timeoutMs) {
  const data = await postJSON('/upload/merge', { fileHash, fileName, totalChunks, expectFileMD5: fileHash }, timeoutMs)
  return { url: data.url, md5: data.md5 }
}

// UI 辅助函数
function log(text) {
  const li = document.createElement('li')
  li.textContent = text
  document.getElementById('log').appendChild(li)
}

function updateProgress(done, total) {
  const percent = ((done / total) * 100).toFixed(2)
  document.getElementById('progressBar').style.width = `${percent}%`
  document.getElementById('progressText').textContent = `进度：${done}/${total}（${percent}%）`
}

function updateStatus(text) {
  document.getElementById('status').textContent = text
}

/**
 * 主流程：选择文件并上传
 * @returns {Promise<void>} 无返回
 */
async function startUploadFlow() {
  const file = document.getElementById('fileInput').files?.[0]
  if (!file) {
    alert('请选择文件')
    return
  }
  const chunkMB = Math.max(1, Number(document.getElementById('chunkSize').value || 5))
  const concurrency = Math.max(1, Number(document.getElementById('concurrency').value || 4))
  const timeoutMs = Math.max(5000, Number(document.getElementById('timeoutSec').value || 30) * 1000)
  const chunkSize = chunkMB * 1024 * 1024

  log(`文件：${file.name} 大小=${file.size}B 分片大小=${chunkMB}MB 并发=${concurrency}`)
  updateStatus('开始计算文件MD5...')
  const fileMD5 = await computeFileMD5(file, chunkSize)
  updateStatus(`文件MD5：${fileMD5}`)

  const init = await postJSON('/upload/init', { fileName: file.name, fileSize: file.size, fileHash: fileMD5, chunkSize }, timeoutMs)
  log(`初始化完成，已存在分片数=${init.uploaded.length} 合并完成=${init.completed}`)
  if (init.completed) {
    updateProgress(init.uploaded.length, Math.ceil(file.size / chunkSize))
    log('服务器已存在完整文件，跳过上传')
    return
  }

  // 控制按钮状态
  document.getElementById('btnPause').disabled = false
  document.getElementById('btnCancel').disabled = false
  document.getElementById('btnStart').disabled = true

  await uploadAllChunks(file, fileMD5, chunkSize, init.uploaded, concurrency, timeoutMs, 3)
  const merge = await mergeRequest(fileMD5, file.name, Math.ceil(file.size / chunkSize), timeoutMs)
  log(`合并完成，MD5=${merge.md5}，可下载：${merge.url}`)

  // 恢复按钮状态
  document.getElementById('btnPause').disabled = true
  document.getElementById('btnCancel').disabled = true
  document.getElementById('btnStart').disabled = false
}

// 取消并清理
/**
 * 取消上传并清理服务端临时数据
 * @param {string} fileHash 文件MD5
 * @param {number} timeoutMs 超时时间
 * @returns {Promise<void>} 无返回
 */
async function cancelUpload(fileHash, timeoutMs) {
  await postJSON('/upload/cancel', { fileHash }, timeoutMs)
  log('服务端临时数据已清理')
}

// 事件绑定
document.getElementById('btnStart').addEventListener('click', () => {
  startUploadFlow().catch(e => alert(`上传失败：${String(e)}`))
})
document.getElementById('btnPause').addEventListener('click', () => {
  window.__uploadCtl?.pause?.()
})
document.getElementById('btnResume').addEventListener('click', () => {
  window.__uploadCtl?.resume?.()
})
document.getElementById('btnCancel').addEventListener('click', async () => {
  const file = document.getElementById('fileInput').files?.[0]
  if (!file) return
  const chunkMB = Math.max(1, Number(document.getElementById('chunkSize').value || 5))
  const timeoutMs = Math.max(5000, Number(document.getElementById('timeoutSec').value || 30) * 1000)
  const chunkSize = chunkMB * 1024 * 1024
  const fileMD5 = await computeFileMD5(file, chunkSize)
  await cancelUpload(fileMD5, timeoutMs)
})

