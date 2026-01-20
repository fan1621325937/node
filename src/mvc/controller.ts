import 'reflect-metadata';
import { controller, httpGet, httpPost, httpPut, httpDelete, requestBody, requestParam, queryParam, BaseHttpController } from 'inversify-express-utils';
import { inject } from 'inversify';
import { TYPES, IPostService } from './services.js';
import { PostDto } from './post.dto.js';

/**
 * MVC 控制器：文章相关接口
 */
@controller('/mvc/post')
export class PostController extends BaseHttpController {
  private service: IPostService;

  /**
   * 构造函数，注入服务
   * @param {IPostService} service 文章服务实例
   */
  constructor(@inject(TYPES.PostService) service: IPostService) {
    super();
    this.service = service;
  }

  /**
   * 创建文章
   * @param {any} body 请求体，包含 title/content/authorId
   * @returns {Promise<any>} 返回创建结果 JSON
   * @throws {Error} 参数校验或数据库错误
   */
  @httpPost('/')
  async create(@requestBody() body: any) {
    try {
      const dto = PostDto.fromBody(body);
      const post = await this.service.create(dto);
      return this.json({ code: 200, message: 'success', data: post });
    } catch (error) {
      return this.json({ code: 400, message: String(error) }, 400);
    }
  }

  /**
   * 获取文章列表
   * @param {number} page 页码
   * @param {number} pageSize 每页数量
   * @param {string} keyword 关键词
   * @returns {Promise<any>} 返回分页列表 JSON
   * @throws {Error} 查询错误
   */
  @httpGet('/')
  async list(@queryParam('page') page = 1, @queryParam('pageSize') pageSize = 10, @queryParam('keyword') keyword?: string) {
    try {
      const data = await this.service.list(Number(page ?? 1), Number(pageSize ?? 10), keyword);
      return this.json({ code: 200, message: 'success', data });
    } catch (error) {
      return this.json({ code: 500, message: String(error) }, 500);
    }
  }

  /**
   * 获取文章详情
   * @param {number} id 文章ID
   * @returns {Promise<any>} 返回详情 JSON
   * @throws {Error} 查询错误
   */
  @httpGet('/:id')
  async detail(@requestParam('id') id: number) {
    try {
      const data = await this.service.get(Number(id));
      if (!data) return this.json({ code: 404, message: '文章不存在' }, 404);
      return this.json({ code: 200, message: 'success', data });
    } catch (error) {
      return this.json({ code: 500, message: String(error) }, 500);
    }
  }

  /**
   * 更新文章
   * @param {number} id 文章ID
   * @param {any} body 请求体，包含 title/content
   * @returns {Promise<any>} 返回更新结果 JSON
   * @throws {Error} 更新错误
   */
  @httpPut('/:id')
  async update(@requestParam('id') id: number, @requestBody() body: any) {
    try {
      const data = await this.service.update(Number(id), { title: body?.title, content: body?.content, authorId: body?.authorId });
      return this.json({ code: 200, message: 'success', data });
    } catch (error) {
      return this.json({ code: 500, message: String(error) }, 500);
    }
  }

  /**
   * 删除文章
   * @param {number} id 文章ID
   * @returns {Promise<any>} 返回删除结果 JSON
   * @throws {Error} 删除错误
   */
  @httpDelete('/:id')
  async remove(@requestParam('id') id: number) {
    try {
      const data = await this.service.remove(Number(id));
      return this.json({ code: 200, message: 'success', data });
    } catch (error) {
      return this.json({ code: 500, message: String(error) }, 500);
    }
  }
}
