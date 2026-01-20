/**
 * 文章数据传输对象
 */
export class PostDto {
    /** 标题 */
    title;
    /** 内容 */
    content;
    /** 作者ID */
    authorId;
    /**
     * 构造函数
     * @param {string} title 标题
     * @param {string} content 内容
     * @param {number} authorId 作者ID
     */
    constructor(title, content, authorId) {
        this.title = title;
        this.content = content;
        this.authorId = authorId;
    }
    /**
     * 从请求体创建 DTO
     * @param {any} body 原始请求体
     * @returns {PostDto} 构建后的 DTO
     * @throws {Error} 当缺少必填字段时抛出异常
     */
    static fromBody(body) {
        const { title, content, authorId } = body ?? {};
        if (!title || !content || authorId === undefined) {
            throw new Error("缺少必填字段：title/content/authorId");
        }
        return new PostDto(String(title), String(content), Number(authorId));
    }
    /**
     * 校验 DTO 合法性
     * @returns {string[]} 返回错误信息数组，空数组表示通过
     */
    validate() {
        const errors = [];
        if (!this.title || this.title.length < 1)
            errors.push("标题不能为空");
        if (!this.content || this.content.length < 1)
            errors.push("内容不能为空");
        if (!Number.isFinite(this.authorId) || this.authorId <= 0)
            errors.push("作者ID必须为正整数");
        return errors;
    }
}
