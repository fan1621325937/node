import dotenv from "dotenv";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PostDto } from "./post.dto.js";

/**
 * 依赖注入标识常量
 */
export const TYPES = {
  PostService: Symbol.for("PostService"),
};

/**
 * Post 服务接口定义
 */
export interface IPostService {
  /**
   * 创建文章
   * @param {PostDto} dto 文章数据传输对象
   * @returns {Promise<any>} 返回创建后的文章
   * @throws {Error} 当数据库写入失败时抛出异常
   */
  create(dto: PostDto): Promise<any>;

  /**
   * 获取文章列表
   * @param {number} page 页码
   * @param {number} pageSize 每页数量
   * @param {string | undefined} keyword 关键词
   * @returns {Promise<any>} 返回分页数据
   * @throws {Error} 查询失败时抛出异常
   */
  list(page: number, pageSize: number, keyword?: string): Promise<any>;

  /**
   * 获取文章详情
   * @param {number} id 文章ID
   * @returns {Promise<any>} 返回文章详情
   * @throws {Error} 查询失败时抛出异常
   */
  get(id: number): Promise<any>;

  /**
   * 更新文章
   * @param {number} id 文章ID
   * @param {Partial<PostDto>} dto 更新数据
   * @returns {Promise<any>} 返回更新后的文章
   * @throws {Error} 更新失败时抛出异常
   */
  update(id: number, dto: Partial<PostDto>): Promise<any>;

  /**
   * 删除文章
   * @param {number} id 文章ID
   * @returns {Promise<any>} 返回删除结果
   * @throws {Error} 删除失败时抛出异常
   */
  remove(id: number): Promise<any>;
}

/**
 * Post 服务实现
 */
export class PostService implements IPostService {
  /** Prisma 客户端实例 */
  private prisma: PrismaClient;

  /**
   * 构造函数，初始化数据库连接
   * @throws {Error} 当数据库连接初始化失败时抛出异常
   */
  constructor() {
    // 优先加载 prisma/.env（与 Prisma 配置保持一致）
    dotenv.config({ path: path.resolve(process.cwd(), "prisma/.env") });
    const dbUrl = process.env.DATABASE_URL ?? "";
    const u = new URL(dbUrl);
    const adapter = new PrismaMariaDb({
      host: u.hostname || "localhost",
      port: Number(u.port || 3306),
      user: decodeURIComponent(u.username || "root"),
      password: decodeURIComponent(u.password || ""),
      database: (u.pathname || "/").slice(1) || "",
    });
    this.prisma = new PrismaClient({ adapter });
  }

  /**
   * 创建文章
   * @param {PostDto} dto 文章数据传输对象
   * @returns {Promise<any>} 返回创建后的文章
   * @throws {Error} 当参数非法或数据库写入失败时抛出异常
   */
  async create(dto: PostDto): Promise<any> {
    const errors = dto.validate();
    if (errors.length) throw new Error(errors.join(", "));
    return this.prisma.post.create({ data: { title: dto.title, content: dto.content, authorId: dto.authorId } });
  }

  /**
   * 获取文章列表
   * @param {number} page 页码
   * @param {number} pageSize 每页数量
   * @param {string | undefined} keyword 关键词
   * @returns {Promise<any>} 返回分页数据
   * @throws {Error} 查询失败时抛出异常
   */
  async list(page: number, pageSize: number, keyword?: string): Promise<any> {
    const skip = (page - 1) * pageSize;
    const where = keyword
      ? { OR: [{ title: { contains: keyword } }, { content: { contains: keyword } }] }
      : {};
    const [items, total] = await Promise.all([
      this.prisma.post.findMany({ where, skip, take: pageSize, orderBy: { id: "desc" } }),
      this.prisma.post.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  /**
   * 获取文章详情
   * @param {number} id 文章ID
   * @returns {Promise<any>} 返回文章详情
   * @throws {Error} 查询失败时抛出异常
   */
  async get(id: number): Promise<any> {
    return this.prisma.post.findUnique({ where: { id }, include: { author: true } });
  }

  /**
   * 更新文章
   * @param {number} id 文章ID
   * @param {Partial<PostDto>} dto 更新数据
   * @returns {Promise<any>} 返回更新后的文章
   * @throws {Error} 更新失败时抛出异常
   */
  async update(id: number, dto: Partial<PostDto>): Promise<any> {
    return this.prisma.post.update({ where: { id }, data: { title: dto.title, content: dto.content } });
  }

  /**
   * 删除文章
   * @param {number} id 文章ID
   * @returns {Promise<any>} 返回删除结果
   * @throws {Error} 删除失败时抛出异常
   */
  async remove(id: number): Promise<any> {
    return this.prisma.post.delete({ where: { id } });
  }
}
