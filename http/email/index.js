import nodemailer from "nodemailer";
import http from "http";
import url from "url";
import fs from "fs";
import yaml from "js-yaml";

// 读取配置文件
const config = yaml.load(fs.readFileSync("./mail.yaml", "utf8"));
console.log(config, "config");

// 配置qq邮箱服务
const transporter = nodemailer.createTransport({
  host: "smtp.qq.com",
  port: 465,
  secure: true,
  auth: {
    user: config.user,
    pass: config.pass,
  },
});

const server = http.createServer((req, res) => {
  const { method, url } = req;
  if (method === "POST" && url === "/send") {
    let str = "";
    // req.on用来监听事件然后执行回调函数
    req.on("data", (chunk) => {
      str += chunk;
    });
    req.on("end", () => {
      console.log("Content-Type:", req.headers["content-type"]);
      // console.log("Received body:", str);

      if (req.headers["content-type"] !== "application/json") {
        res.statusCode = 400;
        res.end("Error: Please set Content-Type to application/json");
        return;
      }

      try {
        const { to, subject, text } = JSON.parse(str);
        let result = transporter.sendMail({
          from: config.user,
          to,
          subject,
          text,
        });
        console.log(result, "result");

        if (result) {
          res.end("success");
        }
      } catch (err) {
        console.error("Error parsing JSON:", err);
        res.statusCode = 400;
        res.end("Invalid JSON");
      }
    });
  }
});

server.listen(3000, () => {
  console.log("Server running at http://127.0.0.1:3000/");
});
