# TS、Node 与前端开发规范

- TS 配置应继承 [tsconfig.base.json](/tsconfig.base.json)，node 26 的 TS 配置参考 [tsconfig.node.json](/tsconfig.node.json)
- 统一使用 pnpm 进行包管理
- 使用 pnpm catalog 统一各包通用依赖版本
- 在 [package.json](/package.json) 中配置 `check:*` 用以类型检查
