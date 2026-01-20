import express from "express";
const app = express();
// 初始化防盗链
// "http://localhost:3000",
const whiteList = ["http://127.0.0.1:3000"];
const checkLeeching = (req, res, next) => {
  //   console.log(req.headers, "headers");
  const referer = req.headers.referer;
  console.log(referer, "referer");

  if (whiteList.includes(referer)) {
    next();
  } else {
    res.status(403).send("非法请求");
  }
};

// 防盗链必须在静态资源托管之前
app.use("/static", checkLeeching);
app.use("/static", express.static("static"));

app.listen(3000, () => {
  console.log("服务开启地址是 http://localhost:3000");
});
