import fs from "fs";
import mysql from "mysql2/promise"; // 使用 promise 版本的 mysql2
import yaml from "js-yaml";
import express from "express";

// 读取数据库配置文件
const dbConfig = yaml.load(fs.readFileSync("../db.config.yaml", "utf8"));
console.log(dbConfig, "https://www.dmzshequ.com/");

// 创建数据库连接池
// 使用连接池可以提高性能，自动管理连接的创建和释放
const pool = mysql.createPool({
  ...dbConfig.db,
  waitForConnections: true, // 等待连接可用
  connectionLimit: 10, // 最大连接数
  queueLimit: 0, // 队列限制，0 表示无限制
});

const app = express();
const port = 3000;
app.use(express.json()); // 解析 JSON 请求体

// 添加错误处理中间件，捕获 JSON 解析错误
app.use((err, req, res, next) => {
  console.log(err, "err");

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    console.error("JSON 解析错误:", err.message);
    return res.status(400).send({
      code: 400,
      message: "JSON 格式错误，请检查请求体是否为有效的 JSON 格式",
    });
  }
  next();
});

/**
 * 初始化数据库
 * 检查并创建 users 表，如果不存在的话
 */
async function initDB() {
  try {
    const connection = await pool.getConnection();
    try {
      // 创建 users 表的 SQL 语句
      // 包含 id, name, age, email, address 字段
      const createTableQuery = `
        CREATE TABLE IF NOT EXISTS users (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          age INT,
          email VARCHAR(255),
          address VARCHAR(255)
        )
      `;
      await connection.query(createTableQuery);
      console.log("数据库初始化完成: users 表已就绪");
    } finally {
      connection.release(); // 释放连接回连接池
    }
  } catch (err) {
    console.error("数据库初始化失败:", err);
  }
}

// 启动服务器
app.listen(port, async () => {
  await initDB(); // 启动时初始化数据库
  console.log(`Example app listening at http://localhost:${port}`);
});

/**
 * 处理根路径的 GET 请求
 * 查询 users 表中的所有数据并返回
 */
app.get("/", async (req, res) => {
  try {
    const sqlQuery = "SELECT * FROM users";
    // 使用 await 等待查询结果
    const [data] = await pool.query(sqlQuery);
    res.send(data);
  } catch (err) {
    console.error("查询数据库错误:", err);
    res.status(500).send("Internal Server Error");
  }
});
// 根据ID查询
app.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const sqlQuery = "SELECT * FROM users WHERE id = ?";
    // 使用 await 等待查询结果
    const [data] = await pool.query(sqlQuery, [id]);
    res.send({
      message: "查询成功",
      count: data.length,
      code: 200,
      data,
    });
  } catch (err) {
    console.error("查询数据库错误:", err);
    res.status(500).send("Internal Server Error");
  }
});

// 新增用户
app.post("/", async (req, res) => {
  try {
    const { name, age, address } = req.body;
    const sqlQuery = "INSERT INTO users (name, age, address) VALUES (?, ?, ?)";
    // 使用 await 等待查询结果
    const [result] = await pool.query(sqlQuery, [name, age, address]);
    res.send({
      message: "新增成功",
      count: result.affectedRows,
      code: 200,
      data: {
        id: result.insertId,
        name,
        age,
        address,
      },
    });
  } catch (err) {
    console.error("查询数据库错误:", err);
    res.status(500).send("Internal Server Error");
  }
});

// 更新接口
app.post("/update", async (req, res) => {
  try {
    const { name, age, address, id } = req.body;
    // 校验id是否存在
    if (!id) {
      return res.status(400).send("ID 不能为空");
    }
    const sqlQuery =
      "UPDATE users SET name = ?, age = ?, address = ? WHERE id = ?";
    // 使用 await 等待查询结果
    const [result] = await pool.query(sqlQuery, [name, age, address, id]);
    res.send({
      message: "更新成功",
      count: result.affectedRows,
      code: 200,
      data: {
        id,
        name,
        age,
        address,
      },
    });
  } catch (err) {
    console.error("查询数据库错误:", err);
    res.status(500).send("Internal Server Error");
  }
});

// 删除接口
app.post("/delete", async (req, res) => {
  try {
    const { id } = req.body;
    // 校验id是否存在
    if (!id) {
      return res.status(400).send("ID 不能为空");
    }
    const sqlQuery = "DELETE FROM user WHERE id = ?";
    // 使用 await 等待查询结果
    const [result] = await pool.query(sqlQuery, [id]);
    res.send({
      message: "删除成功",
      count: result.affectedRows,
      code: 200,
      data: {
        id,
      },
    });
  } catch (err) {
    console.error("查询数据库错误:", err);
    res.status(500).send("Internal Server Error");
  }
});
