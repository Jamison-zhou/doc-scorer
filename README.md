# 售前需求确认单评分系统

## 启动步骤

**1. 安装依赖**
```bash
cd D:\project\doc-scorer
npm install
```

**2. 配置 API Key**
```bash
# 复制示例文件
copy .env.local.example .env.local

# 用记事本打开 .env.local，把 sk-你的Key粘贴在这里 替换成真实 Key
# Key 从 https://platform.moonshot.cn 申请
```

**3. 启动开发服务器**
```bash
npm run dev
```

打开浏览器访问 http://localhost:3000

## 使用方法

1. 上传需求确认单（支持 PDF / Word / TXT）
2. 点击「开始 AI 评审」
3. 等待 15-30 秒，查看评分报告和修改建议

## 评分维度

| 维度 | 满分 |
|------|------|
| 基础信息完整性 | 20 |
| 需求描述清晰度 | 30 |
| 无歧义与具体性 | 30 |
| 可操作性 | 20 |

S级（90+）= 可直接转研发  
C级（<60）= 退回重填
