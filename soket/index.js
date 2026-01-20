import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";

// 常量：服务器端口
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

/**
 * 获取当前模块所在目录
 * @returns {string} 当前文件所在目录的绝对路径
 * @throws {Error} 当无法解析当前文件路径时抛出异常
 */
function getCurrentDirname() {
  const __filename = fileURLToPath(import.meta.url);
  return path.dirname(__filename);
}

/**
 * 创建并配置 Express 应用
 * @returns {import('express').Express} 已配置的 Express 实例
 * @throws {Error} 当中间件或路由注册失败时抛出异常
 */
function createApp() {
  const app = express();
  const __dirname = getCurrentDirname();

  // 静态资源托管到当前目录（soket文件夹）
  app.use(express.static(__dirname));

  // 首页返回聊天页面
  app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
  });

  return app;
}

/**
 * 格式化聊天消息
 * @param {string} user 用户名
 * @param {string} text 消息内容
 * @returns {{user:string,text:string,time:string}} 包含用户名、消息文本与时间的对象
 * @throws {Error} 当输入参数无效（例如空文本）时抛出异常
 */
function formatMessage(user, text) {
  const cleaned = String(text || "").trim();
  if (!cleaned) {
    throw new Error("消息内容不能为空");
  }
  const time = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  return { user, text: cleaned, time };
}

/**
 * 获取当前在线人数
 * @param {Server} io Socket.IO服务实例
 * @returns {number} 当前在线的socket数量
 */
function getOnlineCount(io) {
  return io.of("/").sockets.size;
}

/**
 * 注册 Socket.IO 事件处理
 * @param {Server} io Socket.IO服务实例
 * @returns {void} 无返回值
 */
function registerSocketHandlers(io) {
  const users = new Map(); // socket.id -> username // 存储用户ID到用户名的映射

  io.on("connection", (socket) => {
    // 加入事件：设置用户名，并广播系统消息
    socket.on("join", (usernameRaw) => {
      const username = String(usernameRaw || "匿名用户").trim() || "匿名用户";
      users.set(socket.id, username);

      io.emit("system", {
        type: "join",
        user: username,
        count: getOnlineCount(io),
      });
    });

    // 消息事件：广播到所有连接
    socket.on("message", (text) => {
      const username = users.get(socket.id) || "匿名用户";
      try {
        const msg = formatMessage(username, text);
        io.emit("chat", msg);
      } catch (err) {
        // 可选择返回错误给客户端
        socket.emit("errorMsg", String(err?.message || err));
      }
    });

    // 断开连接：广播离开系统消息
    socket.on("disconnect", () => {
      const username = users.get(socket.id) || "匿名用户";
      users.delete(socket.id);
      io.emit("system", {
        type: "leave",
        user: username,
        count: getOnlineCount(io),
      });
    });
  });
}

/**
 * 启动HTTP与Socket.IO服务器
 * @returns {void} 无返回值
 * @throws {Error} 当服务器监听失败时抛出异常
 */
function startServer() {
  const app = createApp();
  const httpServer = createServer(app);
  const io = new Server(httpServer);

  registerSocketHandlers(io);

  httpServer.listen(PORT, () => {
    console.log(`Simple Chat Room running: http://localhost:${PORT}/`);
  });
}

// 程序入口
startServer();
