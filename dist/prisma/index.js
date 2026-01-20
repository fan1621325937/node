import { PrismaClient } from './generated/prisma/client.ts';
import 'dotenv/config';
const prisma = new PrismaClient();
async function main() {
    console.log('🚀 开始 Prisma 学习示例...');
    // 1. 清理旧数据 (可选，为了保持示例纯净)
    // 注意：生产环境慎用 deleteMany
    await prisma.post.deleteMany();
    await prisma.profile.deleteMany();
    await prisma.user.deleteMany();
    console.log('🧹 已清理旧数据');
    // 2. 创建数据 (Create with Nested Writes)
    // 创建一个用户，同时创建他的个人简介和两篇文章
    const newUser = await prisma.user.create({
        data: {
            name: 'Alice',
            email: 'alice@example.com',
            profile: {
                create: {
                    bio: '我是一个热爱编程的 Prisma 学习者',
                },
            },
            posts: {
                create: [
                    {
                        title: 'Prisma 初体验',
                        content: 'Prisma 是一个非常棒的 ORM 工具！',
                        published: true,
                    },
                    {
                        title: 'Node.js 学习笔记',
                        content: 'Node.js 让 JavaScript 可以在服务端运行。',
                        published: false,
                    },
                ],
            },
        },
    });
    console.log('✨ 创建用户及其关联数据成功:', newUser);
    // 3. 创建另一个用户用于后续演示
    await prisma.user.create({
        data: {
            name: 'Bob',
            email: 'bob@example.com',
            posts: {
                create: {
                    title: 'Bob 的日记',
                    content: '今天天气不错。',
                    published: true,
                },
            },
        },
    });
    // 4. 查询数据 (Read with Relations)
    // 查询所有用户，包含他们的 Profile 和 Posts
    const allUsers = await prisma.user.findMany({
        include: {
            profile: true,
            posts: true,
        },
    });
    console.dir(allUsers, { depth: null });
    // 5. 更新数据 (Update)
    // 将 Alice 的第二篇文章发布状态改为 true
    // 首先找到那篇文章 (这里为了演示简单，先查出来再改，实际可以直接 update)
    const alice = await prisma.user.findUnique({
        where: { email: 'alice@example.com' },
        include: { posts: true },
    });
    if (alice && alice.posts.length > 1) {
        const postToUpdate = alice.posts[1];
        const updatedPost = await prisma.post.update({
            where: { id: postToUpdate.id },
            data: { published: true },
        });
        console.log('📝 更新文章状态成功:', updatedPost);
    }
    // 6. 过滤查询 (Filtering)
    // 查找所有包含 "Prisma" 关键词且已发布的文章
    const filteredPosts = await prisma.post.findMany({
        where: {
            OR: [
                { title: { contains: 'Prisma' } },
                { content: { contains: 'Prisma' } },
            ],
            published: true,
        },
    });
    console.log('🔍 过滤查询结果 (包含 "Prisma"):', filteredPosts);
    // 7. 分页查询 (Pagination)
    // 取出第 1 页，每页 1 条数据 (Cursor-based or Offset-based)
    // 这里演示 Offset-based (skip/take)
    const firstPage = await prisma.post.findMany({
        skip: 0,
        take: 1,
        orderBy: {
            id: 'asc',
        },
    });
    console.log('📄 分页查询 (第1页):', firstPage);
    const secondPage = await prisma.post.findMany({
        skip: 1,
        take: 1,
        orderBy: {
            id: 'asc',
        },
    });
    console.log('📄 分页查询 (第2页):', secondPage);
    // 8. 删除数据 (Delete)
    // 删除 Bob
    // 注意：如果有关联数据且未设置 onDelete: Cascade，可能需要先删除关联数据
    // 当前 schema 中 Post 关联 User，默认 Restrict? 让我们试试。
    // 如果删除失败，我们会捕获错误。
    try {
        const bob = await prisma.user.findUnique({ where: { email: 'bob@example.com' } });
        if (bob) {
            // 先手动删除 Bob 的文章 (因为没有配置 Cascade)
            await prisma.post.deleteMany({
                where: { authorId: bob.id }
            });
            const deletedUser = await prisma.user.delete({
                where: { email: 'bob@example.com' },
            });
            console.log('🗑️ 删除用户成功:', deletedUser);
        }
    }
    catch (e) {
        console.error('❌ 删除用户失败:', e);
    }
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
