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
 * 新增文章
 * @param {import('express').Request} req 请求对象，body包含title、content、authorId
 * @param {import('express').Response} res 响应对象
 * @returns {Promise<void>} 返回创建的文章
 * @throws {Error} 当参数缺失或数据库写入失败
 */
router.post("/", async (req, res) => {
  try {
    const { title, content, authorId } = req.body || {};
    if (!title || !content || !authorId) {
      return res.status(400).json({ code: 400, message: "title、content、authorId 为必填" });
    }
    const post = await prisma.post.create({ data: { title, content, authorId: Number(authorId) } });
    res.json({ code: 200, message: "success", data: post });
  } catch (error) {
    res.status(500).json({ code: 500, message: String(error) });
  }
});

/**
 * 文章列表
 * @param {import('express').Request} req 请求对象，query可包含page、pageSize、keyword
 * @param {import('express').Response} res 响应对象
 * @returns {Promise<void>} 返回分页后的文章列表
 * @throws {Error} 查询失败
 */
router.get("/", async (req, res) => {
  try {
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 10);
    const keyword = String(req.query.keyword ?? "").trim();
    const skip = (page - 1) * pageSize;
    const where = keyword
      ? { OR: [{ title: { contains: keyword } }, { content: { contains: keyword } }] }
      : {};
    const [items, total] = await Promise.all([
      prisma.post.findMany({ skip, take: pageSize, where, orderBy: { id: "desc" }, include: { author: true } }),
      prisma.post.count({ where }),
    ]);
    res.json({ code: 200, message: "success", data: { items, total, page, pageSize } });
  } catch (error) {
    res.status(500).json({ code: 500, message: String(error) });
  }
});

/**
 * 文章详情
 * @param {import('express').Request} req 请求对象，params.id 为文章ID
 * @param {import('express').Response} res 响应对象
 * @returns {Promise<void>} 返回文章详情
 * @throws {Error} 查询失败或未找到
 */
router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const post = await prisma.post.findUnique({ where: { id }, include: { author: true } });
    if (!post) return res.status(404).json({ code: 404, message: "文章不存在" });
    res.json({ code: 200, message: "success", data: post });
  } catch (error) {
    res.status(500).json({ code: 500, message: String(error) });
  }
});

/**
 * 更新文章
 * @param {import('express').Request} req 请求对象，params.id，body可包含title、content
 * @param {import('express').Response} res 响应对象
 * @returns {Promise<void>} 返回更新后的文章
 * @throws {Error} 更新失败
 */
router.put("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { title, content } = req.body || {};
    const post = await prisma.post.update({ where: { id }, data: { title, content } });
    res.json({ code: 200, message: "success", data: post });
  } catch (error) {
    res.status(500).json({ code: 500, message: String(error) });
  }
});

/**
 * 删除文章
 * @param {import('express').Request} req 请求对象，params.id 为文章ID
 * @param {import('express').Response} res 响应对象
 * @returns {Promise<void>} 返回删除结果
 * @throws {Error} 删除失败
 */
router.delete("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const post = await prisma.post.delete({ where: { id } });
    res.json({ code: 200, message: "success", data: post });
  } catch (error) {
    res.status(500).json({ code: 500, message: String(error) });
  }
});

export default router;
