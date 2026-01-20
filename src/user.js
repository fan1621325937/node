import express from "express";
import { PrismaClient } from "@prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import dotenv from "dotenv";
import path from "path";

const router = express.Router();

// 优先加载 prisma/.env（与 Prisma 配置保持一致）
dotenv.config({ path: path.resolve(process.cwd(), "prisma/.env") });

// 基于环境变量创建 MariaDB/MySQL 适配器（从 DATABASE_URL 解析）
let adapter;
try {
  const dbUrl = process.env.DATABASE_URL ?? "";
  const u = new URL(dbUrl);
  adapter = new PrismaMariaDb({
    host: u.hostname || "localhost",
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username || "root"),
    password: decodeURIComponent(u.password || ""),
    database: (u.pathname || "/").slice(1) || "",
  });
} catch (e) {
  adapter = new PrismaMariaDb({ host: "localhost", port: 3306 });
}

const prisma = new PrismaClient({ adapter });

/**
 * 用户登录（示例）
 * @param {import('express').Request} req 请求对象，包含JSON体
 * @param {import('express').Response} res 响应对象
 * @returns {void} 无返回值，直接响应JSON
 * @throws {Error} 登录校验异常
 */
router.post("/login", (req, res) => {
  res.json({
    code: 200,
    message: "success",
    data: {
      info: "登录成功",
    },
  });
});

/**
 * 创建用户
 * @param {import('express').Request} req 请求对象，body包含name、email
 * @param {import('express').Response} res 响应对象
 * @returns {Promise<void>} 响应创建的用户
 * @throws {Error} 当参数缺失或数据库写入失败
 */
router.post("/", async (req, res) => {
  try {
    const { name, email } = req.body || {};
    if (!name || !email) {
      return res.status(400).json({ code: 400, message: "name 和 email 为必填" });
    }
    // 预检唯一约束：邮箱重复直接返回 409
    const existed = await prisma.user.findUnique({ where: { email } });
    if (existed) {
      return res.status(409).json({ code: 409, message: "邮箱已存在", data: { email } });
    }
    const user = await prisma.user.create({ data: { name, email } });
    res.json({ code: 200, message: "success", data: user });
  } catch (error) {
    // 捕获 Prisma 唯一约束错误
    if (error?.code === "P2002") {
      return res.status(409).json({ code: 409, message: "唯一约束冲突：邮箱已存在" });
    }
    res.status(500).json({ code: 500, message: String(error) });
  }
});

/**
 * 获取用户列表
 * @param {import('express').Request} req 请求对象，query可包含page、pageSize
 * @param {import('express').Response} res 响应对象
 * @returns {Promise<void>} 响应分页后的用户列表
 * @throws {Error} 查询失败
 */
router.get("/", async (req, res) => {
  try {
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 10);
    const skip = (page - 1) * pageSize;
    const [items, total] = await Promise.all([
      prisma.user.findMany({ skip, take: pageSize, orderBy: { id: "desc" } }),
      prisma.user.count(),
    ]);
    res.json({ code: 200, message: "success", data: { items, total, page, pageSize } });
  } catch (error) {
    res.status(500).json({ code: 500, message: String(error) });
  }
});

/**
 * 获取用户详情
 * @param {import('express').Request} req 请求对象，params.id 为用户ID
 * @param {import('express').Response} res 响应对象
 * @returns {Promise<void>} 响应用户详情
 * @throws {Error} 查询失败或未找到
 */
router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const user = await prisma.user.findUnique({ where: { id }, include: { posts: true } });
    if (!user) return res.status(404).json({ code: 404, message: "用户不存在" });
    res.json({ code: 200, message: "success", data: user });
  } catch (error) {
    res.status(500).json({ code: 500, message: String(error) });
  }
});

/**
 * 更新用户
 * @param {import('express').Request} req 请求对象，params.id，body可包含name、email
 * @param {import('express').Response} res 响应对象
 * @returns {Promise<void>} 响应更新后的用户
 * @throws {Error} 更新失败
 */
router.put("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, email } = req.body || {};
    const user = await prisma.user.update({ where: { id }, data: { name, email } });
    res.json({ code: 200, message: "success", data: user });
  } catch (error) {
    if (error?.code === "P2002") {
      return res.status(409).json({ code: 409, message: "唯一约束冲突：邮箱已存在" });
    }
    res.status(500).json({ code: 500, message: String(error) });
  }
});

/**
 * 删除用户
 * @param {import('express').Request} req 请求对象，params.id 为用户ID
 * @param {import('express').Response} res 响应对象
 * @returns {Promise<void>} 响应删除结果
 * @throws {Error} 删除失败
 */
router.delete("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    // 先删除关联的帖子，避免外键约束失败
    await prisma.post.deleteMany({ where: { authorId: id } });
    const user = await prisma.user.delete({ where: { id } });
    res.json({ code: 200, message: "success", data: user });
  } catch (error) {
    res.status(500).json({ code: 500, message: String(error) });
  }
});

export default router;
