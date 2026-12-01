## 本地运行与扩展

可直接打开 index.html，推荐在本目录运行 `python -m http.server 8765` 后访问 http://localhost:8765 。无需安装前端依赖或构建。

app.js 的 MODES 注册表提供模式扩展入口；新增模式需同步修改状态初始化和备份校验。预览和导出共用 Canvas 排版指令。
