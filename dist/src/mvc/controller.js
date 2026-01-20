var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import 'reflect-metadata';
import { controller, httpGet, httpPost, httpPut, httpDelete, requestBody, requestParam, queryParam, BaseHttpController } from 'inversify-express-utils';
import { inject } from 'inversify';
import { TYPES } from './services.js';
import { PostDto } from './post.dto.js';
/**
 * MVC 控制器：文章相关接口
 */
let PostController = class PostController extends BaseHttpController {
    service;
    /**
     * 构造函数，注入服务
     * @param {IPostService} service 文章服务实例
     */
    constructor(service) {
        super();
        this.service = service;
    }
    /**
     * 创建文章
     * @param {any} body 请求体，包含 title/content/authorId
     * @returns {Promise<any>} 返回创建结果 JSON
     * @throws {Error} 参数校验或数据库错误
     */
    async create(body) {
        try {
            const dto = PostDto.fromBody(body);
            const post = await this.service.create(dto);
            return this.json({ code: 200, message: 'success', data: post });
        }
        catch (error) {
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
    async list(page = 1, pageSize = 10, keyword) {
        try {
            const data = await this.service.list(Number(page ?? 1), Number(pageSize ?? 10), keyword);
            return this.json({ code: 200, message: 'success', data });
        }
        catch (error) {
            return this.json({ code: 500, message: String(error) }, 500);
        }
    }
    /**
     * 获取文章详情
     * @param {number} id 文章ID
     * @returns {Promise<any>} 返回详情 JSON
     * @throws {Error} 查询错误
     */
    async detail(id) {
        try {
            const data = await this.service.get(Number(id));
            if (!data)
                return this.json({ code: 404, message: '文章不存在' }, 404);
            return this.json({ code: 200, message: 'success', data });
        }
        catch (error) {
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
    async update(id, body) {
        try {
            const data = await this.service.update(Number(id), { title: body?.title, content: body?.content, authorId: body?.authorId });
            return this.json({ code: 200, message: 'success', data });
        }
        catch (error) {
            return this.json({ code: 500, message: String(error) }, 500);
        }
    }
    /**
     * 删除文章
     * @param {number} id 文章ID
     * @returns {Promise<any>} 返回删除结果 JSON
     * @throws {Error} 删除错误
     */
    async remove(id) {
        try {
            const data = await this.service.remove(Number(id));
            return this.json({ code: 200, message: 'success', data });
        }
        catch (error) {
            return this.json({ code: 500, message: String(error) }, 500);
        }
    }
};
__decorate([
    httpPost('/'),
    __param(0, requestBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PostController.prototype, "create", null);
__decorate([
    httpGet('/'),
    __param(0, queryParam('page')),
    __param(1, queryParam('pageSize')),
    __param(2, queryParam('keyword')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], PostController.prototype, "list", null);
__decorate([
    httpGet('/:id'),
    __param(0, requestParam('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", Promise)
], PostController.prototype, "detail", null);
__decorate([
    httpPut('/:id'),
    __param(0, requestParam('id')),
    __param(1, requestBody()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", Promise)
], PostController.prototype, "update", null);
__decorate([
    httpDelete('/:id'),
    __param(0, requestParam('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", Promise)
], PostController.prototype, "remove", null);
PostController = __decorate([
    controller('/mvc/post'),
    __param(0, inject(TYPES.PostService)),
    __metadata("design:paramtypes", [Object])
], PostController);
export { PostController };
