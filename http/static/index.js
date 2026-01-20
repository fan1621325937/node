const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
// 导入mime
const mime = require("mime").default;
console.log(mime, "mime");

const server = http.createServer((req, res) => {
  const { method, url } = req;

  if (method === "GET" && url.startsWith("/static")) {
    // 安全性注意：实际生产中需要防止目录遍历攻击 (如 ../../)
    const fullPath = path.join(__dirname, "..", url);
    console.log(fullPath, "fullPath");

    // 获取文件后缀名
    const ext = path.extname(fullPath).toLowerCase();
    // 根据后缀名获取 Content-Type，如果没有匹配则使用默认二进制流
    const contentType = mime.getType(ext) || "application/octet-stream";
    fs.readFile(fullPath, (err, data) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("404 Not Found");
      } else {
        res.writeHead(200, { "Content-Type": contentType });
        res.end(data);
      }
    });
  } else {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("404 Not Found");
  }
});

server.listen(3000, () => {
  console.log("Server running at http://localhost:3000/");
});
