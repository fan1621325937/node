// shortid使用案例
import shortid from "shortid";
import express from "express";
import knex from "knex";

const db = knex({
  client: "mysql2",
  connection: {
    host: "127.0.0.1",
    port: 3306,
    user: "root",
    password: "fan99718",
    database: "nodestudy",
  },
});

const app = express();
app.use(express.json());

// 1.接口
app.post("/short", async (req, res) => {
  const { url } = req.body;
  const shortId = shortid.generate();
  await db("short").insert({
    short_id: shortId,
    url,
  });
  res.send({
    shortId,
  });
});
// 获取短码重定向到目标地址
app.get("/:shortId", async (req, res) => {
    console.log(req.params,'req.params');
    
  const { shortId } = req.params;

  const data = await db("short").where({ short_id: shortId }).first();
  console.log(data,'data');
  
  if (data) {
    res.redirect(data.url);
  } else {
    res.status(404).send("Short ID not found");
  }
});

app.listen(3000, () => {
  console.log("Server is running on port 3000");
});

// res.json 和res.send的区别  