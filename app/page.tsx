// app/page.tsx
// P2 临时占位：业务端 UI 在 P4 重做。当前页面仅向 admin 发出登录提示。
export default function Home() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">doc-scorer</h1>
      <p className="mt-4 text-gray-600">业务端 UI 正在 P4 阶段重做。当前可用：</p>
      <ul className="list-disc ml-6 mt-2 text-gray-600">
        <li><code>POST /api/detect</code> — 上传 docx 跑流水线（无鉴权，P3 加）</li>
        <li><code>npm run regression</code> — 跑 L3 回归测试集</li>
      </ul>
    </main>
  );
}
