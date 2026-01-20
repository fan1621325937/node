/**
 * @param {import('express').Request} req 接受前端传来的数据
 * @param {import('express').Response} res 返回给前端的数据
 * @param {import('express').NextFunction} next 下一个中间件
 */
import log4js from "log4js";
import path from "path";
import { fileURLToPath } from "url";

// 兼容 ES 模块环境的 __dirname 获取
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

log4js.configure({
  appenders: {
    console: { type: "console" }, //控制台输出
    file: { type: "file", filename: path.join(__dirname, "logs/app.log") }, //文件输出
  },
  categories: {
    default: { appenders: ["console", "file"], level: "info" }, //默认输出
  },
});
const logger = log4js.getLogger();

const loggerMiddleware = (req, res, next) => {
  
  const { method, url, body } = req;
  console.log(body,'body');
  console.log(method, "请求method");
  console.log(url, "请求url");


  
  // 记录所有请求，或者根据需求过滤
  if (method === "POST" && url === "/user/login") {
    logger.info(`[${method}] ${url}`, JSON.stringify(body));
  }
  next();
};

export default loggerMiddleware;
