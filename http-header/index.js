import http from "http";
import fs from "fs";
import path from "path";
import url from "url";

// 创建 HTTP 服务器
const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // 1. CORS (跨域资源共享) 设置  跨域是指域名 端口 协议 不同
  // 允许所有来源访问 (生产环境建议指定具体域名)
  res.setHeader("Access-Control-Allow-Origin", "*");
  // 允许的 HTTP 方法
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  // 允许的自定义 Header
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  // 处理预检请求 (OPTIONS)
  if (req.method === "OPTIONS") {
    res.statusCode = 204; // No Content
    return res.end();
  }

  // 路由分发
  if (pathname === "/cors") {
    // 演示 CORS
    res.setHeader("Content-Type", "application/json");
    return res.end(
      JSON.stringify({ message: "CORS 请求成功！", method: req.method })
    );
  } else if (pathname === "/json") {
    // 2. Content-Type: application/json
    // res.setHeader("Content-Type", "application/json; charset=utf-8");
    const data = {
      name: "Node.js 学习",
      type: "JSON 响应",
      timestamp: Date.now(),
    };
    return res.end(JSON.stringify(data));
  } else if (pathname === "/html") {
    // 2. Content-Type: text/html
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end(
      "<h1>这是 HTML 响应</h1><p>服务器返回了一段 HTML 代码。</p>"
    );
  } else if (pathname === "/cache") {
    // 3. Cache-Control (缓存控制)
    // max-age=10: 客户端缓存 10 秒
    res.setHeader("Cache-Control", "max-age=10");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end(
      `缓存测试：当前服务器时间 ${new Date().toLocaleTimeString()}。如果在 10 秒内刷新，时间应该不变。`
    );
  } else if (pathname === "/no-cache") {
    // 3. Cache-Control: no-store (禁止缓存)
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end(
      `禁止缓存测试：当前服务器时间 ${new Date().toLocaleTimeString()}。每次刷新时间都会变。`
    );
  } else if (pathname === "/redirect") {
    // 4. Redirect (重定向)
    // 302 Found: 临时重定向
    res.statusCode = 302;
    res.setHeader("Location", "/json"); // 重定向到 /json 接口
    return res.end();
  } else if (pathname === "/sse") {
    // 5. Server-Sent Events (SSE)
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders(); // 发送 headers
    // 发送事件
    setInterval(() => {
      res.write(`data: ${new Date().toLocaleTimeString()}\n\n`);
    }, 1000);
  } else {
    // 默认响应
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end(
      "欢迎访问 Node.js HTTP Header 学习案例！请尝试访问 /cors, /json, /html, /cache, /redirect 等路径。"
    );
  }
});

server.listen(3000, () => {
  console.log("Server running at http://127.0.0.1:3000/");
});
