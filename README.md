# 智向 · SkillVector 前端

智向 AI 职业发展导航与模拟面试平台的 Web 客户端，使用 React、TypeScript 和 Vite。

## 本地开发

```bash
npm ci
npm run dev
```

开发服务器默认打印本地访问地址。

## 生产构建

```bash
npm run build
npm run preview
```

## 页面

- 首页直接提问，或进入岗位需求、技能档案、简历、模拟面试准备区。学生端默认四个栏目；登录后由服务端返回的 `teacher` 角色决定是否显示人才推荐。
- 首页、侧栏和窄屏抽屉共用一个输入框和消息列表。会话、草稿和栏目笔记保存在内存，刷新后清空；手动选择的主题保存在本地。
- 简历栏可在本机预览作品图片，不会上传。语音输入依赖浏览器的中文语音识别与麦克风授权；停止后可修改草稿，取消不会写入。

## API 对接

默认启动静态前端，不发送问题到外部服务，也不生成模拟回复。要连接后端，在构建或启动 Vite 前设置 `VITE_API_BASE_URL`（例如同源 `/api/v1`）。不要在 `VITE_*` 变量中存放模型密钥。

当前客户端使用 JSON 协议：`POST /auth/login` 返回 `access_token`，`GET /me` 返回 `role`；`POST /assistant/conversations` 返回 `id`，`POST /assistant/conversations/{id}/messages` 接受 `{ "content": "…" }` 并返回 `{ "content": "…" }`。登录令牌只存内存。权限与会话所有权由服务端检查。

此子模块不提供模型推理、简历导出或实时面试服务。
