import cors from 'cors'
import express from 'express'
import fs from 'fs'
 
// 强缓存
const app = express()
app.use(cors())
app.use(express.static('dist'))
// 协商缓存
app.get('/api/data', (req, res) => {

  const filePath = './data.json'
  const fileStats = fs.statSync(filePath)
  const lastModified = fileStats.mtime.toUTCString()
  const ifModifiedSince = req.headers['if-modified-since']

  if (ifModifiedSince === lastModified) {
    res.status(304).end()
  } else {
    res.setHeader('Last-Modified', lastModified)
    res.json({ name: 'John Doe' })
  }
})



app.listen(3000, () => {
  console.log('Server is running on port 3000')
})