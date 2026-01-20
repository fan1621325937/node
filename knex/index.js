import yaml from "js-yaml";
import fs from "fs";
import express from "express";
import knex from "knex";
const yamlConfig = yaml.load(fs.readFileSync("../db.config.yaml", "utf8"));

const db = knex({
  client: "mysql2",
  connection: yamlConfig.db,
});
db.schema.hasTable("user").then((exists) => {
  if (!exists) {
    db.schema
      .createTable("user", (table) => {
        table.increments("id").primary();
        table.string("name");
        table.string("email");
        table.timestamps(true, true);
      })
      .then(() => {
        console.log("Table 'user' created");
      })
      .catch((err) => {
        console.error("Error creating table 'user':", err);
      });
  } else {
    console.log("Table 'user' already exists");
  }
});
const app = express();
app.use(express.json());

// get请求,根据id查询用户
app.get("/", (req, res) => {
// 连表查询 左连接查询加分页  offset表示偏移量,limit表示每页显示的条数
  db.select("user.*", "user_clothes.*")
    .from("user")
    .leftJoin("user_clothes", "user.id", "user_clothes.user_id")
    .then((rows) => {
      res.json(rows);
    });
});

// get请求,根据id查询用户
app.get("/:id", (req, res) => {
  const id = req.params.id;
  db.select("*")
    .from("user")
    .where({ id })
    .then((rows) => {
      if (rows.length > 0) {
        res.json(rows[0]);
      } else {
        res.status(404).json({ error: "User not found" });
      }
    });
});

// post请求,创建用户
app.post("/", (req, res) => {
  const { name, age, address } = req.body;
  db.insert({ name, age, address })
    .into("user")
    .then((ids) => {
      res.status(201).json({ id: ids[0] });
    })
    .catch((err) => {
      res.status(500).json({ error: "Error creating user" });
    });
});
//

//启动服务
app.listen(3000, () => {
  console.log("Server is running on port 3000");
});
