# 发布和分享指南

本文档说明如何将 Java Class Analyzer MCP 工具分享给他人使用。

## 分享方式

### 方式1: GitHub（推荐）

#### 步骤1: 创建GitHub仓库

```bash
# 在项目根目录
cd .cursor/java-class-analyzer

# 初始化Git（如果还没有）
git init

# 添加文件
git add .

# 提交
git commit -m "Initial commit: Java Class Analyzer MCP"

# 创建GitHub仓库后，添加远程仓库
git remote add origin https://github.com/yourusername/java-class-analyzer-mcp.git

# 推送
git push -u origin main
```

#### 步骤2: 更新package.json

修改 `package.json` 中的信息：

```json
{
  "author": "Your Name <your.email@example.com>",
  "repository": {
    "type": "git",
    "url": "https://github.com/yourusername/java-class-analyzer-mcp.git"
  }
}
```

#### 步骤3: 他人使用

其他人可以通过以下方式使用：

```bash
# 方式A: 克隆到.cursor目录
cd your-project/.cursor
git clone https://github.com/yourusername/java-class-analyzer-mcp.git java-class-analyzer
cd java-class-analyzer
npm install

# 方式B: 使用npx（如果发布到npm）
# 见方式2
```

然后在 `.cursor/mcp.json` 中配置：

```json
{
  "mcpServers": {
    "java-class-analyzer": {
      "command": "node",
      "args": [".cursor/java-class-analyzer/index.js"],
      "env": {}
    }
  }
}
```

---

### 方式2: NPM（公开发布）

#### 步骤1: 准备发布

```bash
# 登录npm（首次需要注册）
npm login

# 测试打包
npm pack

# 查看将要发布的文件
tar -tzf java-class-analyzer-mcp-1.0.0.tgz
```

#### 步骤2: 发布

```bash
# 发布到npm
npm publish

# 如果包名被占用，修改package.json中的name
# 例如: @yourname/java-class-analyzer-mcp
```

#### 步骤3: 他人使用

全局安装方式：

```bash
npm install -g java-class-analyzer-mcp
```

配置 `.cursor/mcp.json`：

```json
{
  "mcpServers": {
    "java-class-analyzer": {
      "command": "npx",
      "args": ["-y", "java-class-analyzer-mcp"],
      "env": {}
    }
  }
}
```

---

### 方式3: 直接复制（简单）

#### 打包工具

```bash
# 压缩整个目录
cd .cursor
tar -czf java-class-analyzer.tar.gz java-class-analyzer/

# 或使用zip
zip -r java-class-analyzer.zip java-class-analyzer/ -x "*/node_modules/*" -x "*/class-index.json" -x "*/cfr.jar"
```

#### 分享文件

将压缩包分享给他人，他们解压到 `.cursor/` 目录下：

```bash
# 解压
cd your-project/.cursor
tar -xzf java-class-analyzer.tar.gz

# 安装依赖
cd java-class-analyzer
npm install
```

---

### 方式4: 内部Git服务器

如果公司有内部Git服务器（GitLab、Gitea等）：

```bash
# 推送到内部仓库
git remote add origin https://git.yourcompany.com/tools/java-class-analyzer-mcp.git
git push -u origin main
```

其他开发者克隆使用：

```bash
cd .cursor
git clone https://git.yourcompany.com/tools/java-class-analyzer-mcp.git java-class-analyzer
cd java-class-analyzer
npm install
```

---

## 使用文档

### 最小使用说明

创建一个简单的 `QUICK_START.md` 给用户：

```markdown
# 快速开始

## 安装

\`\`\`bash
cd .cursor
git clone https://github.com/yourusername/java-class-analyzer-mcp.git java-class-analyzer
cd java-class-analyzer
npm install
\`\`\`

## 配置

在 `.cursor/mcp.json` 中添加：

\`\`\`json
{
  "mcpServers": {
    "java-class-analyzer": {
      "command": "node",
      "args": [".cursor/java-class-analyzer/index.js"],
      "env": {}
    }
  }
}
\`\`\`

## 使用

1. 重启Cursor
2. 对话: "请初始化Java类索引"
3. 对话: "请分析 com.example.MyClass"
```

---

## 版本管理

### 语义化版本

遵循 [SemVer](https://semver.org/)：

- **1.0.0** - 首次发布
- **1.0.1** - 小bug修复
- **1.1.0** - 新增功能（向后兼容）
- **2.0.0** - 重大更新（可能不兼容）

### 发布新版本

```bash
# 更新版本号
npm version patch   # 1.0.0 -> 1.0.1
npm version minor   # 1.0.0 -> 1.1.0
npm version major   # 1.0.0 -> 2.0.0

# 推送标签
git push --tags

# 发布到npm
npm publish
```

---

## 最佳实践

### 1. 完善README

确保README包含：
- ✅ 清晰的功能说明
- ✅ 安装步骤
- ✅ 配置示例
- ✅ 使用示例
- ✅ 常见问题

### 2. 提供示例配置

在仓库中包含：
- `config.example.json` - 配置示例
- `.cursor/mcp.json` 示例

### 3. 添加许可证

使用 MIT License（已包含在 `LICENSE` 文件中）。

### 4. 持续维护

- 及时回复Issues
- 接受Pull Requests
- 定期更新依赖
- 修复已知问题

---

## 推广渠道

### GitHub

- 添加 Topics: `mcp`, `java`, `maven`, `cursor`, `ai-tools`
- 编写详细的README
- 添加使用截图/演示

### 社区

- MCP社区论坛
- Cursor社区
- 技术博客文章
- Twitter/微博分享

### 公司内部

- 内部技术分享
- Wiki文档
- 团队培训

---

## 检查清单

发布前确认：

- [ ] README.md 完整准确
- [ ] package.json 信息正确
- [ ] LICENSE 文件存在
- [ ] .gitignore 配置正确
- [ ] .npmignore 配置正确（如果发布到npm）
- [ ] 代码没有敏感信息
- [ ] 功能测试通过
- [ ] 文档链接有效

---

## 支持

如果遇到问题：

1. 查看 README.md
2. 检查 Issues 列表
3. 创建新 Issue
4. 提交 Pull Request

Happy sharing! 🎉

