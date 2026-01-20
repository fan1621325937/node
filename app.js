import "reflect-metadata"; // 引入 reflect-metadata 库，用于装饰器元数据
import 'reflect-metadata';
import express from "express";
// const app = express();
import logger from "./middleware/logger.js";
import user from "./src/user.js";
// 引入 InversifyExpressServer用来 构建 Express 应用
import { InversifyExpressServer } from "inversify-express-utils"; 
// 引入 Container 类，用于依赖注入容器
import { Container } from "inversify";
// 从编译输出导入 MVC 服务与控制器
import { TYPES, PostService } from "./dist/src/mvc/services.js";
import "./dist/src/mvc/controller.js";

const container = new Container();
// 绑定服务到容器，供控制器注入使用
container.bind(TYPES.PostService).to(PostService).inSingletonScope();
// 关闭强制控制器校验（允许无控制器启动；当前已导入控制器）
const server = new InversifyExpressServer(
  container,
  undefined,
  undefined,
  undefined,
  undefined,
  false
);
// 通过 setConfig 注册中间件（在控制器之前）
server.setConfig((app) => {
  /**
   * 解析 JSON 请求体
   * @param {import('express').Express} app Express实例
   * @returns {void}
   */
  app.use(express.json());
  /**
   * 注入日志中间件
   * @param {import('express').Express} app Express实例
   * @returns {void}
   */
  app.use(logger);
  // 复用原有用户路由，方便演示 authorId 关联
  app.use("/user", user);
});
const app = server.build();

// app.use("/user", user);
// app.use("/post", post);

/**
 * 根路径POST提示正确接口，避免误导
 * @param {import('express').Request} req 请求对象，JSON体
 * @param {import('express').Response} res 响应对象
 * @returns {void} 返回405 JSON
 * @throws {Error} 处理异常
 */
app.post("/", (req, res) => {
  res.status(405).json({
    code: 405,
    message: "不支持在根路径POST，请使用 /user 或 /post",
    data: { method: req.method, url: req.url },
  });
});

/**
 * 未匹配路由的兜底处理，返回统一JSON格式
 * @param {import('express').Request} req 请求对象
 * @param {import('express').Response} res 响应对象
 * @returns {void} 返回404 JSON
 */
app.use((req, res) => {
  res.status(404).json({
    code: 404,
    message: "未匹配的路由",
    data: { method: req.method, url: req.url },
  });
});

app.listen(3000, () => {
  console.log("服务开启地址是", "http://localhost:3000");
});
